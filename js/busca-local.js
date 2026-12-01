// Busca de lugares: Photon (OpenStreetMap, gratuita, sem chave) para estados, cidades,
// bairros e endereços; ViaCEP para CEP; Open-Meteo Geocoding como reserva.
// Ordem dos resultados: primeiro o mais amplo (estado → cidade → bairro), depois o
// detalhado (ruas, números, lugares), sempre numa lista só.
const PHOTON = 'https://photon.komoot.io/api/';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const VIACEP = 'https://viacep.com.br/ws';
const BRASIL = '-74.1,-33.8,-34.7,5.3'; // caixa que cobre o Brasil
const CAMADAS_AMPLAS = ['state', 'city', 'county', 'district', 'locality'];

const semAcento = (t = '') => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const pareceCep = (texto) => /^\d{5}-?\d{3}$/.test(texto.trim());

function distanciaKm(a, b) {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371;
}

const RANK = { state: 0, city: 1, county: 2, district: 3, locality: 4, street: 5, house: 6, other: 7 };

function descrever(f) {
  const p = f.properties;
  const [lon, lat] = f.geometry.coordinates;
  const tipo = p.type || 'other';
  let nome = p.name;
  let regiao;
  if (tipo === 'state') regiao = 'Estado · Brasil';
  else if (tipo === 'city' || tipo === 'county') regiao = `Cidade · ${p.state || ''}`.replace(/ · $/, '');
  else if (tipo === 'district' || tipo === 'locality') regiao = [p.city || p.county, p.state].filter(Boolean).join(' · ');
  else if (tipo === 'street') regiao = [p.district || p.locality, p.city, p.state].filter(Boolean).join(' · ');
  else {
    const endereco = [p.street, p.housenumber].filter(Boolean).join(', ');
    if (!nome) nome = endereco || p.city || 'Endereço';
    regiao = [nome !== endereco ? endereco : p.district, p.city, p.state].filter(Boolean).join(' · ');
  }
  return { nome, regiao, lat, lon, tipo };
}

async function photon(params) {
  const p = new URLSearchParams({ limit: '10', bbox: BRASIL, ...params });
  const resp = await fetch(`${PHOTON}?${p}`);
  if (!resp.ok) throw new Error(`Busca respondeu ${resp.status}`);
  const json = await resp.json();
  return (json.features || []).filter((f) => f.properties.countrycode === 'BR' || !f.properties.countrycode);
}

async function photonAmplo(q) {
  const p = new URLSearchParams({ q, limit: '10', bbox: BRASIL });
  CAMADAS_AMPLAS.forEach((c) => p.append('layer', c));
  const resp = await fetch(`${PHOTON}?${p}`);
  if (!resp.ok) throw new Error(`Busca respondeu ${resp.status}`);
  return (await resp.json()).features || [];
}

async function geocodificarReserva(nome, quantidade = 8) {
  const p = new URLSearchParams({ name: nome, count: String(quantidade), language: 'pt', countryCode: 'BR', format: 'json' });
  const resp = await fetch(`${GEO}?${p}`);
  if (!resp.ok) throw new Error(`Busca respondeu ${resp.status}`);
  const json = await resp.json();
  return (json.results || []).map((r) => ({
    nome: r.name,
    regiao: [r.admin2 && r.admin2 !== r.name ? r.admin2 : null, r.admin1].filter(Boolean).join(' · '),
    lat: r.latitude, lon: r.longitude, tipo: r.feature_code === 'ADM1' ? 'state' : 'city',
  }));
}

/** Ordena: amplo antes de detalhado; nome igual ao digitado primeiro; perto de você desempata. */
export function ordenar(lista, texto, perto) {
  const alvo = semAcento(texto);
  const pontuar = (l) => {
    let p = (RANK[l.tipo] ?? 7) * 10;
    const n = semAcento(l.nome);
    if (n === alvo) p -= 8; else if (n.startsWith(alvo)) p -= 4;
    if (perto && l.tipo !== 'state') {
      const km = distanciaKm(perto, l);
      if (km < 30) p -= 6; else if (km < 150) p -= 2;
    }
    return p;
  };
  const vistos = new Set();
  return lista
    .map((l, i) => ({ l, p: pontuar(l), i }))
    .sort((a, b) => a.p - b.p || a.i - b.i)
    .map((x) => x.l)
    .filter((l) => {
      const chave = `${semAcento(l.nome)}|${semAcento(l.regiao)}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
}

/** Busca por estado, cidade, bairro, endereço ou CEP. `perto` = posição atual (opcional). */
export async function buscarLugares(texto, perto = null) {
  const q = texto.trim();
  if (pareceCep(q)) return buscarCep(q);

  const vies = perto ? { lat: perto.lat.toFixed(3), lon: perto.lon.toFixed(3) } : {};
  const [amplo, detalhado] = await Promise.allSettled([photonAmplo(q), photon({ q, ...vies })]);
  const feats = [
    ...(amplo.status === 'fulfilled' ? amplo.value : []),
    ...(detalhado.status === 'fulfilled' ? detalhado.value : []),
  ];
  if (!feats.length && amplo.status === 'rejected' && detalhado.status === 'rejected') {
    return ordenar(await geocodificarReserva(q), q, perto); // reserva: só cidades e bairros
  }
  return ordenar(feats.map(descrever).filter((l) => l.nome), q, perto).slice(0, 12);
}

async function buscarCep(q) {
  const cep = q.replace('-', '');
  const resp = await fetch(`${VIACEP}/${cep}/json/`);
  if (!resp.ok) throw new Error('CEP indisponível');
  const end = await resp.json();
  if (end.erro) return [];
  // A ViaCEP não traz coordenadas: procuramos a rua (ou o bairro) dentro da cidade.
  const consulta = [end.logradouro, end.bairro, end.localidade, end.uf].filter(Boolean).join(', ');
  let melhor = null;
  try {
    const f = (await photon({ q: consulta, limit: '5' }))
      .find((x) => semAcento(x.properties.city || x.properties.county || '') === semAcento(end.localidade)) || null;
    if (f) melhor = { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
  } catch { /* tenta a reserva */ }
  if (!melhor) {
    const r = (await geocodificarReserva(end.bairro || end.localidade, 10))
      .find((c) => semAcento(c.regiao).includes(semAcento(end.localidade)) || semAcento(c.nome) === semAcento(end.localidade));
    melhor = r || (await geocodificarReserva(end.localidade, 1))[0];
  }
  if (!melhor) return [];
  return [{
    nome: end.logradouro || end.bairro || end.localidade,
    regiao: [end.bairro, `${end.localidade} · ${end.uf}`].filter(Boolean).join(' · '),
    lat: melhor.lat, lon: melhor.lon, tipo: 'street', aproximado: !end.logradouro,
  }];
}
