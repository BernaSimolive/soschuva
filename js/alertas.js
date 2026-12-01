// Alertas do SOSChuva: preferências, permissão do navegador, histórico e disparo.
// Funciona com o SOSChuva aberto (inclusive em segundo plano numa aba). Aviso com o
// sistema totalmente fechado exige um servidor de Web Push (previsto para a versão final).
import { ler, gravar } from './store.js';
import { formatarHora } from './previsao.js';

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
  try { return await Notification.requestPermission(); } catch { return Notification.permission; }
}

export function historico() {
  const limite = Date.now() - DIAS_HISTORICO * 86400000;
  return ler('alertas-historico', []).filter((h) => h.hora >= limite);
}

function registrar(item) {
  const lista = [item, ...historico()].slice(0, 20);
  gravar('alertas-historico', lista);
}

async function mostrarNotificacao(titulo, texto, destino) {
  if (estadoPermissao() !== 'granted') return false;
  const opcoes = { body: texto, icon: 'img/icone-192.png', badge: 'img/icone-192.png', tag: 'soschuva', data: { destino } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await reg.showNotification(titulo, opcoes); return true; }
    const n = new Notification(titulo, opcoes);
    n.onclick = () => { window.focus(); location.hash = destino; };
    return true;
  } catch {
    return false;
  }
}

/** Notificação de teste (botão na tela de Alertas). */
export function testarNotificacao() {
  return mostrarNotificacao('SOSChuva · teste', 'Assim chega o aviso quando o seu risco subir.', '#/inicio');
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
  await mostrarNotificacao(aviso.titulo, aviso.texto, aviso.destino);
  return aviso;
}

/** Notificação da simulação de risco (demonstração). Não entra no histórico. */
export function notificarSimulacao(risco) {
  if (!risco || risco.nivel === 'baixo') return Promise.resolve(false);
  return mostrarNotificacao(`${risco.titulo} (simulação)`, risco.mensagem, risco.nivel === 'alto' ? '#/o-que-fazer' : '#/previsao');
}
