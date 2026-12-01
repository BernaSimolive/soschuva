// Previsão do tempo — API Open-Meteo (gratuita, sem chave). https://open-meteo.com
import { gravar, ler } from './store.js';

const API = 'https://api.open-meteo.com/v1/forecast';
const VALIDADE_MS = 10 * 60 * 1000; // reaproveita a previsão por 10 minutos

/** Escala de intensidade do INMET (mm/h). */
export function classificarChuva(mmh) {
  if (mmh >= 50) return { nivel: 'muito-forte', rotulo: 'Muito forte' };
  if (mmh >= 10) return { nivel: 'forte', rotulo: 'Forte' };
  if (mmh >= 2.5) return { nivel: 'moderada', rotulo: 'Moderada' };
  if (mmh > 0) return { nivel: 'fraca', rotulo: 'Fraca' };
  return { nivel: 'sem', rotulo: 'Sem chuva' };
}

export const formatarMm = (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')} mm`;
export const formatarHora = (d) => `${String(d.getHours()).padStart(2, '0')}h`;
export const formatarHorario = (d) => `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;

function montarUrl(lat, lon) {
  const p = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: 'temperature_2m,precipitation',
    hourly: 'temperature_2m,precipitation,precipitation_probability',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max',
    timezone: 'America/Sao_Paulo',
    forecast_days: '7',
  });
  return `${API}?${p}`;
}

/** Converte a resposta da API num formato simples para as telas. */
export function organizar(json, recebidoEm = Date.now()) {
  const h = json.hourly;
  const horas = h.time.map((t, i) => ({
    data: new Date(t),
    temp: h.temperature_2m[i],
    mm: h.precipitation[i] ?? 0,
    chance: h.precipitation_probability?.[i] ?? null,
  }));
  const d = json.daily;
  const dias = d.time.map((t, i) => ({
    data: new Date(t + 'T12:00'),
    max: d.temperature_2m_max[i],
    min: d.temperature_2m_min[i],
    mm: d.precipitation_sum[i] ?? 0,
    chance: d.precipitation_probability_max?.[i] ?? null,
  }));
  return {
    recebidoEm,
    atual: { temp: json.current?.temperature_2m ?? horas[0]?.temp, mm: json.current?.precipitation ?? 0 },
    horas,
    dias,
  };
}

/** Horas a partir da hora atual (inclui a hora em curso). */
export function proximasHoras(previsao, quantidade, agora = new Date()) {
  const inicio = new Date(agora); inicio.setMinutes(0, 0, 0);
  return previsao.horas.filter((h) => h.data >= inicio).slice(0, quantidade);
}

/** Horas de hoje (calendário local). */
export function horasDeHoje(previsao, agora = new Date()) {
  const dia = agora.toDateString();
  return previsao.horas.filter((h) => h.data.toDateString() === dia);
}

function reviver(salvo) {
  if (!salvo) return null;
  return {
    ...salvo,
    horas: salvo.horas.map((h) => ({ ...h, data: new Date(h.data) })),
    dias: salvo.dias.map((d) => ({ ...d, data: new Date(d.data) })),
  };
}

/** Última previsão salva neste aparelho (para usar sem internet). */
export function ultimaPrevisaoSalva() {
  return reviver(ler('ultima-previsao'));
}

const cacheMemoria = new Map();

/** Busca a previsão para um ponto. Usa cache de 10 min por área (~1 km). */
export async function buscarPrevisao(lat, lon, { forcar = false } = {}) {
  const chave = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const emCache = cacheMemoria.get(chave);
  if (!forcar && emCache && Date.now() - emCache.recebidoEm < VALIDADE_MS) return emCache;

  const controle = new AbortController();
  const tempo = setTimeout(() => controle.abort(), 12000);
  try {
    const resp = await fetch(montarUrl(lat, lon), { signal: controle.signal });
    if (!resp.ok) throw new Error(`Open-Meteo respondeu ${resp.status}`);
    const previsao = organizar(await resp.json());
    cacheMemoria.set(chave, previsao);
    gravar('ultima-previsao', previsao); // só a previsão; sem coordenadas
    return previsao;
  } finally {
    clearTimeout(tempo);
  }
}
