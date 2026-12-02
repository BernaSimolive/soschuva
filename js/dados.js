// Junta posição + previsão + zonas + risco para as telas que não têm o mapa.
import { pedirPosicao } from './localizacao.js?v=26';
import { buscarPrevisao, ultimaPrevisaoSalva } from './previsao.js?v=26';
import { carregarZonas, situacaoNaZona } from './zonas.js?v=26';
import { calcularRisco } from './risco.js?v=26';
import { ler } from './store.js?v=26';

const VALIDADE_MS = 10 * 60 * 1000;

/**
 * Retorna { previsao, zona, risco, origem, erro }.
 * origem: 'ao-vivo' | 'salva' | null
 */
export async function obterContexto(estado) {
  const ponto = estado.local || estado.posicao;
  // 1) já temos tudo fresco em memória (vindo da tela do mapa)
  if (estado.previsao && Date.now() - estado.previsao.recebidoEm < VALIDADE_MS) {
    const zona = estado.zona || { situacao: 'desconhecida' };
    return { previsao: estado.previsao, zona, risco: calcularRisco(estado.previsao, zona), origem: 'ao-vivo' };
  }
  // 2) precisa de um ponto
  let p = ponto;
  if (!p && !ler('consentimento', false)) {
    const salva = ultimaPrevisaoSalva();
    const erro = { mensagem: 'Permita a localização ou busque um bairro para ver a previsão.' };
    if (salva) return { previsao: salva, zona: { situacao: 'desconhecida' }, risco: calcularRisco(salva, { situacao: 'desconhecida' }), origem: 'salva', erro };
    return { previsao: null, zona: null, risco: null, origem: null, erro };
  }
  if (!p) {
    try {
      p = await pedirPosicao({ tempoLimite: 10000 });
      estado.posicao = p;
    } catch (erro) {
      const salva = ultimaPrevisaoSalva();
      if (salva) return { previsao: salva, zona: { situacao: 'desconhecida' }, risco: calcularRisco(salva, { situacao: 'desconhecida' }), origem: 'salva', erro };
      return { previsao: null, zona: null, risco: null, origem: null, erro };
    }
  }
  // 3) busca previsão e zonas
  const [rPrev, rZonas] = await Promise.allSettled([buscarPrevisao(p.lat, p.lon), carregarZonas(p.lat, p.lon)]);
  const zona = rZonas.status === 'fulfilled' ? situacaoNaZona(p, rZonas.value) : { situacao: 'desconhecida' };
  if (rPrev.status === 'fulfilled') {
    estado.previsao = rPrev.value;
    estado.zona = zona;
    return { previsao: rPrev.value, zona, risco: calcularRisco(rPrev.value, zona), origem: 'ao-vivo' };
  }
  const salva = ultimaPrevisaoSalva();
  if (salva) return { previsao: salva, zona, risco: calcularRisco(salva, zona), origem: 'salva', erro: { mensagem: 'Sem conexão com a previsão.' } };
  return { previsao: null, zona, risco: null, origem: null, erro: { mensagem: 'Não foi possível carregar a previsão. Verifique sua internet.' } };
}

/** Abas acessíveis (setas do teclado trocam de aba). */
export function ligarAbas(lista, aoTrocar) {
  const abas = [...lista.querySelectorAll('[role="tab"]')];
  function selecionar(aba, focar = false) {
    abas.forEach((a) => {
      const sel = a === aba;
      a.setAttribute('aria-selected', String(sel));
      a.tabIndex = sel ? 0 : -1;
    });
    if (focar) aba.focus();
    aoTrocar(aba.dataset.aba);
  }
  abas.forEach((a, i) => {
    a.addEventListener('click', () => selecionar(a));
    a.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') selecionar(abas[(i + 1) % abas.length], true);
      if (e.key === 'ArrowLeft') selecionar(abas[(i - 1 + abas.length) % abas.length], true);
    });
  });
  return (nome) => selecionar(abas.find((a) => a.dataset.aba === nome) || abas[0]);
}
