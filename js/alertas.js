// Alertas do SOSChuva: preferências, histórico e disparo.
// Os avisos aparecem dentro do próprio SOSChuva (descem no topo da tela e o celular vibra).
// Enquanto o app está aberto, a tela do mapa confere o risco a cada 30 minutos.
import { ler, gravar } from './store.js?v=26';
import { formatarHora } from './previsao.js?v=26';
import { mostrarBanner } from './banner.js?v=26';

export const INTERVALO_MIN = 30;

const PADRAO = { alto: true, forte: true, medio: false, antecedencia: 60 };
const DIAS_HISTORICO = 7;

export const lerPreferencias = () => ({ ...PADRAO, ...ler('alertas', {}) });
export const gravarPreferencias = (p) => gravar('alertas', p);

export function historico() {
  const limite = Date.now() - DIAS_HISTORICO * 86400000;
  return ler('alertas-historico', []).filter((h) => h.hora >= limite);
}

function registrar(item) {
  const lista = [item, ...historico()].slice(0, 20);
  gravar('alertas-historico', lista);
}

const nivelDoAviso = (titulo) => (/ALTO/.test(titulo) ? 'alto' : /passou/.test(titulo) ? 'baixo' : 'medio');

/** Aviso de teste (tela de Alertas e botão de demonstração). Não entra no histórico. */
export function testarNotificacao(nivel = 'alto') {
  const exemplos = {
    alto: ['Risco ALTO de alagamento', 'Chuva forte na sua zona entre 16h e 18h. Toque para ver o que fazer.', '#/o-que-fazer'],
    medio: ['Chuva forte se aproximando', 'Começa por volta das 16h perto de você.', '#/previsao'],
  };
  const [titulo, texto, destino] = exemplos[nivel] || exemplos.alto;
  mostrarBanner({ titulo, texto, nivel, destino });
  return 'enviada';
}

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
  mostrarBanner({ titulo: aviso.titulo, texto: aviso.texto, nivel: nivelDoAviso(aviso.titulo), destino: aviso.destino });
  return aviso;
}

/** Aviso da simulação de risco (demonstração). Não entra no histórico. */
export function notificarSimulacao(risco) {
  if (!risco || risco.nivel === 'baixo') return false;
  mostrarBanner({ titulo: risco.titulo, texto: risco.mensagem, nivel: risco.nivel, destino: risco.nivel === 'alto' ? '#/o-que-fazer' : '#/previsao' });
  return true;
}
