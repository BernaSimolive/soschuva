// Previsão do tempo — API Open-Meteo (gratuita, sem chave). https://open-meteo.com
// Reserva: MET Norway (api.met.no), usada quando a Open-Meteo está fora do ar ou sobrecarregada.
import { gravar, ler } from './store.js?v=28';

const API = 'https://api.open-meteo.com/v1/forecast';
const API_RESERVA = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';
const VALIDADE_MS = 10 * 60 * 1000; // reaproveita a previsão por 10 minutos

/**
 * Classifica a chuva de uma hora. Quando a hora "tem chuva" (média ponderada ≥ 0,5 mm/h e chance ≥ 30%),
 * usa a escala de intensidade do INMET. Quando não tem, usa a chance de chuva, para não dizer
 * "Sem chuva" numa hora com 50% de chance:
 *   < 20% Sem chuva · 20–39% Pouca chance · 40–59% Pode chover · ≥ 60% Chuva provável
 * `curto` é a versão para os botões das horas.
 */
export function classificarChuva(mmh, chance = null) {
  if (chance != null && !(mmh >= LIMIAR_CHUVA && chance >= 30)) return classificarChance(chance);
  if (mmh >= 50) return { nivel: 'muito-forte', rotulo: 'Muito forte', curto: 'Muito forte' };
  if (mmh >= 10) return { nivel: 'forte', rotulo: 'Forte', curto: 'Forte' };
  if (mmh >= 2.5) return { nivel: 'moderada', rotulo: 'Moderada', curto: 'Moderada' };
  if (mmh > 0) return { nivel: 'fraca', rotulo: 'Fraca', curto: 'Fraca' };
  return { nivel: 'sem', rotulo: 'Sem chuva', curto: 'Sem chuva' };
}

export function classificarChance(chance) {
  if (chance >= 60) return { nivel: 'provavel', rotulo: 'Chuva provável', curto: 'Provável', porChance: true };
  if (chance >= 40) return { nivel: 'possivel', rotulo: 'Pode chover', curto: 'Possível', porChance: true };
  if (chance >= 20) return { nivel: 'pouca', rotulo: 'Pouca chance', curto: 'Pouca', porChance: true };
  return { nivel: 'sem', rotulo: 'Sem chuva', curto: 'Sem chuva', porChance: true };
}

/**
 * Classe de um período (várias horas): se alguma hora tem chuva, a intensidade do pico;
 * senão, a maior chance do período. Retorna também a hora de referência.
 */
export function classificarPeriodo(horas) {
  if (!horas.length) return { ...classificarChuva(0), hora: null };
  const comChuva = horas.filter(horaComChuva);
  if (comChuva.length) {
    const pico = comChuva.reduce((a, h) => (h.mm > a.mm ? h : a));
    return { ...classificarChuva(pico.mm), hora: pico };
  }
  const comChance = horas.filter((h) => h.chance != null);
  if (!comChance.length) {
    const pico = horas.reduce((a, h) => (h.mm > a.mm ? h : a));
    return { ...classificarChuva(pico.mm), hora: pico };
  }
  const maior = comChance.reduce((a, h) => (h.chance > a.chance ? h : a));
  return { ...classificarChance(maior.chance), hora: maior };
}

