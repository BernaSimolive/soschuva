// Chuva ao redor (camada "estilo Windy"): consulta a Open-Meteo numa grade de pontos
// em volta do local (uma única chamada com várias coordenadas) e guarda a chuva prevista
// hora a hora nas próximas 12 horas. O mapa desenha isso como uma mancha suave animada.

import { LIMIAR_CHUVA } from './previsao.js?v=28';

const API = 'https://api.open-meteo.com/v1/forecast';
export const LIMITE_FORTE = 10;   // mm/h — chuva forte na escala do INMET
export const HORAS = 12;          // linha do tempo: agora + 11 horas
const PASSO_GRAUS = 0.02;         // ~2,2 km entre pontos
const LADO = 9;                   // grade 9 x 9 (~18 km de lado)

/** Grade quadrada centrada no ponto. i = linha (sul → norte), j = coluna (oeste → leste). */
export function montarGrade(lat, lon, lado = LADO, passo = PASSO_GRAUS) {
  const meio = (lado - 1) / 2;
  const pontos = [];
  for (let i = 0; i < lado; i++) {
    for (let j = 0; j < lado; j++) {
      pontos.push({ lat: lat + (i - meio) * passo, lon: lon + (j - meio) * passo, i, j });
    }
  }
  return { lado, passo, centro: { lat, lon }, pontos };
}

function horaCheia(agora) { const d = new Date(agora); d.setMinutes(0, 0, 0); return d; }

/**
 * Retorna { lado, passo, centro, pontos, horas: [Date x12], valores: [[mm/h por ponto] x12] }.
 */
export async function buscarAreaDeChuva(lat, lon, agora = new Date()) {
  const grade = montarGrade(lat, lon);
  const p = new URLSearchParams({
    latitude: grade.pontos.map((g) => g.lat.toFixed(3)).join(','),
    longitude: grade.pontos.map((g) => g.lon.toFixed(3)).join(','),
    hourly: 'precipitation,precipitation_probability,wind_speed_10m,wind_direction_10m',
    timezone: 'America/Sao_Paulo',
    forecast_days: '2',
  });
  const controle = new AbortController();
  const tempo = setTimeout(() => controle.abort(), 15000);
  let json;
  try {
    const resp = await fetch(`${API}?${p}`, { signal: controle.signal });
    if (!resp.ok) throw new Error(`Open-Meteo respondeu ${resp.status}`);
    json = await resp.json();
  } finally { clearTimeout(tempo); }
  if (!Array.isArray(json)) json = [json];

  const inicio = horaCheia(agora);
  const horas = Array.from({ length: HORAS }, (_, k) => new Date(inicio.getTime() + k * 3600000));
  // índice de cada hora na série da API (as horas vêm como texto local "AAAA-MM-DDTHH:00")
  const serie = json[0].hourly.time.map((t) => new Date(t).getTime());
  const idx = horas.map((h) => serie.indexOf(h.getTime()));
  const valores = horas.map((_, k) => grade.pontos.map((_, n) => {
    const r = json[n] || json[json.length - 1];
    if (idx[k] < 0) return 0;
    const v = r.hourly.precipitation[idx[k]] ?? 0;
    const chance = r.hourly.precipitation_probability?.[idx[k]];
    // mesma regra das horas: só pinta o mapa onde há chuva de fato (≥ 0,5 mm/h e chance ≥ 30%)
    if (v < LIMIAR_CHUVA || (chance != null && chance < 30)) return 0;
    return v;
  }));
  // vento de cada ponto em cada hora, como vetor (km/h para leste e para norte, sentido para onde sopra)
  const vento = horas.map((_, k) => grade.pontos.map((_, n) => {
    const r = json[n] || json[json.length - 1];
    if (idx[k] < 0 || !r.hourly.wind_speed_10m) return { u: 0, v: 0 };
    return vetorDoVento(r.hourly.wind_speed_10m[idx[k]] ?? 0, r.hourly.wind_direction_10m[idx[k]] ?? 0);
  }));
  return { ...grade, horas, valores, vento };
}

/** Converte velocidade + direção de onde vem (meteorológica) em vetor para onde sopra. */
export function vetorDoVento(kmh, deOnde) {
  const r = (deOnde * Math.PI) / 180;
  return { u: -kmh * Math.sin(r), v: -kmh * Math.cos(r) };
}

/** Maior chuva (mm/h) de um quadro e onde ela está. */
export function picoDoQuadro(area, k) {
  let melhor = { mm: 0, ponto: null };
  area.valores[k].forEach((mm, n) => { if (mm > melhor.mm) melhor = { mm, ponto: area.pontos[n] }; });
  return melhor;
}
