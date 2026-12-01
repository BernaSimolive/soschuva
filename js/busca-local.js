// Busca de lugares: Open-Meteo Geocoding (gratuita, sem chave) e ViaCEP para CEP.
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const VIACEP = 'https://viacep.com.br/ws';

const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const pareceCep = (texto) => /^\d{5}-?\d{3}$/.test(texto.trim());

async function geocodificar(nome, quantidade = 8) {
  const p = new URLSearchParams({ name: nome, count: String(quantidade), language: 'pt', countryCode: 'BR', format: 'json' });
  const resp = await fetch(`${GEO}?${p}`);
  if (!resp.ok) throw new Error(`Busca respondeu ${resp.status}`);
  const json = await resp.json();
  return (json.results || []).map((r) => ({
    nome: r.name,
    regiao: [r.admin2 && r.admin2 !== r.name ? r.admin2 : null, r.admin1].filter(Boolean).join(' · '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

/** Busca por nome (bairro, cidade) ou CEP. */
export async function buscarLugares(texto) {
  const q = texto.trim();
  if (pareceCep(q)) {
    const cep = q.replace('-', '');
    const resp = await fetch(`${VIACEP}/${cep}/json/`);
    if (!resp.ok) throw new Error('CEP indisponível');
    const end = await resp.json();
    if (end.erro) return [];
    // A ViaCEP não traz coordenadas: localizamos o bairro dentro da cidade.
    const candidatos = await geocodificar(end.bairro || end.localidade, 10);
    const daCidade = candidatos.filter((c) => semAcento(c.regiao).includes(semAcento(end.localidade)) || semAcento(c.nome) === semAcento(end.localidade));
    const melhor = daCidade[0] || (await geocodificar(end.localidade, 1))[0];
    if (!melhor) return [];
    return [{
      nome: end.logradouro || end.bairro || end.localidade,
      regiao: [end.bairro, `${end.localidade} · ${end.uf}`].filter(Boolean).join(' · '),
      lat: melhor.lat,
      lon: melhor.lon,
      aproximado: true,
    }];
  }
  return geocodificar(q);
}
