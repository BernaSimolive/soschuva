// Alertas do SOSChuva: preferências, permissão do navegador, histórico e disparo.
// - App aberto: confere o risco a cada 30 min e mostra o aviso animado + a notificação.
// - App instalado (PWA): o service worker pede ao celular para conferir a cada ~30 min
//   (Periodic Background Sync). O celular decide o intervalo real conforme bateria e uso.
// - Aviso garantido com tudo fechado exige um servidor de Web Push (versão final).
import { ler, gravar } from './store.js';
import { formatarHora } from './previsao.js';

export const INTERVALO_MIN = 30;
const CONFIG_SW = './__soschuva-config.json';

const PADRAO = { alto: true, forte: true, medio: false, antecedencia: 60 };
const DIAS_HISTORICO = 7;

export const lerPreferencias = () => ({ ...PADRAO, ...ler('alertas', {}) });
export const gravarPreferencias = (p) => gravar('alertas', p);

export function estadoPermissao() {
  if (!('Notification' in window)) return 'sem-suporte';
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

export async function pedirPermissao() {
  if (!('Notification' in window)) return 'sem-suporte';
  try {
    // alguns navegadores antigos usam callback em vez de promessa
    const r = await new Promise((ok) => { const p = Notification.requestPermission(ok); if (p?.then) p.then(ok); });
    return r || Notification.permission;
  } catch { return Notification.permission; }
}

/** Registro do service worker (é ele quem entrega a notificação no Android). */
export async function registroDoServico(limiteMs = 4000) {
  if (!('serviceWorker' in navigator)) return null;
  try {
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) reg = await navigator.serviceWorker.register('sw.js');
    if (reg.active) return reg;
    return await Promise.race([navigator.serviceWorker.ready, new Promise((ok) => setTimeout(() => ok(null), limiteMs))]);
  } catch { return null; }
}

export function historico() {
  const limite = Date.now() - DIAS_HISTORICO * 86400000;
  return ler('alertas-historico', []).filter((h) => h.hora >= limite);
}

function registrar(item) {
  const lista = [item, ...historico()].slice(0, 20);
  gravar('alertas-historico', lista);
}

// Notificação do próprio aparelho (central de notificações do celular), enviada pelo service worker.
async function mostrarNotificacao(titulo, texto, destino, { nivel = 'alto' } = {}) {
  if (estadoPermissao() !== 'granted') return false;
  const opcoes = {
    body: texto, icon: 'img/icone-maskable-192.png', badge: 'img/icone-192.png',
    tag: `soschuva-${Date.now()}`, renotify: true, timestamp: Date.now(),
    vibrate: nivel === 'alto' ? [220, 120, 220, 120, 400] : [200, 100, 200],
    requireInteraction: nivel === 'alto',
    actions: [{ action: 'abrir', title: nivel === 'alto' ? 'O que fazer agora' : 'Ver previsão' }],
    data: { destino },
  };
  const reg = await registroDoServico();
  if (reg) {
    try { await reg.showNotification(titulo, opcoes); return true; } catch { /* tenta sem as opções extras */ }
    try { await reg.showNotification(titulo, { body: texto, icon: opcoes.icon, data: { destino } }); return true; } catch { return false; }
  }
  try { // computador sem service worker
    const n = new Notification(titulo, { body: texto, icon: opcoes.icon });
    n.onclick = () => { window.focus(); location.hash = destino; };
    return true;
  } catch { return false; }
}

const nivelDoAviso = (titulo) => (/ALTO/.test(titulo) ? 'alto' : /MÉDIO|forte/i.test(titulo) ? 'medio' : 'baixo');

/**
 * Notificação de teste no próprio celular. Pede a permissão se ainda não foi dada.
 * @returns 'enviada' | 'negada' | 'sem-suporte' | 'erro'
 */
export async function testarNotificacao(nivel = 'alto') {
  const exemplos = {
    alto: ['Risco ALTO de alagamento', 'Chuva forte na sua zona entre 16h e 18h. Toque para ver o que fazer.', '#/o-que-fazer'],
    medio: ['Chuva forte se aproximando', 'Começa por volta das 16h perto de você.', '#/previsao'],
    confirmacao: ['Avisos do SOSChuva ativados', 'Você vai receber aqui os alertas de chuva forte e de alagamento.', '#/alertas'],
  };
  const [titulo, texto, destino] = exemplos[nivel] || exemplos.alto;
  let st = estadoPermissao();
  if (st === 'sem-suporte') return 'sem-suporte';
  if (st === 'default') st = await pedirPermissao();
  if (st !== 'granted') return 'negada';
  return (await mostrarNotificacao(titulo, texto, destino, { nivel })) ? 'enviada' : 'erro';
}

