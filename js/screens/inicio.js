// Tela 2 — Início com mapa: GPS ao vivo, zonas de alagamento, risco e próximas horas.
import { icones } from '../icones.js?v=27';
import { acompanharPosicao } from '../localizacao.js?v=27';
import {
  buscarPrevisao, ultimaPrevisaoSalva, classificarChuva, classificarPeriodo, proximasHoras, horasDeHoje,
  formatarMm, formatarHora, formatarHorario, quandoChove, classificarVento, direcaoDoVento,
} from '../previsao.js?v=27';
import { carregarZonas, situacaoNaZona, RAIO_ZONA_M } from '../zonas.js?v=27';
import { calcularRisco } from '../risco.js?v=27';
import { buscarAreaDeChuva, LIMITE_FORTE, picoDoQuadro } from '../chuva-area.js?v=27';
import { criarCamadaChuva, GRADIENTE_LEGENDA } from '../camada-chuva.js?v=27';
import { criarCamadaVento } from '../camada-vento.js?v=27';
import { ler, gravar } from '../store.js?v=27';
import { avaliarAlertas } from '../alertas.js?v=27';
import { criarMapa } from '../mapa.js?v=27';
import { CENARIOS, eCenario, previsaoSimulada, zonasSimuladas, areaSimulada } from '../simulacao.js?v=27';
import { notificarSimulacao, INTERVALO_MIN, testarNotificacao } from '../alertas.js?v=27';
import { demoAtivo, painelDemoHtml } from '../demo.js?v=27';
import { iniciarTutorial } from '../tutorial.js?v=27';
import { VERSAO_APP } from '../versao.js?v=27';

const SAO_PAULO = { lat: -23.5505, lon: -46.6333 };
const RECARREGAR_APOS_M = 300;

