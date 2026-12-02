// Tutorial guiado do SOSChuva: destaca cada parte da tela inicial e explica para que serve.
// Funciona no celular e no computador (cada passo diz em qual aparece). Abre pelo menu → Ajuda.
// Acessível: é um diálogo com foco no balão, setas do teclado navegam e Esc fecha.

const PASSOS = [
  { titulo: 'Bem-vindo ao SOSChuva',
    texto: 'Em menos de um minuto, mostramos como saber se a chuva coloca você em risco onde você está.' },
  { alvo: '.pilula-busca', titulo: 'Seu local',
    texto: 'Aqui aparece onde você está e quando a previsão foi atualizada. Toque para ver outro bairro, cidade, endereço ou CEP.',
    textoRecolhido: 'Com o painel recolhido, a busca vira este ícone. Toque para ver outro bairro, cidade, endereço ou CEP.' },
  { alvo: '#cartao-risco', titulo: 'Seu risco agora',
    texto: 'Risco ALTO, MÉDIO ou BAIXO para as próximas 12 horas, sempre escrito e com ícone. Toque para ver o motivo e o que fazer.' },
  { titulo: 'O mapa',
    texto: 'A faixa vermelha é uma zona de alagamento perto de você. A mancha azul é a chuva prevista. Arraste e dê zoom para explorar.',
    textoCelular: 'A faixa vermelha é uma zona de alagamento perto de você. A mancha azul é a chuva prevista. Arraste, dê zoom e gire com dois dedos.',
    textoComputador: 'A faixa vermelha é uma zona de alagamento perto de você. A mancha azul é a chuva prevista. Arraste, use a rodinha para zoom e o botão direito para girar.' },
  { alvo: '#botao-camadas', titulo: 'Camadas do mapa',
    texto: 'Ligue ou desligue as zonas de alagamento, a chuva das próximas horas e o vento em movimento.' },
  { alvo: '#alca-botao', so: 'celular', titulo: 'Resumo do tempo',
    texto: 'Temperatura, chuva e a próxima hora com chuva. Toque ou arraste para cima para ver os detalhes.' },
  { alvo: '#painel-conteudo .resumo', so: 'computador', abrirPainel: true, titulo: 'Agora',
    texto: 'Temperatura, chance de chuva e volume previsto para hoje no seu local.' },
  { alvo: '#horas', abrirPainel: true, titulo: 'Próximas horas',
    texto: 'Chuva e chance de chuva hora a hora. Toque numa hora para ver no mapa onde vai chover.' },
  { alvo: '#botao-lateral', so: 'computador', titulo: 'Recolher o painel',
    texto: 'Recolha o painel para ver o mapa inteiro. Fica só o resumo no canto, como no celular. A tecla Esc volta para o mapa de qualquer tela.' },
  { alvo: '#centralizar', titulo: 'Voltar para você',
    texto: 'Centraliza o mapa de novo na sua posição pelo GPS.' },
  { alvo: '.botao-sos', titulo: 'SOS',
    texto: 'O que fazer antes, durante e depois da chuva forte, e os telefones da Defesa Civil (199), Bombeiros (193) e SAMU (192).' },
  { alvo: '#abrir-menu', titulo: 'Menu',
    texto: 'Previsão completa, alertas, acessibilidade e seus dados. Para ver este tutorial de novo, toque em Ajuda.' },
];

const visivel = (el) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

/**
 * @param {HTMLElement} tela  a tela do mapa
 * @param {{ computador: () => boolean, abrirPainel: () => void, semMovimento: () => boolean, aoFechar?: () => void }} op
 */