/**
 * Chamado sempre que o risco é recalculado. Decide se avisa, sem repetir o mesmo aviso.
 * @returns o aviso disparado (ou null)
 */
export async function avaliarAlertas(risco, agora = new Date()) {
  if (!risco) return null;
  const pref = lerPreferencias();
  const anterior = ler('alerta-ultimo', null);
  const chaveJanela = risco.janela ? formatarHora(new Date(risco.janela.inicio)) : '';
  let aviso = null;

  if (risco.nivel === 'alto' && pref.alto) {
    aviso = { chave: `alto-${chaveJanela}`, titulo: 'Risco ALTO de alagamento', texto: risco.mensagem, destino: '#/o-que-fazer' };
  } else if (risco.janela && risco.janela.pico >= 10 && pref.forte && (new Date(risco.janela.inicio) - agora) / 60000 <= pref.antecedencia) {
    aviso = { chave: `forte-${chaveJanela}`, titulo: 'Chuva forte se aproximando', texto: risco.mensagem, destino: '#/previsao' };
  } else if (risco.nivel === 'medio' && pref.medio) {
    aviso = { chave: `medio-${chaveJanela}`, titulo: 'Risco MÉDIO', texto: risco.mensagem, destino: '#/previsao' };
  } else if (risco.nivel === 'baixo' && anterior && anterior.nivel !== 'baixo') {
    aviso = { chave: 'passou', titulo: 'A chuva forte passou', texto: 'Seu risco voltou para baixo.', destino: '#/inicio' };
  }

  gravar('alerta-ultimo', { nivel: risco.nivel, chave: aviso?.chave ?? anterior?.chave ?? null });
  if (!aviso || anterior?.chave === aviso.chave) return null;

  registrar({ titulo: aviso.titulo, texto: aviso.texto, destino: aviso.destino, hora: agora.getTime() });
  await mostrarNotificacao(aviso.titulo, aviso.texto, aviso.destino, { nivel: nivelDoAviso(aviso.titulo) });
  return aviso;
}

/** Notificação da simulação de risco (demonstração). Não entra no histórico. */
export function notificarSimulacao(risco) {
  if (!risco || risco.nivel === 'baixo') return Promise.resolve(false);
  const destino = risco.nivel === 'alto' ? '#/o-que-fazer' : '#/previsao';
  return mostrarNotificacao(risco.titulo, risco.mensagem, destino, { nivel: risco.nivel });
}

/**
 * Passa ao service worker o mínimo para conferir o risco em segundo plano:
 * posição aproximada (~100 m), se está numa zona e as preferências. Fica só no aparelho.
 */
export async function prepararVerificacaoEmSegundoPlano(pos, zona) {
  if (!pos || typeof caches === 'undefined') return false;
  const config = {
    lat: Math.round(pos.lat * 1000) / 1000, lon: Math.round(pos.lon * 1000) / 1000,
    zona: zona?.situacao || 'desconhecida', pref: lerPreferencias(), atualizado: Date.now(),
    ultimo: ler('alerta-ultimo', null)?.chave || null,
  };
  try {
    const cache = await caches.open('soschuva-config');
    await cache.put(CONFIG_SW, new Response(JSON.stringify(config), { headers: { 'Content-Type': 'application/json' } }));
  } catch { return false; }
  return registrarSincronizacaoPeriodica();
}

/** Pede ao navegador para acordar o SOSChuva a cada ~30 min (só com o app instalado). */
export async function registrarSincronizacaoPeriodica() {
  try {
    if (estadoPermissao() !== 'granted') return false;
    const reg = await navigator.serviceWorker?.ready;
    if (!reg || !('periodicSync' in reg)) return false;
    const perm = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (perm.state !== 'granted') return false;
    await reg.periodicSync.register('soschuva-risco', { minInterval: INTERVALO_MIN * 60 * 1000 });
    return true;
  } catch { return false; }
}

/** Se o app está instalado (aberto como aplicativo, não numa aba). */
export const appInstalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/** Diagnóstico simples para a tela de Alertas. */
export async function diagnostico() {
  const reg = await registroDoServico(1500);
  return {
    permissao: estadoPermissao(),
    servico: reg?.active ? 'ativo' : 'inativo',
    modo: appInstalado() ? 'app instalado' : 'navegador',
  };
}