export const formatarMm = (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')} mm`;
export const formatarHora = (d) => `${String(d.getHours()).padStart(2, '0')}h`;
export const formatarHorario = (d) => `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;

function montarUrl(lat, lon) {
  const p = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: 'temperature_2m,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
    hourly: 'temperature_2m,precipitation,precipitation_probability,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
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
    vento: h.wind_speed_10m?.[i] ?? null, direcao: h.wind_direction_10m?.[i] ?? null, rajada: h.wind_gusts_10m?.[i] ?? null,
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
    atual: {
      temp: json.current?.temperature_2m ?? horas[0]?.temp, mm: json.current?.precipitation ?? 0,
      vento: json.current?.wind_speed_10m ?? horas[0]?.vento ?? null,
      direcao: json.current?.wind_direction_10m ?? horas[0]?.direcao ?? null,
      rajada: json.current?.wind_gusts_10m ?? horas[0]?.rajada ?? null,
    },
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

  const erros = [];
  let previsao = null;
  // 1) Open-Meteo (tenta 2 vezes) → 2) MET Norway
  for (let tentativa = 0; tentativa < 2 && !previsao; tentativa++) {
    try {
      // previsão principal + chuva de 5 modelos em paralelo (a dos modelos é opcional)
      const [principal, modelos] = await Promise.all([
        baixarJson(montarUrl(lat, lon), 10000),
        baixarJson(montarUrlModelos(lat, lon), 10000).catch(() => null),
      ]);
      previsao = organizar(principal);
      previsao.fonte = 'Open-Meteo';
      if (modelos) aplicarConsenso(previsao, modelos);
    } catch (e) {
      erros.push(`Open-Meteo: ${e.message}`);
      if (e.message === 'demorou demais') break; // não espera de novo: vai direto à reserva
      if (tentativa === 0) await esperar(800);
    }
  }
  if (!previsao) {
    try {
      const url = `${API_RESERVA}?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`;
      previsao = organizarMetNo(await baixarJson(url, 12000));
      previsao.fonte = 'MET Norway';
    } catch (e) { erros.push(`MET Norway: ${e.message}`); }
  }
  if (!previsao) {
    const erro = new Error(erros.join(' · '));
    erro.semRede = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw erro;
  }
  cacheMemoria.set(chave, previsao);
  gravar('ultima-previsao', previsao); // só a previsão; sem coordenadas
  return previsao;
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function baixarJson(url, limiteMs) {
  const controle = new AbortController();
  const tempo = setTimeout(() => controle.abort(), limiteMs);
  try {
    let resp;
    try { resp = await fetch(url, { signal: controle.signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'demorou demais' : 'sem conexão'); }
    if (!resp.ok) throw new Error(`erro ${resp.status}`);
    const json = await resp.json();
    if (json?.error) throw new Error(json.reason || 'erro');
    return json;
  } finally {
    clearTimeout(tempo);
  }
}

/** Converte a resposta da MET Norway para o mesmo formato de organizar(). */
export function organizarMetNo(json, recebidoEm = Date.now()) {
  const serie = json.properties.timeseries;
  const horas = [];
  for (let i = 0; i < serie.length; i++) {
    const { time, data } = serie[i];
    const inicio = new Date(time);
    const temp = data.instant.details.air_temperature;
    const det = data.instant.details;
    const vento = det.wind_speed != null ? det.wind_speed * 3.6 : null;
    const direcao = det.wind_from_direction ?? null;
    const rajada = det.wind_speed_of_gust != null ? det.wind_speed_of_gust * 3.6 : null;
    if (data.next_1_hours) {
      horas.push({ data: inicio, temp, mm: data.next_1_hours.details?.precipitation_amount ?? 0, chance: data.next_1_hours.details?.probability_of_precipitation ?? null, vento, direcao, rajada });
    } else if (data.next_6_hours) {
      // Passo de 6 h: divide a chuva igualmente e interpola a temperatura até o próximo ponto
      const prox = serie[i + 1]?.data.instant.details.air_temperature ?? temp;
      const mm6 = data.next_6_hours.details?.precipitation_amount ?? 0;
      for (let k = 0; k < 6; k++) {
        horas.push({ data: new Date(inicio.getTime() + k * 3600000), temp: temp + (prox - temp) * (k / 6), mm: mm6 / 6, chance: null, vento, direcao, rajada });
      }
    }
  }
  const porDia = new Map();
  for (const h of horas) {
    const dia = h.data.toDateString();
    if (!porDia.has(dia)) porDia.set(dia, []);
    porDia.get(dia).push(h);
  }
  const dias = [...porDia.values()].slice(0, 7).map((hs) => {
    const d = new Date(hs[0].data); d.setHours(12, 0, 0, 0);
    const temps = hs.map((h) => h.temp);
    return { data: d, max: Math.max(...temps), min: Math.min(...temps), mm: hs.reduce((a, h) => a + h.mm, 0), chance: null };
  });
  return {
    recebidoEm,
    atual: { temp: horas[0]?.temp, mm: horas[0]?.mm ?? 0, vento: horas[0]?.vento ?? null, direcao: horas[0]?.direcao ?? null, rajada: horas[0]?.rajada ?? null },
    horas,
    dias,
  };
}

/**
 * Quando chove: se já está chovendo, até que horas; senão, a próxima hora com chuva.
 * Olha as próximas 24 h. Retorna { texto, chovendo }.
 */
export function quandoChove(previsao, agora = new Date()) {
  const horas = proximasHoras(previsao, 24, agora);
  if (!horas.length) return { texto: '–', chovendo: false };
  const hoje = agora.toDateString();
  const pct = (h) => (h.chance != null ? ` · ${h.chance}%` : '');
  if (horaComChuva(horas[0])) {
    const fim = horas.findIndex((h) => !horaComChuva(h));
    if (fim === -1) return { texto: 'Chuva o dia todo', chovendo: true };
    const d = horas[fim].data;
    return { texto: `Chove até ${formatarHora(d)}${d.toDateString() === hoje ? '' : ' amanhã'}`, chovendo: true };
  }
  const prox = horas.find(horaComChuva);
  if (!prox) {
    // nenhuma hora com chuva de fato: fala da maior chance, para não contradizer a porcentagem
    const maior = horas.filter((h) => h.chance != null).reduce((a, h) => (!a || h.chance > a.chance ? h : a), null);
    if (maior && maior.chance >= 40) {
      const q = maior.data.toDateString() === hoje ? `às ${formatarHora(maior.data)}` : `amanhã ${formatarHora(maior.data)}`;
      return { texto: `${maior.chance}% de chance ${q}`, curto: `${maior.chance}% ${q.replace(/^às /, 'às ')}`, chovendo: false, hora: maior };
    }
    if (maior && maior.chance >= 20) return { texto: 'Pouca chance em 24 h', chovendo: false };
    return { texto: 'Sem chuva em 24 h', chovendo: false };
  }
  const quando = prox.data.toDateString() === hoje ? `às ${formatarHora(prox.data)}` : `amanhã ${formatarHora(prox.data)}`;
  return { texto: `Chuva ${quando}${pct(prox)}`, curto: prox.data.toDateString() === hoje ? undefined : `Amanhã ${formatarHora(prox.data)}${pct(prox)}`, chovendo: false, hora: prox };
}

const PONTOS = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];
/** Direção de onde o vento vem, por extenso ("do sudeste"). */
export function direcaoDoVento(graus) {
  if (graus == null) return '';
  const p = PONTOS[Math.round(((graus % 360) + 360) % 360 / 45) % 8];
  return `do ${p}`;
}

/** Escala de Beaufort simplificada, em palavras do dia a dia. */
export function classificarVento(kmh) {
  if (kmh == null) return { rotulo: '–', nivel: 'sem' };
  if (kmh < 12) return { rotulo: 'Fraco', nivel: 'fraco' };
  if (kmh < 29) return { rotulo: 'Moderado', nivel: 'moderado' };
  if (kmh < 50) return { rotulo: 'Forte', nivel: 'forte' };
  return { rotulo: 'Muito forte', nivel: 'muito-forte' };
}

// ---------- Consenso de modelos ----------
// Um único modelo às vezes erra sozinho. Consultamos 5 modelos e fazemos a MÉDIA PONDERADA de cada
// hora: quem acerta mais na nossa região pesa mais. Os pesos vieram de uma comparação com a previsão
// do The Weather Channel (a fonte do Google e do app de clima da Samsung) em Cotia/SP, em 02/12/2026:
// erro médio de temperatura ECMWF 0,6 °C · ECMWF 9 km 0,8 · AIFS 0,7 · ICON 1,8 · JMA 1,9 · GFS 1,5 · GEM 2,6.
// A combinação abaixo ficou com erro médio de 0,5 °C (a média simples dos 5 antigos errava 1,1 °C).
export const PESOS = {
  best_match: 0.35,           // melhor modelo da Open-Meteo para o ponto (no Brasil, ECMWF IFS 9 km)
  ecmwf_ifs025: 0.25,         // ECMWF IFS 25 km
  ecmwf_aifs025_single: 0.20, // ECMWF AIFS (inteligência artificial)
  icon_seamless: 0.10,        // DWD ICON (Alemanha)
  jma_seamless: 0.10,         // JMA (Japão)
};
export const MODELOS = Object.keys(PESOS);
export const LIMIAR_CHUVA = 0.5; // mm/h — abaixo disso é garoa fraca e não conta como "chuva"

function montarUrlModelos(lat, lon) {
  const p = new URLSearchParams({
    latitude: lat.toFixed(3), longitude: lon.toFixed(3),
    hourly: 'precipitation,temperature_2m', models: MODELOS.join(','),
    timezone: 'America/Sao_Paulo', forecast_days: '7',
  });
  return `${API}?${p}`;
}

// média ponderada de [modelo, valor]; se algum modelo não tiver o valor, os pesos dos outros são redistribuídos
const mediaPonderada = (pares) => {
  const peso = pares.reduce((a, [m]) => a + PESOS[m], 0);
  return pares.reduce((a, [m, v]) => a + PESOS[m] * v, 0) / peso;
};

/** Troca a chuva de cada hora pela média ponderada dos modelos e guarda quantos preveem chuva. */
export function aplicarConsenso(previsao, json) {
  const h = json?.hourly;
  if (!h?.time) return previsao;
  const series = MODELOS.map((m) => [m, h[`precipitation_${m}`]]).filter(([, a]) => Array.isArray(a));
  if (series.length < 3) return previsao; // poucos modelos: mantém a previsão principal
  const indice = new Map(h.time.map((t, i) => [new Date(t).getTime(), i]));
  for (const hora of previsao.horas) {
    const i = indice.get(hora.data.getTime());
    if (i == null) continue;
    const pares = series.map(([m, a]) => [m, a[i]]).filter(([, v]) => v != null);
    const valores = pares.map(([, v]) => v);
    if (valores.length < 3) continue;
    hora.mmModelo = hora.mm; // valor do modelo principal, só para referência
    hora.mm = Math.round(mediaPonderada(pares) * 10) / 10;
    hora.modelosComChuva = valores.filter((v) => v >= LIMIAR_CHUVA).length;
    hora.totalModelos = valores.length;
  }
  // totais do dia recalculados com a média ponderada, para bater com as horas
  for (const dia of previsao.dias) {
    const doDia = previsao.horas.filter((x) => x.data.toDateString() === dia.data.toDateString());
    if (doDia.length) dia.mm = Math.round(doDia.reduce((a, x) => a + x.mm, 0) * 10) / 10;
  }
  const agora = new Date(); agora.setMinutes(0, 0, 0);
  const atual = previsao.horas.find((x) => x.data.getTime() === agora.getTime());
  if (atual) previsao.atual.mm = atual.mm;
  previsao.consenso = series.length;
  aplicarConsensoTemperatura(previsao, h, indice);
  return previsao;
}

/**
 * Temperatura pelo mesmo consenso: cada hora vira a média ponderada dos 5 modelos, a máxima e a mínima
 * do dia saem dessas horas e a temperatura "agora" é interpolada entre a hora atual e a próxima.
 */
export function aplicarConsensoTemperatura(previsao, h, indice, agora = new Date()) {
  const series = MODELOS.map((m) => [m, h[`temperature_2m_${m}`]]).filter(([, a]) => Array.isArray(a));
  if (series.length < 3) return previsao;
  for (const hora of previsao.horas) {
    const i = indice.get(hora.data.getTime());
    if (i == null) continue;
    const pares = series.map(([m, a]) => [m, a[i]]).filter(([, v]) => v != null);
    const valores = pares.map(([, v]) => v);
    if (valores.length < 3) continue;
    hora.tempModelo = hora.temp;
    hora.temp = Math.round(mediaPonderada(pares) * 10) / 10;
  }
  for (const dia of previsao.dias) {
    const doDia = previsao.horas.filter((x) => x.data.toDateString() === dia.data.toDateString() && x.tempModelo != null);
    if (doDia.length < 20) continue; // dia incompleto: mantém máx/mín da previsão principal
    const temps = doDia.map((x) => x.temp);
    dia.max = Math.max(...temps); dia.min = Math.min(...temps);
  }
  const inicio = new Date(agora); inicio.setMinutes(0, 0, 0);
  const a = previsao.horas.find((x) => x.data.getTime() === inicio.getTime());
  const b = previsao.horas.find((x) => x.data.getTime() === inicio.getTime() + 3600e3);
  if (a?.tempModelo != null) {
    const f = agora.getMinutes() / 60;
    previsao.atual.temp = Math.round((b?.tempModelo != null ? a.temp + (b.temp - a.temp) * f : a.temp) * 10) / 10;
  }
  previsao.consensoTemp = series.length;
  return previsao;
}

/** Hora com chuva: média ponderada dos modelos ≥ 0,5 mm/h e chance de pelo menos 30% (quando informada). */
export function horaComChuva(h) {
  if (h.mm < LIMIAR_CHUVA) return false;
  return h.chance == null || h.chance >= 30;
}