export function iniciarTutorial(tela, op) {
  if (tela.querySelector('.tutorial')) return;
  const voltaFoco = document.activeElement;
  const raiz = document.createElement('div');
  raiz.className = 'tutorial';
  raiz.innerHTML = `
    <div class="tutorial-fundo"></div>
    <div class="tutorial-foco" aria-hidden="true"></div>
    <div class="tutorial-balao" role="dialog" aria-modal="true" aria-labelledby="tut-titulo" aria-describedby="tut-texto" tabindex="-1">
      <span class="tutorial-passo" id="tut-passo"></span>
      <h2 id="tut-titulo"></h2>
      <p id="tut-texto"></p>
      <div class="tutorial-pontos" aria-hidden="true"></div>
      <div class="tutorial-acoes">
        <button type="button" class="link-acao" id="tut-pular">Pular</button>
        <span class="tutorial-direita">
          <button type="button" class="botao botao--suave tutorial-botao" id="tut-voltar">Voltar</button>
          <button type="button" class="botao botao--primario tutorial-botao" id="tut-proximo">Próximo</button>
        </span>
      </div>
    </div>`;
  tela.appendChild(raiz);
  const foco = raiz.querySelector('.tutorial-foco'), balao = raiz.querySelector('.tutorial-balao');
  const $ = (s) => raiz.querySelector(s);

  // só os passos que existem nesta tela e neste tamanho
  const passos = PASSOS.filter((p) => !p.so || (p.so === 'computador') === op.computador());
  let i = 0, remedir = 0;

  function posicionar() {
    const p = passos[i];
    let el = p.alvo ? tela.querySelector(p.alvo) : null;
    if (p.alvo && !visivel(el)) el = null;
    const vw = window.innerWidth, vh = window.innerHeight, m = 12;
    const bw = Math.min(360, vw - 2 * m);
    balao.style.width = `${bw}px`;
    if (!el) {
      raiz.classList.add('tutorial--sem-alvo');
      foco.style.cssText = '';
      balao.style.left = `${(vw - bw) / 2}px`;
      balao.style.top = `${Math.max(m, (vh - balao.offsetHeight) / 2)}px`;
      return;
    }
    raiz.classList.remove('tutorial--sem-alvo');
    const r = el.getBoundingClientRect(), pad = 6;
    const raio = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12;
    Object.assign(foco.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + 2 * pad}px`, height: `${r.height + 2 * pad}px`, borderRadius: `${raio + pad}px` });
    // balão embaixo, em cima ou ao lado do destaque, onde couber
    const bh = balao.offsetHeight;
    let top, left;
    if (r.bottom + pad + m + bh <= vh) top = r.bottom + pad + m;
    else if (r.top - pad - m - bh >= 0) top = r.top - pad - m - bh;
    else top = Math.max(m, Math.min(vh - bh - m, r.top + r.height / 2 - bh / 2));
    const lado = top > r.top - pad - m - bh && top < r.bottom + pad; // não coube em cima nem embaixo
    if (lado) left = r.right + pad + m + bw <= vw ? r.right + pad + m : r.left - pad - m - bw;
    else left = r.left + r.width / 2 - bw / 2;
    balao.style.left = `${Math.max(m, Math.min(vw - bw - m, left))}px`;
    balao.style.top = `${top}px`;
  }

  function mostrar(n) {
    i = Math.max(0, Math.min(passos.length - 1, n));
    const p = passos[i];
    const precisaAbrir = p.abrirPainel && op.abrirPainel();
    const recolhido = tela.classList.contains('tela--lateral-recolhida');
    $('#tut-passo').textContent = `${i + 1} de ${passos.length}`;
    $('#tut-titulo').textContent = p.titulo;
    $('#tut-texto').textContent = (recolhido && p.textoRecolhido) || (op.computador() ? p.textoComputador : p.textoCelular) || p.texto;
    $('.tutorial-pontos').innerHTML = passos.map((_, k) => `<span class="${k === i ? 'atual' : ''}"></span>`).join('');
    $('#tut-voltar').hidden = i === 0;
    $('#tut-proximo').textContent = i === passos.length - 1 ? 'Concluir' : i === 0 ? 'Começar' : 'Próximo';
    // espera o painel abrir (se precisou) antes de medir
    requestAnimationFrame(() => requestAnimationFrame(() => { posicionar(); balao.focus({ preventScroll: true }); }));
    // o painel leva um instante para abrir: mede de novo quando a animação termina
    clearTimeout(remedir);
    if (precisaAbrir) remedir = setTimeout(posicionar, op.semMovimento() ? 30 : 420);
    if (p.alvo) tela.querySelector(p.alvo)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: op.semMovimento() ? 'auto' : 'smooth' });
  }

  function fechar() {
    window.removeEventListener('resize', posicionar);
    document.removeEventListener('keydown', teclas, true);
    raiz.classList.add('tutorial--saindo');
    setTimeout(() => raiz.remove(), op.semMovimento() ? 0 : 200);
    try { localStorage.setItem('soschuva.tutorial-visto', 'true'); } catch { /* sem armazenamento */ }
    voltaFoco?.focus?.({ preventScroll: true });
    op.aoFechar?.();
  }

  function teclas(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fechar(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); i === passos.length - 1 ? fechar() : mostrar(i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); mostrar(i - 1); }
    else if (e.key === 'Tab') { // mantém o foco dentro do balão
      const f = [...balao.querySelectorAll('button:not([hidden])')];
      if (!f.length) return;
      const primeiro = f[0], ultimo = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === balao)) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    }
  }

  $('#tut-proximo').addEventListener('click', () => (i === passos.length - 1 ? fechar() : mostrar(i + 1)));
  $('#tut-voltar').addEventListener('click', () => mostrar(i - 1));
  $('#tut-pular').addEventListener('click', fechar);
  $('.tutorial-fundo').addEventListener('click', () => mostrar(i + 1 < passos.length ? i + 1 : i));
  window.addEventListener('resize', posicionar);
  document.addEventListener('keydown', teclas, true);
  mostrar(0);
}

export const tutorialVisto = () => { try { return localStorage.getItem('soschuva.tutorial-visto') === 'true'; } catch { return true; } };
