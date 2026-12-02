import { VERSAO_APP } from './versao.js?v=28';
// SOSChuva — roteador de telas (página única, rotas por #/nome)
import { ler } from './store.js?v=28';
import * as permissao from './screens/permissao.js?v=28';
import * as privacidade from './screens/privacidade.js?v=28';
import * as inicio from './screens/inicio.js?v=28';
import * as previsao from './screens/previsao.js?v=28';
import * as oQueFazer from './screens/o-que-fazer.js?v=28';
import * as busca from './screens/busca.js?v=28';
import * as alertas from './screens/alertas.js?v=28';
import * as acessibilidade from './screens/acessibilidade.js?v=28';

// Estado compartilhado entre telas enquanto a página está aberta (não vai para servidor).
export const estado = {
  posicao: null,      // {lat, lon, precisao, hora} do GPS
  local: null,        // local buscado manualmente {nome, lat, lon}
  previsao: null,     // última previsão recebida
  zona: null,         // situação em relação às zonas de alagamento
};

const rotas = {
  permissao: { modulo: permissao, titulo: 'Permitir localização' },
  privacidade: { modulo: privacidade, titulo: 'Política de Privacidade' },
  inicio: { modulo: inicio, titulo: 'Início' },
  previsao: { modulo: previsao, titulo: 'Previsão completa' },
  'o-que-fazer': { modulo: oQueFazer, titulo: 'O que fazer' },
  busca: { modulo: busca, titulo: 'Buscar local' },
  alertas: { modulo: alertas, titulo: 'Alertas' },
  acessibilidade: { modulo: acessibilidade, titulo: 'Acessibilidade e dados' },
};

const app = document.getElementById('app');
let limparTelaAtual = null;

function parametros() {
  const q = location.hash.split('?')[1] || '';
  return Object.fromEntries(new URLSearchParams(q));
}

function rotaAtual() {
  const nome = location.hash.replace(/^#\/?/, '').split('?')[0];
  return nome || null;
}

export function irPara(nome) {
  if (rotaAtual() === nome) render();
  else location.hash = '#/' + nome;
}

export function aplicarPreferencias() {
  const raiz = document.documentElement;
  raiz.dataset.fonte = ler('fonte', 'normal');
  if (ler('contraste', false)) raiz.dataset.contraste = 'alto'; else delete raiz.dataset.contraste;
  if (ler('movimento-reduzido', false)) raiz.dataset.movimento = 'reduzido'; else delete raiz.dataset.movimento;
}

function render() {
  let nome = rotaAtual();
  if (!nome) {
    nome = ler('consentimento', false) ? 'inicio' : 'permissao';
    history.replaceState(null, '', '#/' + nome);
  }
  const rota = rotas[nome] || rotas.inicio;

  if (typeof limparTelaAtual === 'function') limparTelaAtual();
  limparTelaAtual = null;

  app.innerHTML = '';
  document.title = `${rota.titulo} · SOSChuva`;
  limparTelaAtual = rota.modulo.render(app, { nome, titulo: rota.titulo, estado, irPara, params: parametros(), aplicarPreferencias }) || null;

  window.scrollTo(0, 0);
  // Leva o foco para a tela nova (leitores de tela anunciam a mudança).
  const titulo = app.querySelector('h1');
  if (titulo) {
    titulo.setAttribute('tabindex', '-1');
    titulo.focus({ preventScroll: true });
  }
}

aplicarPreferencias();
// Botões "Voltar": se já navegamos dentro do SOSChuva, volta no histórico;
// se a pessoa abriu direto nesta tela, segue o link de reserva (href).
let navegacoesInternas = 0;
window.addEventListener('hashchange', () => { navegacoesInternas += 1; });
document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-voltar]');
  if (link && navegacoesInternas > 0) {
    e.preventDefault();
    navegacoesInternas = Math.max(0, navegacoesInternas - 2); // o próprio voltar dispara um hashchange
    history.back();
  }
});
// Troca de tela animada: usa View Transitions quando o navegador suporta
// (a barra "Sua localização" vira o campo de busca); senão, a animação em CSS.
function semMovimento() {
  return document.documentElement.dataset.movimento === 'reduzido' || matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function trocarTela() {
  if (!document.startViewTransition || semMovimento()) { render(); return; }
  const raiz = document.documentElement;
  raiz.classList.add('vt');
  const t = document.startViewTransition(() => render());
  t.finished.finally(() => raiz.classList.remove('vt'));
}
window.addEventListener('hashchange', trocarTela);
render();

// Esc volta para o mapa de qualquer tela (menos a permissão, que ainda não deixou entrar).
// Se houver algo aberto que use o Esc (janela, menu) ou um campo com texto, o Esc é dele primeiro.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const rota = rotaAtual();
  if (!rota || rota === 'inicio' || rota === 'permissao') return;
  const ativo = document.activeElement;
  if (ativo?.matches?.('input, textarea') && ativo.value) return;
  if (document.querySelector('dialog[open], [role="dialog"]:not([hidden]), [role="alertdialog"]:not([hidden])')) return;
  e.preventDefault();
  location.hash = '#/inicio';
});

// PWA: instala o service worker (funciona offline e permite notificações)
// Autocorreção: se o aparelho estiver preso numa versão antiga guardada, limpa o cache e recarrega.
// Compara a versão deste arquivo com a publicada no servidor (sem cache). Faz isso uma vez por sessão.
async function conferirVersao() {
  if (!navigator.onLine || location.protocol === 'file:') return;
  try {
    const publicada = (await fetch('versao.txt', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''))).trim();
    if (!publicada || publicada === VERSAO_APP || sessionStorage.getItem('soschuva.atualizou') === publicada) return;
    sessionStorage.setItem('soschuva.atualizou', publicada);
    const nomes = await caches.keys();
    await Promise.all(nomes.filter((n) => n !== 'soschuva-mapa').map((n) => caches.delete(n)));
    const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
    await Promise.all(regs.map((r) => r.unregister()));
    location.reload();
  } catch { /* sem rede: segue com o que tem */ }
}
conferirVersao();
document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirVersao(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => {
      r.update();
      r.periodicSync?.unregister('soschuva-risco').catch(() => {}); // versões anteriores conferiam em segundo plano
    }).catch(() => {});
  });
  // Quando uma versão nova do SOSChuva assume, recarrega uma vez para usá-la
  const tinhaControle = !!navigator.serviceWorker.controller;
  let recarregou = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!tinhaControle || recarregou) return;
    recarregou = true;
    location.reload();
  });
}
