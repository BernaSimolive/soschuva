// Simulação de cenários de risco — só para demonstração do protótipo (vídeo/apresentação).
// Gera previsão, zona e área de chuva fictícias em volta do ponto atual. Nada é salvo
// e nenhuma notificação é registrada no histórico.
import { montarGrade, HORAS, vetorDoVento } from './chuva-area.js?v=28';

export const CENARIOS = {
  'risco-alto': { rotulo: 'Risco alto', descricao: 'zona de alagamento + chuva forte' },
  'risco-medio': { rotulo: 'Risco médio', descricao: 'chuva forte fora da zona' },
  'risco-baixo': { rotulo: 'Risco baixo', descricao: 'garoa, sem chuva forte' },
};

export const eCenario = (nome) => Object.prototype.hasOwnProperty.call(CENARIOS, nome);

// mm/h a partir da hora atual (índice 0 = hora em curso)
const PERFIS = {
  'risco-alto': [0.6, 3.2, 14, 27, 18, 8, 3, 1.2, 0.4, 0, 0, 0],
  'risco-medio': [0.2, 1.4, 6, 12.5, 9, 3, 1, 0.3, 0, 0, 0, 0],
  'risco-baixo': [0, 0.2, 0.6, 1.1, 0.8, 0.3, 0, 0, 0, 0, 0, 0],
};

/** Previsão fictícia no mesmo formato de buscarPrevisao(). */
export function previsaoSimulada(cenario, agora = new Date()) {
  const perfil = PERFIS[cenario] || PERFIS['risco-baixo'];
  const zero = new Date(agora); zero.setHours(0, 0, 0, 0);
  const horaAtual = agora.getHours();
  const horas = [];
  for (let i = 0; i < 24 * 7; i++) {
    const data = new Date(zero.getTime() + i * 3600000);
    const rel = i - horaAtual;
    let mm = rel >= 0 && rel < perfil.length ? perfil[rel] : 0;
    if (i >= 48 && (i % 24) >= 15 && (i % 24) <= 17) mm = cenario === 'risco-baixo' ? 0.4 : 2.2; // pancadas nos outros dias
    const temp = 19 + 7 * Math.sin(((i % 24) - 9) / 24 * 2 * Math.PI) - (mm > 5 ? 3 : 0);
    const vento = Math.round(mm >= 10 ? 38 : mm >= 2.5 ? 24 : 11);
    horas.push({ data, temp: Math.round(temp * 10) / 10, mm, chance: mm >= 10 ? 95 : mm >= 2.5 ? 80 : mm > 0 ? 55 : 15, vento, direcao: 225, rajada: Math.round(vento * 1.7) });
  }
  const dias = [];
  for (let d = 0; d < 7; d++) {
    const hs = horas.slice(d * 24, d * 24 + 24);
    const data = new Date(zero.getTime() + d * 86400000); data.setHours(12);
    dias.push({
      data, max: Math.max(...hs.map((h) => h.temp)), min: Math.min(...hs.map((h) => h.temp)),
      mm: hs.reduce((a, h) => a + h.mm, 0), chance: Math.max(...hs.map((h) => h.chance)),
    });
  }
  const atual = horas[horaAtual];
  return { recebidoEm: agora.getTime(), atual: { temp: atual.temp, mm: atual.mm, vento: atual.vento, direcao: atual.direcao, rajada: atual.rajada }, horas, dias, fonte: 'Simulação', simulada: true };
}

/** Córrego fictício: passa a ~40 m do ponto (alto) ou a ~700 m (médio/baixo). */
export function zonasSimuladas(cenario, p) {
  const desloc = cenario === 'risco-alto' ? 0.00038 : 0.0065; // graus de longitude (~40 m / ~660 m)
  const pontos = [];
  for (let k = -6; k <= 6; k++) {
    pontos.push({ lat: p.lat + k * 0.0012, lon: p.lon - desloc + Math.sin(k / 2) * 0.00025 });
  }
  return [{ nome: 'Córrego (simulado)', pontos }];
}

/** Área de chuva fictícia (mesmo formato de buscarAreaDeChuva): um temporal que
 *  atravessa a região de sudoeste para nordeste e passa sobre o ponto no pico. */
export function areaSimulada(cenario, p, agora = new Date()) {
  const grade = montarGrade(p.lat, p.lon);
  const inicio = new Date(agora); inicio.setMinutes(0, 0, 0);
  const perfil = PERFIS[cenario] || PERFIS['risco-baixo'];
  const intensidade = Math.max(...perfil);
  const horas = Array.from({ length: HORAS }, (_, k) => new Date(inicio.getTime() + k * 3600000));
  const pico = perfil.indexOf(intensidade);
  const valores = horas.map((_, k) => {
    const desloc = (k - pico) * 0.022; // ~2,4 km por hora
    const cLat = p.lat + desloc * 0.6;
    const cLon = p.lon + desloc;
    const forca = Math.max(perfil[k] ?? 0, intensidade * Math.exp(-((k - pico) ** 2) / 8));
    return grade.pontos.map((g) => {
      const d = Math.hypot((g.lat - cLat) / 0.035, (g.lon - cLon) / 0.05);
      const celula2 = Math.hypot((g.lat - cLat - 0.04) / 0.02, (g.lon - cLon + 0.03) / 0.025);
      return Math.max(0, forca * Math.exp(-d * d) + forca * 0.35 * Math.exp(-celula2 * celula2));
    });
  });
  // vento do temporal: sopra de sudoeste, mais forte perto do pico
  const vento = horas.map((_, k) => {
    const forca = (cenario === 'risco-baixo' ? 10 : 18) + (cenario === 'risco-baixo' ? 0 : 22) * Math.exp(-((k - pico) ** 2) / 6);
    return grade.pontos.map((g) => vetorDoVento(forca * (0.85 + 0.3 * Math.sin(g.i * 0.9 + g.j * 0.6)), 225 + 25 * Math.sin(g.j * 0.7 + k * 0.3)));
  });
  return { ...grade, horas, valores, vento };
}
