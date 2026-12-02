// Regra de risco do SOSChuva (definida no pré-projeto):
//  ALTO  = dentro ou perto de zona de alagamento E chuva forte prevista (>= 10 mm/h)
//  MÉDIO = chuva forte prevista fora da zona, OU zona de alagamento com chuva moderada (>= 2,5 mm/h)
//  BAIXO = demais casos
import { proximasHoras, formatarHora } from './previsao.js?v=28';

export const JANELA_HORAS = 12;
const FORTE = 10;
const MODERADA = 2.5;

function janelaDe(horas, limite) {
  const acima = horas.filter((h) => h.mm >= limite);
  if (!acima.length) return null;
  const inicio = acima[0].data;
  const fim = new Date(acima[acima.length - 1].data.getTime() + 3600000);
  return { inicio, fim, pico: Math.max(...acima.map((h) => h.mm)) };
}

function textoJanela(j) {
  return `entre ${formatarHora(j.inicio)} e ${formatarHora(j.fim)}`;
}

/**
 * @param previsao resultado de buscarPrevisao
 * @param zona {situacao: 'dentro'|'perto'|'fora'|'desconhecida'}
 */
export function calcularRisco(previsao, zona, agora = new Date()) {
  const horas = proximasHoras(previsao, JANELA_HORAS, agora);
  const forte = janelaDe(horas, FORTE);
  const moderada = janelaDe(horas, MODERADA);
  const naZona = zona.situacao === 'dentro' || zona.situacao === 'perto';
  const ondeZona = zona.situacao === 'dentro' ? 'Você está numa zona de risco de alagamento' : 'Você está perto de uma zona de risco de alagamento';

  if (naZona && forte) {
    return { nivel: 'alto', titulo: 'Risco ALTO de alagamento', mensagem: `${ondeZona} e há chuva forte prevista ${textoJanela(forte)}.`, janela: forte };
  }
  if (forte) {
    return { nivel: 'medio', titulo: 'Risco MÉDIO', mensagem: `Chuva forte prevista ${textoJanela(forte)}. Evite córregos e ruas que costumam alagar.`, janela: forte };
  }
  if (naZona && moderada) {
    return { nivel: 'medio', titulo: 'Risco MÉDIO', mensagem: `${ondeZona}. Chuva moderada prevista ${textoJanela(moderada)}: fique atento.`, janela: moderada };
  }
  const semZona = zona.situacao === 'desconhecida' ? ' (zonas de risco indisponíveis agora)' : '';
  if (naZona) {
    return { nivel: 'baixo', titulo: 'Risco BAIXO', mensagem: `${ondeZona}, mas não há chuva forte prevista nas próximas ${JANELA_HORAS} horas.`, janela: null };
  }
  return { nivel: 'baixo', titulo: 'Risco BAIXO', mensagem: `Sem chuva forte prevista para a sua região nas próximas ${JANELA_HORAS} horas${semZona}.`, janela: null };
}