const iconeMenu = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const iconeBussola = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 15.5 12h-7z" fill="#EF4444"/><path d="M12 21.5 8.5 12h7z" fill="#94A3B8"/></svg>';
const iconeCamadas = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="m3 13 9 5 9-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const chevron = '<svg class="chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const seta = (cor) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 18 6-6-6-6" stroke="${cor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const coresRisco = {
  alto: { classe: 'aviso--alto', cor: '#991B1B' },
  medio: { classe: 'aviso--medio', cor: '#92400E' },
  baixo: { classe: 'aviso--baixo', cor: '#166534' },
  neutro: { classe: 'aviso--info', cor: '#1D4ED8' },
};

function distanciaM(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6371000;
}

export function render(app, { estado, params = {} }) {
  const simularSemSinal = params.simular === 'sem-sinal';
  const cenario = eCenario(params.simular) ? params.simular : null;
  estado.simulacao = cenario; // outras telas (previsão, o que fazer) mostram o mesmo cenário
  if (!cenario && estado.previsao?.simulada) { estado.previsao = null; estado.zona = null; }
  let usarGps = ler('usar-gps', true);
  const simularSemLocal = params.simular === 'sem-localizacao';
  app.innerHTML = `
  <div class="tela tela--mapa">
    <h1 class="visualmente-oculto">Mapa e meu risco</h1>
    <div id="faixa-sinal" class="faixa-sinal" role="status" hidden>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M5 12.6a10 10 0 0 1 3.4-2M15.6 10.6a10 10 0 0 1 3.4 2M8.5 16.3a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span id="faixa-texto">Sem sinal</span>
      <button type="button" id="faixa-tentar">Tentar de novo</button>
    </div>
    <div id="mapa" class="mapa" role="region" aria-label="Mapa com a sua posição e as zonas de alagamento"></div>

    <div class="mapa-topo">
      <div class="barra-busca">
        <button type="button" class="botao-redondo" id="abrir-menu" aria-label="Abrir menu" aria-expanded="false" aria-controls="menu-lateral">${iconeMenu}</button>
        <a class="pilula-busca" href="#/busca" aria-label="Buscar outro local" title="Buscar outro local">
          ${icones.busca('#334E68')}
          <span class="pilula-textos">
            <strong id="nome-local">Sua localização</strong>
            <span class="status-gps"><span class="bolinha" id="bolinha-gps"></span><span id="texto-gps">Procurando o GPS…</span></span>
          </span>
        </a>
        <button type="button" class="botao-redondo" id="botao-camadas" aria-label="Camadas do mapa" aria-expanded="false" aria-controls="painel-camadas">${iconeCamadas}</button>
      </div>

      <div id="vendo-local" class="vendo-local" hidden>
        <span id="vendo-texto"></span>
        <button type="button" id="voltar-gps" class="link-acao">Voltar ao meu GPS</button>
      </div>
      <div id="faixa-simulacao" class="faixa-simulacao" hidden>
        <span><strong>Simulação</strong> · <span id="simulacao-texto"></span></span>
        <a href="#/inicio" class="link-acao">Sair</a>
      </div>
      <section id="cartao-risco" class="aviso aviso--info cartao-risco" aria-live="polite" aria-label="Seu nível de risco agora">
        <button type="button" class="risco-cabeca" id="risco-cabeca" aria-expanded="false" aria-controls="risco-detalhe">
          <span id="risco-icone">${icones.info()}</span><strong id="risco-titulo">Calculando seu risco…</strong>${chevron}
        </button>
        <div class="risco-detalhe" id="risco-detalhe"><div class="risco-detalhe-dentro"><span id="risco-mensagem">Buscando a previsão e as zonas de alagamento perto de você.</span><span id="risco-acao"></span></div></div>
      </section>
    </div>

    <div id="painel-camadas" class="painel-camadas" role="group" aria-label="Camadas do mapa" hidden>
      <span class="painel-titulo">Áreas em alerta</span>
      <label class="interruptor"><span><span class="amostra amostra--zona"></span>Zonas de alagamento</span>
        <input type="checkbox" role="switch" id="camada-zonas" checked></label>
      <label class="interruptor interruptor--azul"><span><span class="amostra amostra--chuva"></span>Chuva · próximas 12 h</span>
        <input type="checkbox" role="switch" id="camada-chuva" checked></label>
      <label class="interruptor interruptor--cinza"><span><span class="amostra amostra--vento" aria-hidden="true"></span>Vento · partículas</span>
        <input type="checkbox" role="switch" id="camada-vento" ${ler('camada-vento', false) ? 'checked' : ''}></label>
      <p class="painel-fonte">Zonas: cursos d'água do OpenStreetMap · Chuva e vento: Open-Meteo</p>
    </div>

    <div id="chip-hora" class="chip-hora" hidden>
      <span>${icones.nuvem('#1D4ED8', 16)}<span id="chip-hora-texto">Chuva às 16h</span></span>
      <button type="button" id="chip-hora-agora" class="link-acao">Ver agora</button>
    </div>

    <div class="botoes-flutuantes">
      ${demoAtivo() ? `<button type="button" class="botao-demo" id="botao-demo" aria-label="Demonstração do protótipo" aria-expanded="false" aria-controls="painel-demo">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 3h6M10 3v6.5L4.8 18.2A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-2.8L14 9.5V3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 15h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>` : ''}
      <button type="button" class="botao-redondo botao-redondo--48 botao-bussola" id="bussola" aria-label="Voltar o mapa para o norte" hidden><span id="bussola-icone">${iconeBussola}</span></button>
      <button type="button" class="botao-redondo botao-redondo--48" id="centralizar" aria-label="Centralizar no GPS">${icones.navegar('#2563EB', 22)}</button>
      <a class="botao-redondo botao-redondo--48 botao-sos" href="#/o-que-fazer" aria-label="SOS: o que fazer e contatos de emergência">SOS</a>
    </div>

    <section class="painel-inferior" aria-label="Agora e próximas horas">
      <button type="button" class="alca-botao" id="alca-botao" aria-expanded="false" aria-controls="painel-conteudo" aria-label="Mostrar detalhes do tempo">
        <span class="alca" aria-hidden="true"></span>
        <span class="resumo-mini" aria-hidden="true"><span id="m-temp">–</span><span class="sep"></span><span id="m-int" class="m-int">–</span><span class="sep"></span><span id="m-vol">–</span>${chevron}</span>
      </button>
      <div class="painel-conteudo" id="painel-conteudo">
      <div class="resumo">
        <div class="bloco"><span class="rotulo">Temperatura</span><strong id="r-temp" class="valor">–</strong><span id="r-temp-nota" class="nota">&nbsp;</span></div>
        <div class="bloco" id="bloco-int"><span class="rotulo">Intensidade</span><strong id="r-int" class="valor valor--menor">–</strong><span id="r-int-nota" class="nota">escala INMET</span></div>
        <div class="bloco"><span class="rotulo">Volume hoje</span><strong id="r-vol" class="valor">–</strong><span id="r-vol-nota" class="nota">&nbsp;</span></div>
      </div>
      <p class="linha-vento" id="r-vento" hidden></p>
      <div class="titulo-linha"><h2 class="titulo-secao">Próximas horas</h2><span class="dica">toque para ver no mapa</span></div>
      <ol class="horas horas--rolagem" id="horas" aria-label="Chuva nas próximas 12 horas. Toque numa hora para ver a chuva no mapa"></ol>
      <div class="legenda-chuva" aria-hidden="true"><span>fraca</span><span class="lt-barra" style="background:${GRADIENTE_LEGENDA}"></span><span>muito forte</span></div>
      <a class="botao botao--suave" href="#/previsao">Ver previsão completa ${seta('#1D4ED8')}</a>
      </div>
    </section>

    <button type="button" class="botao-lateral" id="botao-lateral" aria-controls="painel-conteudo" aria-expanded="true" aria-label="Recolher painel lateral" title="Recolher painel">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 6-6 6 6 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>

    <div id="menu-fundo" class="menu-fundo" hidden></div>
    <nav id="menu-lateral" class="menu-lateral" aria-label="Menu" hidden>
      <div class="menu-topo">
        <span class="marca">${icones.nuvem()}SOSChuva</span>
        <button type="button" class="botao-redondo botao-redondo--suave" id="fechar-menu" aria-label="Fechar menu">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
        </button>
      </div>
      <a class="item-menu item-menu--atual" href="#/inicio" aria-current="page">Mapa e meu risco</a>
      <a class="item-menu" href="#/previsao">Previsão completa</a>
      <a class="item-menu item-menu--sos" href="#/o-que-fazer">O que fazer · SOS</a>
      <a class="item-menu" href="#/busca">Buscar local</a>
      <a class="item-menu" href="#/alertas">Alertas</a>
      <a class="item-menu" href="#/acessibilidade">Acessibilidade e dados</a>
      <button type="button" class="item-menu item-menu--ajuda" id="abrir-ajuda">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17" r="1.2" fill="currentColor"/></svg>
        Ajuda · como usar o app
      </button>
      <p class="menu-versao">SOSChuva · versão ${VERSAO_APP}</p>
    </nav>

    ${demoAtivo() ? painelDemoHtml(CENARIOS) : ''}

    <div id="modal-local" class="modal-fundo" hidden>
      <div class="modal-local" role="dialog" aria-modal="true" aria-labelledby="modal-local-titulo" aria-describedby="modal-local-texto">
        <div class="modal-ilustracao" aria-hidden="true">
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="30" fill="#DBEAFE"/><path d="M32 49s-13-11.3-13-22a13 13 0 0 1 26 0c0 10.7-13 22-13 22z" fill="#2563EB"/><circle cx="32" cy="27" r="5" fill="#fff"/><path d="M14 14l36 36" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M14 14l36 36" stroke="#94A3B8" stroke-width="3" stroke-linecap="round"/></svg>
        </div>
        <h2 id="modal-local-titulo">Sem acesso à sua localização</h2>
        <p id="modal-local-texto">O uso da localização está desligado. Sem ele, o SOSChuva não consegue saber se você está numa zona de alagamento nem avisar quando a chuva forte chegar perto.</p>
        <p class="modal-nota">Sua posição é usada só no seu aparelho para calcular o risco.</p>
        <button type="button" class="botao botao--primario" id="modal-permitir">${icones.navegar('#fff', 20)} Permitir localização</button>
        <button type="button" class="botao botao--suave" id="modal-agora-nao">Agora não, vou buscar um local</button>
      </div>
    </div>

    <div id="carregando" class="carregando-tela" role="status" aria-live="polite" ${simularSemSinal ? 'hidden' : ''}>
      <div class="carregando-caixa">
        <span class="spinner" aria-hidden="true"><span></span></span>
        <strong>SOSChuva</strong>
        <span id="carregando-texto">Procurando sua localização…</span>
      </div>
    </div>
  </div>`;

  const $ = (s) => app.querySelector(s);
  const cartao = $('#cartao-risco');
  const tela = app.querySelector('.tela--mapa');
  // Mostra/esconde com animação de entrada e saída (o atributo hidden continua valendo para leitores de tela)
  function mostrarComAnimacao(el, abrir) {
    clearTimeout(el._saida);
    if (abrir) { el.classList.remove('fechando'); el.hidden = false; return; }
    if (el.hidden) return;
    el.classList.add('fechando');
    el._saida = setTimeout(() => { el.hidden = true; el.classList.remove('fechando'); }, 220);
  }

  // ---------- Mapa (MapLibre: pode girar com dois dedos) ----------
  const inicio = estado.posicao || SAO_PAULO;
  const mapa = criarMapa($('#mapa'), { lat: inicio.lat, lon: inicio.lon, zoom: estado.posicao ? 16 : 12 });
  const bussola = $('#bussola');
  mapa.aoGirar(() => {
    const graus = mapa.nativo.getBearing();
    bussola.hidden = Math.abs(graus) < 0.5;
    $('#bussola-icone').style.transform = `rotate(${-graus}deg)`;
  });
  bussola.addEventListener('click', () => mapa.paraNorte());

  function desenharZonas(cursos, ponto) {
    let etiqueta = null;
    // etiqueta na zona mais próxima, a ~150 m da pessoa (para não cobrir o ponto do GPS)
    if (ponto && cursos.length) {
      const z = situacaoNaZona(ponto, cursos);
      const curso = cursos.find((c) => c.nome === z.nome) || cursos[0];
      const amostras = [];
      for (let i = 1; i < curso.pontos.length; i++) {
        const a = curso.pontos[i - 1], b = curso.pontos[i];
        const passos = Math.max(1, Math.ceil(distanciaM(a, b) / 20));
        for (let k = 0; k <= passos; k++) {
          amostras.push({ lat: a.lat + ((b.lat - a.lat) * k) / passos, lon: a.lon + ((b.lon - a.lon) * k) / passos });
        }
      }
      const meio = amostras.reduce((melhor, q) => {
        const dif = Math.abs(distanciaM(ponto, q) - 150);
        return dif < melhor.dif ? { dif, q } : melhor;
      }, { dif: Infinity, q: curso.pontos[0] }).q;
      etiqueta = { ...meio, html: `${icones.alerta('#B91C1C', 14)}Zona de alagamento` };
    }
    mapa.zonas(cursos, etiqueta);
  }

  const semMovimento = () => document.documentElement.dataset.movimento === 'reduzido' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ---------- Chuva ao redor: mancha suave; a hora vem dos botões "Próximas horas" ----------
  let ultimaArea = null;
  let quadro = 0;
  const camadaChuva = criarCamadaChuva(mapa);
  const camadaVento = criarCamadaVento(mapa, $('#mapa'), { semMovimento });
  let ventoLigado = ler('camada-vento', false) === true;
  camadaVento.ligar(ventoLigado);
  const chipHora = $('#chip-hora');
  function mostrarQuadro(k) {
    const area = ultimaArea;
    quadro = k;
    camadaVento.quadro(k);
    // destaca a hora escolhida no painel
    app.querySelectorAll('#horas .hora').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.k) === k)));
    chipHora.hidden = k === 0 || !area || (!camadaChuvaLigada && !ventoLigado);
    if (area) $('#chip-hora-texto').textContent = `${camadaChuvaLigada ? 'Chuva' : 'Vento'} no mapa às ${formatarHora(area.horas[k])}`;
    if (!area || !camadaChuvaLigada) return;
    camadaChuva.desenhar(k);
    const pico = picoDoQuadro(area, k);
    mapa.etiquetaChuva(pico.mm >= LIMITE_FORTE ? pico.ponto : null,
      `${icones.nuvem('#1E40AF', 14)}${pico.mm >= 50 ? 'Chuva muito forte' : 'Chuva forte'}`);
  }
  $('#chip-hora-agora').addEventListener('click', () => mostrarQuadro(0));
  function desenharChuva(area) {
    camadaVento.definir(area);
    if (!area || !camadaChuvaLigada) {
      camadaChuva.remover(); mapa.etiquetaChuva(null);
      chipHora.hidden = true;
      return;
    }
    camadaChuva.definir(area);
    mostrarQuadro(Math.min(quadro, area.horas.length - 1));
  }
  async function carregarChuva(pos) {
    if (cenario) { ultimaArea = areaSimulada(cenario, pos); quadro = 0; desenharChuva(ultimaArea); return; }
    try {
      ultimaArea = await buscarAreaDeChuva(pos.lat, pos.lon);
      quadro = 0;
      if (!destruido) desenharChuva(ultimaArea);
    } catch { /* a área é um extra: se falhar, o risco continua valendo */ }
  }

  let marcador = false;
  function atualizarMarcador(pos, ativo = true) { mapa.posicao(pos, ativo); marcador = true; }
  function mostrarLocal(local) { mapa.local(local); }
  function etiquetarUltimaPosicao(pos) {
    mapa.ultimaPosicao(pos, pos ? `Última posição · ${formatarHorario(new Date(pos.hora))}` : '');
  }

  // ---------- Painel inferior arrastável (começa recolhido) ----------
  const folha = $('.painel-inferior'), conteudo = $('#painel-conteudo'), alca = $('#alca-botao');
  const largo = matchMedia('(min-width: 1024px)');
  let painelAberto = false;
  let deslocamento = 0;
  // no computador a coluna lateral pode ser recolhida: fica só a barra-resumo, como no celular
  let lateralRecolhida = false; // sempre abre com o painel aberto
  const alturaConteudo = () => conteudo.offsetHeight + 12; // + gap
  function aplicarDeslocamento(d, animar = true) {
    deslocamento = largo.matches ? 0 : Math.max(0, Math.min(d, alturaConteudo()));
    folha.classList.toggle('arrastando', !animar);
    folha.style.setProperty('--desloc', `${deslocamento}px`);
    // Botões flutuantes e créditos do mapa ficam sempre logo acima da parte visível do painel
    tela.style.setProperty('--altura-painel', `${Math.ceil(folha.offsetHeight - deslocamento)}px`);
  }
  function abrirPainel(abrir, animar = true) {
    if (largo.matches) lateralRecolhida = !abrir;
    painelAberto = largo.matches ? !lateralRecolhida : abrir;
    tela.classList.toggle('tela--lateral-recolhida', largo.matches && lateralRecolhida);
    const bl = $('#botao-lateral');
    if (bl) { bl.setAttribute('aria-expanded', String(painelAberto)); bl.setAttribute('aria-label', painelAberto ? 'Recolher painel lateral' : 'Mostrar painel lateral'); bl.title = painelAberto ? 'Recolher painel' : 'Mostrar painel'; }
    alca.setAttribute('aria-expanded', String(painelAberto));
    rotularAlca();
    folha.classList.toggle('painel-inferior--aberto', painelAberto);
    conteudo.inert = !painelAberto;
    aplicarDeslocamento(painelAberto ? 0 : alturaConteudo(), animar);
  }
  function rotularAlca() {
    alca.setAttribute('aria-label', `${painelAberto ? 'Recolher' : 'Mostrar'} detalhes do tempo${alca.dataset.resumo || ''}`);
  }
  let inicioArrasto = null, arrastou = false;
  alca.addEventListener('pointerdown', (e) => {
    if (largo.matches) return;
    inicioArrasto = { y: e.clientY, d: deslocamento, t: performance.now() };
    arrastou = false;
    alca.setPointerCapture(e.pointerId);
  });
  alca.addEventListener('pointermove', (e) => {
    if (!inicioArrasto) return;
    const dy = e.clientY - inicioArrasto.y;
    if (Math.abs(dy) > 6) arrastou = true;
    if (arrastou) aplicarDeslocamento(inicioArrasto.d + dy, false);
  });
  const soltar = (e) => {
    if (!inicioArrasto) return;
    if (arrastou) {
      const dy = e.clientY - inicioArrasto.y;
      const velocidade = dy / Math.max(1, performance.now() - inicioArrasto.t);
      const abrir = Math.abs(velocidade) > 0.5 ? velocidade < 0 : deslocamento < alturaConteudo() / 2;
      abrirPainel(abrir);
    }
    inicioArrasto = null;
  };
  alca.addEventListener('pointerup', soltar);
  alca.addEventListener('pointercancel', soltar);
  alca.addEventListener('click', () => { if (arrastou) { arrastou = false; return; } if (largo.matches) alternarLateral(true); else abrirPainel(!painelAberto); });
  const observador = new ResizeObserver(() => aplicarDeslocamento(painelAberto ? 0 : alturaConteudo(), false));
  observador.observe(folha);
  observador.observe(conteudo);
  // no computador o painel lateral começa logo abaixo da busca e do aviso de risco
  const telaMapa = $('.tela--mapa'), topo = $('.mapa-topo');
  const observaTopo = new ResizeObserver(() => telaMapa.style.setProperty('--altura-topo-h', `${topo.offsetHeight}px`));
  if (topo) observaTopo.observe(topo);
  function alternarLateral(abrir) {
    abrirPainel(abrir);
    // o mapa muda de largura: recalcula depois da animação (e o vento acompanha)
    setTimeout(() => { mapa.redimensionar(); window.dispatchEvent(new Event('resize')); }, semMovimento() ? 0 : 320);
  }
  $('#botao-lateral').addEventListener('click', () => alternarLateral(lateralRecolhida));
  // recolhido, o ícone de risco abre o painel (com o risco por extenso) em vez do detalhe
  $('#risco-cabeca').addEventListener('click', (e) => {
    if (!(largo.matches && lateralRecolhida)) return;
    e.stopImmediatePropagation(); alternarLateral(true);
  }, { capture: true });
  largo.addEventListener?.('change', () => abrirPainel(largo.matches ? !lateralRecolhida : painelAberto, false));
  abrirPainel(largo.matches ? !lateralRecolhida : false, false);

  // ---------- Sinal: GPS e internet ----------
  let semInternet = simularSemSinal || !navigator.onLine;
  let semGps = simularSemSinal || !usarGps;
  let horaPrevisao = null;
  function atualizarSinal() {
    const faixa = $('#faixa-sinal');
    const hora = horaPrevisao ? formatarHorario(new Date(horaPrevisao)) : null;
    const horaPos = estado.posicao?.hora ? formatarHorario(new Date(estado.posicao.hora)) : hora;
    let texto = null;
    if (semGps && semInternet) texto = 'Sem sinal de GPS e de internet';
    else if (semInternet) texto = `Sem internet${hora ? ` · mapa e previsão de ${hora}` : ''}`;
    else if (semGps && usarGps) texto = `Sem sinal de GPS${horaPos ? ` · última posição às ${horaPos}` : ''}`;
    faixa.hidden = !texto;
    if (texto) $('#faixa-texto').textContent = texto;
    tela.classList.toggle('tela--sem-sinal', !!texto);
    if (estado.local) {
      status(`Local buscado${hora ? ` · atualizado às ${hora}` : ''}`, semInternet ? '#D97706' : 'var(--verde-ok)');
    } else if (semGps) {
      status(usarGps ? (horaPos ? `Sem sinal · última posição às ${horaPos}` : 'Sem sinal de GPS') : 'Localização desligada', '#94A3B8');
    } else if (semInternet) {
      status(`GPS ativo · sem internet desde ${hora || 'agora'}`, '#D97706');
    } else {
      status(`GPS ativo · atualizado às ${hora || '–'}`, 'var(--verde-ok)');
    }
    if (estado.posicao && marcador) atualizarMarcador(estado.posicao, !semGps);
    etiquetarUltimaPosicao(semGps && estado.posicao ? estado.posicao : null);
  }

  // ---------- Status, risco e painel ----------
  function status(texto, cor) {
    $('#texto-gps').textContent = texto;
    $('#bolinha-gps').style.background = cor;
  }

  // Cartão de risco compacto: só o título; toque para ver a explicação
  let riscoAberto = false;
  const cabecaRisco = $('#risco-cabeca');
  function abrirRisco(abrir) {
    riscoAberto = abrir;
    cartao.classList.toggle('cartao-risco--aberto', abrir);
    cabecaRisco.setAttribute('aria-expanded', String(abrir));
  }
  cabecaRisco.addEventListener('click', () => abrirRisco(!riscoAberto));
  let nivelAnterior = null;
  function preencherCartao(classe, cor, titulo, mensagem, acaoHtml, nivel) {
    cartao.className = `aviso ${classe} cartao-risco${riscoAberto ? ' cartao-risco--aberto' : ''}`;
    $('#risco-icone').innerHTML = icones.alerta(cor);
    $('#risco-titulo').textContent = titulo;
    $('#risco-mensagem').innerHTML = mensagem;
    $('#risco-acao').innerHTML = acaoHtml;
    if (nivel !== nivelAnterior) { // pequena animação quando o nível muda
      cartao.classList.remove('cartao-risco--mudou'); void cartao.offsetWidth; cartao.classList.add('cartao-risco--mudou');
      nivelAnterior = nivel;
    }
    esconderCarregando();
  }

  function mostrarRisco(risco) {
    const c = coresRisco[risco.nivel] || coresRisco.neutro;
    preencherCartao(c.classe, c.cor, risco.titulo, risco.mensagem,
      risco.nivel !== 'baixo' ? `<a class="link-acao" style="color:${c.cor}" href="#/o-que-fazer">O que fazer agora ${seta(c.cor)}</a>` : '', risco.nivel);
  }

  function mostrarAviso(titulo, texto, acaoHtml = '') {
    preencherCartao('aviso--medio', '#92400E', titulo, texto, acaoHtml, 'aviso:' + titulo);
    abrirRisco(true); // avisos de problema já vêm abertos: a pessoa precisa da ação
  }

  // ---------- Tela de carregamento ----------
  const telaCarregando = $('#carregando');
  function textoCarregando(t) { $('#carregando-texto').textContent = t; }
  function esconderCarregando() {
    if (telaCarregando.hidden || telaCarregando.classList.contains('saindo')) return;
    telaCarregando.classList.add('saindo');
    setTimeout(() => { telaCarregando.hidden = true; }, 380);
  }
  const limiteCarregando = setTimeout(esconderCarregando, 25000);

  function preencherPainel(previsao) {
    const hoje = horasDeHoje(previsao);
    const dia = previsao.dias[0];
    $('#r-temp').textContent = `${Math.round(previsao.atual.temp)}°`;
    $('#r-temp-nota').textContent = `máx ${Math.round(dia.max)}° · mín ${Math.round(dia.min)}°`;
    const prox = proximasHoras(previsao, 6);
    const cls = classificarPeriodo(prox);
    $('#r-int').textContent = cls.rotulo;
    $('#bloco-int').dataset.nivel = cls.nivel;
    $('#bloco-int .rotulo').textContent = cls.porChance ? 'Chuva' : 'Intensidade';
    $('#r-int-nota').textContent = cls.porChance
      ? (cls.hora ? `${cls.hora.chance}% de chance às ${formatarHora(cls.hora.data)}` : 'próximas 6 h')
      : (cls.hora?.mm > 0 ? `até ${formatarMm(cls.hora.mm)}/h` : 'escala INMET');
    $('#r-vol').textContent = formatarMm(hoje.reduce((s, h) => s + h.mm, 0)).replace(',0 ', ' ');
    $('#r-vol-nota').textContent = dia.chance != null ? `chance máx. ${dia.chance}%` : '';
    $('#m-temp').textContent = `${Math.round(previsao.atual.temp)}°`;
    $('#m-int').textContent = cls.rotulo; // só a intensidade; os milímetros ficam no painel aberto
    $('#m-int').dataset.nivel = cls.nivel;
    const qc = quandoChove(previsao);
    $('#m-vol').textContent = qc.curto || qc.texto; // versão curta para caber na barra recolhida
    const a = previsao.atual;
    const linhaVento = $('#r-vento');
    linhaVento.hidden = a.vento == null;
    if (a.vento != null) {
      linhaVento.innerHTML = `<span class="ic-vento" aria-hidden="true">≋</span><span><strong>Vento ${classificarVento(a.vento).rotulo.toLowerCase()}</strong> · ${Math.round(a.vento)} km/h ${direcaoDoVento(a.direcao)}${a.rajada != null ? ` · rajadas até ${Math.round(a.rajada)} km/h` : ''}</span>`;
    }
    alca.dataset.resumo = `: ${Math.round(previsao.atual.temp)} graus, chuva ${cls.rotulo.toLowerCase()}, ${quandoChove(previsao).texto.toLowerCase()}`;
    rotularAlca();
    $('#horas').innerHTML = proximasHoras(previsao, 12).map((h, k) => {
      const c = classificarChuva(h.mm, h.chance);
      const hora = k === 0 ? 'Agora' : formatarHora(h.data);
      const chance = h.chance != null ? `${h.chance}%` : '';
      return `<li><button type="button" class="hora" data-k="${k}" data-nivel="${c.nivel}" aria-pressed="${k === quadro}" aria-label="${hora}: ${formatarMm(h.mm)}, chuva ${c.rotulo.toLowerCase()}${chance ? `, chance de ${chance}` : ''}. Ver no mapa"><span class="h">${hora}</span><strong>${formatarMm(h.mm).replace(',0 ', ' ')}</strong><span class="n">${c.curto}</span>${chance ? `<span class="pct"><svg width="9" height="11" viewBox="0 0 9 11" aria-hidden="true"><path d="M4.5 0.5S1 4.6 1 7a3.5 3.5 0 0 0 7 0C8 4.6 4.5.5 4.5.5z" fill="currentColor"/></svg>${chance}</span>` : ''}</button></li>`;
    }).join('');
  }

  // no computador, a rodinha do mouse rola as próximas horas para o lado
  $('#horas').addEventListener('wheel', (e) => {
    const lista = e.currentTarget;
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || lista.scrollWidth <= lista.clientWidth) return;
    e.preventDefault();
    lista.scrollBy({ left: e.deltaY, behavior: 'auto' });
  }, { passive: false });
  $('#horas').addEventListener('click', (e) => {
    const b = e.target.closest('.hora');
    if (b) mostrarQuadro(Number(b.dataset.k));
  });

  // ---------- Simulação de cenários (demonstração) ----------
  let notificouSimulacao = false;
  function carregarSimulacao(pos) {
    ultimoCarregado = pos;
    const previsao = previsaoSimulada(cenario);
    const cursos = zonasSimuladas(cenario, pos);
    const zona = situacaoNaZona(pos, cursos);
    ultimasZonas = cursos;
    if (camadaZonasLigada) desenharZonas(cursos, pos);
    estado.previsao = previsao;
    estado.zona = zona;
    horaPrevisao = previsao.recebidoEm;
    semInternet = false;
    preencherPainel(previsao);
    const risco = calcularRisco(previsao, zona);
    textoCarregando('Montando a simulação…');
    setTimeout(() => {
      if (destruido) return;
      mostrarRisco(risco);
      if (risco.nivel !== 'baixo') abrirRisco(true);
      atualizarSinal();
      if (!notificouSimulacao) { notificouSimulacao = true; notificarSimulacao(risco); }
    }, 900);
  }

  // ---------- Dados ----------
  let ultimoCarregado = null;
  let carregando = false;

  async function carregarDados(pos) {
    if (carregando) return;
    if (cenario) { carregarSimulacao(pos); return; }
    textoCarregando('Buscando a previsão e as zonas de alagamento…');
    if (simularSemSinal) {
      const salva = ultimaPrevisaoSalva();
      if (salva) {
        preencherPainel(salva);
        horaPrevisao = salva.recebidoEm;
        const r = calcularRisco(salva, estado.zona || { situacao: 'desconhecida' });
        mostrarRisco({ ...r, mensagem: `Às ${formatarHorario(new Date(salva.recebidoEm))}: ${r.mensagem.charAt(0).toLowerCase()}${r.mensagem.slice(1)}` });
      } else {
        mostrarAviso('Sem previsão salva', 'Abra o SOSChuva uma vez com internet para guardar a última previsão.');
      }
      atualizarSinal();
      return;
    }
    carregando = true;
    ultimoCarregado = pos;
    // Previsão e zonas em paralelo; a previsão aparece assim que chega (não espera as zonas)
    let zona = { situacao: 'desconhecida' };
    let previsaoAtual = null;
    let zonasProntas = false;
    carregarZonas(pos.lat, pos.lon).then((cursos) => {
      if (destruido) return;
      zonasProntas = true;
      zona = situacaoNaZona(pos, cursos);
      ultimasZonas = cursos;
      if (camadaZonasLigada) desenharZonas(cursos, pos);
      if (previsaoAtual) { // recalcula o risco já com a zona
        estado.zona = zona;
        const risco = calcularRisco(previsaoAtual, zona);
        mostrarRisco(risco);
        if (!estado.local) { avaliarAlertas(risco); }
      }
    }).catch(() => {
      zonasProntas = true; // sem zonas: o risco segue só pela chuva
      if (previsaoAtual && !destruido && !estado.local) avaliarAlertas(calcularRisco(previsaoAtual, zona));
    });

    try {
      const previsao = await buscarPrevisao(pos.lat, pos.lon);
      if (destruido) return;
      previsaoAtual = previsao;
      estado.previsao = previsao;
      estado.zona = zona;
      preencherPainel(previsao);
      const risco = calcularRisco(previsao, zona);
      mostrarRisco(risco);
      horaPrevisao = previsao.recebidoEm;
      semInternet = simularSemSinal;
      if (zonasProntas && !estado.local) { avaliarAlertas(risco); }
    } catch (erro) {
      if (destruido) return;
      const salva = ultimaPrevisaoSalva();
      if (salva) {
        previsaoAtual = salva;
        preencherPainel(salva);
        const r = calcularRisco(salva, zona);
        horaPrevisao = salva.recebidoEm;
        mostrarRisco({ ...r, mensagem: `Às ${formatarHorario(new Date(salva.recebidoEm))}: ${r.mensagem.charAt(0).toLowerCase()}${r.mensagem.slice(1)}` });
      } else {
        const detalhe = erro?.semRede ? 'Verifique sua internet e tente de novo.'
          : 'O serviço de previsão não respondeu agora. Tente de novo em instantes.';
        mostrarAviso('Não foi possível carregar a previsão', `${detalhe} <span class="nota">(${String(erro?.message || 'erro').replace(/[<>&]/g, '')})</span>`,
          '<button type="button" class="link-acao" id="tentar-de-novo">Tentar de novo</button>');
        $('#tentar-de-novo')?.addEventListener('click', () => { ultimoCarregado = null; carregarDados(pos); });
      }
      // Só diz "sem internet" quando o aparelho realmente está sem rede
      semInternet = simularSemSinal || erro?.semRede === true;
    }
    carregando = false;
    atualizarSinal();
  }

  let destruido = false;
  let seguir = true;
  let camadaZonasLigada = true;
  let camadaChuvaLigada = true;
  let ultimasZonas = null;

  function aoMudarPosicao(pos) {
    if (simularSemSinal) return;
    clearTimeout(reservaSimulacao);
    estado.posicao = pos;
    semGps = false;
    // última posição aproximada (~100 m), só neste aparelho, para o modo sem sinal
    gravar('ultima-posicao', { lat: Math.round(pos.lat * 1000) / 1000, lon: Math.round(pos.lon * 1000) / 1000, hora: pos.hora || Date.now() });
    atualizarMarcador(pos, true);
    if (estado.local) { atualizarSinal(); return; }
    if (seguir) mapa.setView(pos.lat, pos.lon, Math.max(mapa.getZoom(), 16), { animar: !semMovimento() });
    if (!ultimoCarregado || distanciaM(ultimoCarregado, pos) > RECARREGAR_APOS_M) { carregarDados(pos); carregarChuva(pos); }
    else atualizarSinal();
  }

  function usarUltimaPosicao() {
    if (!estado.posicao) {
      const salva = ler('ultima-posicao', null);
      if (salva) estado.posicao = { ...salva, precisao: 120 };
    }
    if (estado.posicao) {
      atualizarMarcador(estado.posicao, false);
      if (!estado.local) {
        mapa.setView(estado.posicao.lat, estado.posicao.lon, 16, { animar: false });
        if (!ultimoCarregado) { carregarDados(estado.posicao); if (!simularSemSinal) carregarChuva(estado.posicao); }
      }
      return true;
    }
    return false;
  }

  function aoErrarGps(erro) {
    if (cenario && !estado.posicao) { clearTimeout(reservaSimulacao); aoMudarPosicao({ lat: -23.5715, lon: -46.7085, precisao: 20, hora: Date.now() }); return; }
    semGps = true;
    const temPosicao = usarUltimaPosicao();
    atualizarSinal();
    if (!temPosicao && !estado.local) {
      mostrarAviso('Não conseguimos sua localização', erro.mensagem,
        '<a class="link-acao" href="#/busca">Buscar um bairro</a>');
    }
  }

  function iniciarLocal() {
    const local = estado.local;
    $('#nome-local').textContent = local ? local.nome : 'Sua localização';
    $('#vendo-local').hidden = !local;
    if (local) {
      $('#vendo-texto').textContent = `Vendo: ${local.nome}`;
      mostrarLocal(local);
      const zoomPorTipo = { state: 7, city: 12, county: 12, district: 14, locality: 14 };
      mapa.setView(local.lat, local.lon, zoomPorTipo[local.tipo] || 16, { animar: !semMovimento() });
      ultimoCarregado = null;
      carregarDados(local);
      carregarChuva(local);
    } else {
      mostrarLocal(null);
    }
  }
  $('#voltar-gps').addEventListener('click', () => {
    estado.local = null;
    estado.previsao = null;
    iniciarLocal();
    ultimoCarregado = null;
    if (estado.posicao) aoMudarPosicao(estado.posicao);
    else usarUltimaPosicao();
  });

  let pararGps = () => {};
  // Simulação sem GPS (ex.: gravando no computador): usa o Butantã depois de 5 s
  let reservaSimulacao = null;
  if (cenario) {
    $('#faixa-simulacao').hidden = false;
    $('#simulacao-texto').textContent = `${CENARIOS[cenario].rotulo} (${CENARIOS[cenario].descricao})`;
    reservaSimulacao = setTimeout(() => {
      if (!estado.posicao && !estado.local) aoMudarPosicao({ lat: -23.5715, lon: -46.7085, precisao: 20, hora: Date.now() });
    }, 5000);
  }
  iniciarLocal();
  if (simularSemSinal) {
    semGps = true; semInternet = true;
    if (!usarUltimaPosicao()) mostrarAviso('Sem sinal de GPS e de internet', 'Ainda não há uma última posição salva neste aparelho.');
    atualizarSinal();
  } else if (usarGps) {
    if (estado.posicao && !estado.local) aoMudarPosicao(estado.posicao);
    pararGps = acompanharPosicao(aoMudarPosicao, aoErrarGps);
  } else if (!estado.local) {
    semGps = true;
    avisoLocalDesligada();
    atualizarSinal();
  }

  // ---------- Pop-up: sem acesso à localização ----------
  function avisoLocalDesligada() {
    mostrarAviso('Localização desligada', 'Sem ela, não dá para saber se você está numa zona de alagamento.',
      '<a class="link-acao" href="#/busca">Buscar um bairro</a>');
  }
  const modalLocal = $('#modal-local');
  function abrirModalLocal(abrir) {
    mostrarComAnimacao(modalLocal, abrir);
    if (abrir) { esconderCarregando(); setTimeout(() => $('#modal-permitir').focus({ preventScroll: true }), 50); }
  }
  // Ao abrir o app com a localização desligada, pergunta uma vez por visita
  let jaPerguntou = false;
  try { jaPerguntou = sessionStorage.getItem('soschuva.perguntou-local') === '1'; } catch { /* ignora */ }
  if (simularSemLocal || (!usarGps && !estado.local && !simularSemSinal && !cenario && !jaPerguntou)) {
    try { sessionStorage.setItem('soschuva.perguntou-local', '1'); } catch { /* ignora */ }
    abrirModalLocal(true);
  }
  $('#modal-permitir').addEventListener('click', () => {
    abrirModalLocal(false);
    if (simularSemLocal) { location.hash = '#/inicio'; return; }
    usarGps = true;
    gravar('usar-gps', true);
    semGps = false;
    status('Procurando o GPS…', '#94A3B8');
    telaCarregando.hidden = false; telaCarregando.classList.remove('saindo');
    textoCarregando('Procurando sua localização…');
    pararGps = acompanharPosicao(aoMudarPosicao, aoErrarGps);
  });
  $('#modal-agora-nao').addEventListener('click', () => {
    abrirModalLocal(false);
    if (simularSemLocal) { location.hash = '#/inicio'; return; }
    location.hash = '#/busca';
  });
  modalLocal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $('#modal-agora-nao').click();
    if (e.key === 'Tab') { // mantém o foco dentro do pop-up
      const foco = [$('#modal-permitir'), $('#modal-agora-nao')];
      const i = foco.indexOf(document.activeElement);
      e.preventDefault(); foco[(i + (e.shiftKey ? -1 : 1) + foco.length) % foco.length].focus();
    }
  });

  // ---------- Botão de demonstração (escondido; ligado em Acessibilidade e dados) ----------
  const botaoDemo = $('#botao-demo'), painelDemo = $('#painel-demo');
  if (botaoDemo) {
    botaoDemo.addEventListener('click', () => {
      const abrir = painelDemo.hidden || painelDemo.classList.contains('fechando');
      mostrarComAnimacao(painelDemo, abrir);
      botaoDemo.setAttribute('aria-expanded', String(abrir));
    });
    $('#demo-notificacao').addEventListener('click', () => {
      mostrarComAnimacao(painelDemo, false);
      botaoDemo.setAttribute('aria-expanded', 'false');
      setTimeout(() => testarNotificacao('alto'), 350);
    });
  }

  // ---------- Confere o risco de novo a cada 30 min enquanto o app está aberto ----------
  const repeticao = setInterval(() => {
    if (simularSemSinal || cenario) return;
    const ponto = estado.local || estado.posicao;
    if (!ponto) return;
    ultimoCarregado = null;
    carregarDados(ponto);
    carregarChuva(ponto);
  }, INTERVALO_MIN * 60 * 1000);

  function aoVoltarInternet() {
    if (simularSemSinal) return;
    semInternet = false;
    ultimoCarregado = null;
    const ponto = estado.local || estado.posicao;
    if (ponto) { carregarDados(ponto); carregarChuva(ponto); } else atualizarSinal();
  }
  function aoPerderInternet() { semInternet = true; atualizarSinal(); }
  window.addEventListener('online', aoVoltarInternet);
  window.addEventListener('offline', aoPerderInternet);
  $('#faixa-tentar').addEventListener('click', () => {
    if (simularSemSinal) { location.hash = '#/inicio'; return; }
    aoVoltarInternet();
    if (usarGps) { pararGps(); pararGps = acompanharPosicao(aoMudarPosicao, aoErrarGps); }
  });

  mapa.aoArrastar(() => { seguir = false; });
  $('#centralizar').addEventListener('click', () => {
    seguir = true;
    const alvo = estado.local || estado.posicao;
    if (alvo) mapa.setView(alvo.lat, alvo.lon, 16, { animar: !semMovimento() });
  });

  // ---------- Camadas ----------
  const botaoCamadas = $('#botao-camadas');
  const painel = $('#painel-camadas');
  // no computador o painel abre logo abaixo do botão, dentro da coluna lateral
  function posicionarPainelCamadas() {
    if (window.innerWidth < 1024) { painel.style.top = painel.style.left = painel.style.right = ''; return; }
    const b = botaoCamadas.getBoundingClientRect(), t = tela.getBoundingClientRect();
    painel.style.top = `${b.bottom - t.top + 8}px`;
    painel.style.left = `${Math.max(12, b.right - t.left - 250)}px`;
    painel.style.right = 'auto';
  }
  function alternarCamadas(abrir) {
    if (abrir) posicionarPainelCamadas();
    mostrarComAnimacao(painel, abrir);
    botaoCamadas.setAttribute('aria-expanded', String(abrir));
    botaoCamadas.classList.toggle('botao-redondo--ativo', abrir);
  }
  botaoCamadas.addEventListener('click', () => alternarCamadas(painel.hidden || painel.classList.contains('fechando')));
  $('#camada-chuva').addEventListener('change', (e) => {
    camadaChuvaLigada = e.target.checked;
    desenharChuva(ultimaArea);
  });
  $('#camada-vento').addEventListener('change', (e) => {
    ventoLigado = e.target.checked;
    gravar('camada-vento', ventoLigado);
    camadaVento.ligar(ventoLigado);
    mostrarQuadro(quadro);
  });
  $('#camada-zonas').addEventListener('change', (e) => {
    camadaZonasLigada = e.target.checked;
    if (camadaZonasLigada && ultimasZonas) desenharZonas(ultimasZonas, estado.posicao);
    else mapa.zonas([], null);
  });

  // ---------- Menu ----------
  const menu = $('#menu-lateral'), fundo = $('#menu-fundo'), abrirMenu = $('#abrir-menu');
  function alternarMenu(abrir) {
    mostrarComAnimacao(menu, abrir); mostrarComAnimacao(fundo, abrir);
    abrirMenu.setAttribute('aria-expanded', String(abrir));
    if (abrir) menu.querySelector('a').focus(); else abrirMenu.focus();
  }
  abrirMenu.addEventListener('click', () => alternarMenu(true));
  $('#abrir-ajuda').addEventListener('click', () => {
    mostrarComAnimacao(menu, false); mostrarComAnimacao(fundo, false);
    abrirMenu.setAttribute('aria-expanded', 'false');
    setTimeout(() => iniciarTutorial(tela, {
      computador: () => largo.matches,
      // devolve true quando precisou abrir (o tutorial espera a animação para medir)
      abrirPainel: () => { if (largo.matches) { if (!lateralRecolhida) return false; alternarLateral(true); return true; } if (painelAberto) return false; abrirPainel(true); return true; },
      semMovimento,
    }), semMovimento() ? 0 : 250);
  });
  $('#fechar-menu').addEventListener('click', () => alternarMenu(false));
  fundo.addEventListener('click', () => alternarMenu(false));
  const aoTeclar = (e) => {
    if (e.key !== 'Escape') return;
    if (!menu.hidden) alternarMenu(false);
    else if (!painel.hidden && !painel.classList.contains('fechando')) { alternarCamadas(false); botaoCamadas.focus(); }
  };
  document.addEventListener('keydown', aoTeclar);


  // O mapa precisa recalcular o tamanho depois que a tela entra no DOM
  requestAnimationFrame(() => mapa.redimensionar());

  return () => {
    destruido = true;
    clearTimeout(limiteCarregando);
    camadaVento.remover();
    clearInterval(repeticao);
    clearTimeout(reservaSimulacao);
    observador.disconnect(); observaTopo.disconnect();
    pararGps();
    window.removeEventListener('online', aoVoltarInternet);
    window.removeEventListener('offline', aoPerderInternet);
    document.removeEventListener('keydown', aoTeclar);
    mapa.remover();
  };
}
