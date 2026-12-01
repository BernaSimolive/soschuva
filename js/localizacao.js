// GPS pelo navegador (navigator.geolocation). A posição fica só na memória da página.

export const ERROS_GPS = {
  sem_suporte: 'Este navegador não oferece localização. Você pode buscar seu bairro.',
  inseguro: 'A localização só funciona em endereço seguro (https). Abra o SOSChuva pelo link oficial.',
  negado: 'Você não permitiu o acesso à localização. Para ativar, toque no cadeado ao lado do endereço do site e permita "Localização". Ou busque seu bairro.',
  indisponivel: 'Não conseguimos encontrar sua posição agora. Verifique se o GPS do celular está ligado e tente de novo.',
  tempo: 'O GPS demorou demais para responder. Tente de novo em um lugar aberto, ou busque seu bairro.',
};

function codigoDoErro(erro) {
  if (!erro) return 'indisponivel';
  if (erro.code === 1) return 'negado';
  if (erro.code === 3) return 'tempo';
  return 'indisponivel';
}

/** Pede a posição uma vez. Resolve com {lat, lon, precisao, hora} ou rejeita com {codigo, mensagem}. */
export function pedirPosicao({ tempoLimite = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject({ codigo: 'sem_suporte', mensagem: ERROS_GPS.sem_suporte });
      return;
    }
    if (window.isSecureContext === false) {
      reject({ codigo: 'inseguro', mensagem: ERROS_GPS.inseguro });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        precisao: pos.coords.accuracy,
        direcao: pos.coords.heading,
        hora: pos.timestamp,
      }),
      (erro) => {
        const codigo = codigoDoErro(erro);
        reject({ codigo, mensagem: ERROS_GPS[codigo] });
      },
      { enableHighAccuracy: true, timeout: tempoLimite, maximumAge: 30000 },
    );
  });
}

/** Acompanha a posição em tempo real. Retorna uma função para parar. */
export function acompanharPosicao(aoMudar, aoErrar) {
  if (!('geolocation' in navigator)) {
    aoErrar?.({ codigo: 'sem_suporte', mensagem: ERROS_GPS.sem_suporte });
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (pos) => aoMudar({
      lat: pos.coords.latitude,
      lon: pos.coords.longitude,
      precisao: pos.coords.accuracy,
      direcao: pos.coords.heading,
      hora: pos.timestamp,
    }),
    (erro) => {
      const codigo = codigoDoErro(erro);
      aoErrar?.({ codigo, mensagem: ERROS_GPS[codigo] });
    },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}
