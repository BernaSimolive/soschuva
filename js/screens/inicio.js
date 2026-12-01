// Tela 2 — Início com mapa: GPS ao vivo, zonas de alagamento, risco e próximas horas.
import { icones } from '../icones.js';
import { acompanharPosicao } from '../localizacao.js';
import {
  buscarPrevisao, ultimaPrevisaoSalva, classificarChuva, proximasHoras, horasDeHoje,
  formatarMm, formatarHora, formatarHorario,
} from '../previsao.js';
import { carregarZonas, situacaoNaZona, RAIO_ZONA_M } from '../zonas.js';
import { calcularRisco } from '../risco.js';
import { buscarAreaDeChuva, LIMITE_FORTE, picoDoQuadro } from '../chuva-area.js';
import { criarCamadaChuva, GRADIENTE_LEGENDA } from '../camada-chuva.js';
import { ler, gravar } from '../store.js';
import { avaliarAlertas } from '../alertas.js';
import { adicionarMapaBase } from '../mapa-base.js';
import { CENARIOS, eCenario, previsaoSimulada, zonasSimuladas, areaSimulada } from '../simulacao.js';
import { notificarSimulacao } from '../alertas.js';

const SAO_PAULO = { lat: -23.5505, lon: -46.6333 };
const RECARREGAR_APOS_M = 300;

const iconeMenu = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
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
  const usarGps = ler('usar-gps', true);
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
        <a class="pilula-busca" href="#/busca" aria-label="Buscar outro local">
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
      <button type="button" class="botao-windy" id="abrir-windy">${icones.nuvem('#1D4ED8', 18)}<span>Ver radar e chuva no <strong>Windy</strong></span></button>
      <p class="painel-fonte">Zonas: cursos d'água do OpenStreetMap · Chuva: Open-Meteo, visual inspirado no Windy</p>
    </div>

    <div id="linha-tempo" class="linha-tempo" role="group" aria-label="Chuva ao redor nas próximas horas" hidden>
      <button type="button" class="lt-tocar" id="lt-tocar" aria-label="Animar a chuva das próximas horas" aria-pressed="false">
        <svg class="ic-tocar" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>
        <svg class="ic-pausar" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>
      </button>
      <div class="lt-meio">
        <div class="lt-topo"><strong id="lt-hora">Agora</strong><span id="lt-valor"></span></div>
        <input type="range" id="lt-slider" min="0" max="11" step="1" value="0" aria-label="Hora da previsão de chuva no mapa">
        <div class="lt-legenda" aria-hidden="true"><span>fraca</span><span class="lt-barra" style="background:${GRADIENTE_LEGENDA}"></span><span>muito forte</span></div>
      </div>
    </div>

    <div class="botoes-flutuantes">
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
      <h2 class="titulo-secao">Próximas horas</h2>
      <ol class="horas" id="horas" aria-label="Chuva nas próximas 6 horas"></ol>
      <a class="botao botao--suave" href="#/previsao">Ver previsão completa ${seta('#1D4ED8')}</a>
      </div>
    </section>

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
      <div class="menu-demo">
        <span>Demonstração do protótipo</span>
        <a href="#/inicio?simular=sem-sinal">Simular sem sinal (GPS/internet)</a>
        ${Object.entries(CENARIOS).map(([k, c]) => `<a href="#/inicio?simular=${k}">Simular ${c.rotulo.toLowerCase()} <small>(${c.descricao})</small></a>`).join('')}
      </div>
    </nav>

    <div id="windy" class="folha-windy" role="dialog" aria-modal="true" aria-labelledby="windy-titulo" hidden>
      <div class="folha-windy-topo">
        <div><h2 id="windy-titulo">Chuva no Windy</h2><p class="subtitulo">Visualização do Windy.com · o seu risco continua calculado pelo SOSChuva</p></div>
        <button type="button" class="botao-redondo botao-redondo--suave" id="fechar-windy" aria-label="Fechar Windy">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
        </button>
      </div>
      <div class="segmentos" role="group" aria-label="Camada do Windy">
        <button type="button" class="segmento" data-windy="rain" aria-pressed="true">Chuva prevista</button>
        <button type="button" class="segmento" data-windy="radar" aria-pressed="false">Radar</button>
        <button type="button" class="segmento" data-windy="rainAccu" aria-pressed="false">Acumulado</button>
      </div>
      <div class="windy-quadro" id="windy-quadro"></div>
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

  // ---------- Mapa ----------
  const L = window.L;
  const inicio = estado.posicao || SAO_PAULO;
  const mapa = L.map($('#mapa'), { zoomControl: false, attributionControl: true }).setView([inicio.lat, inicio.lon], estado.posicao ? 16 : 12);
  mapa.attributionControl.setPrefix(false);
  adicionarMapaBase(L, mapa);

  const grupoChuva = L.layerGroup().addTo(mapa);
  const grupoZonas = L.layerGroup().addTo(mapa);
  const linhasLargas = [];
  let marcador = null, circuloPrecisao = null;

  function metrosPorPixel() {
    const lat = mapa.getCenter().lat;
    return (40075016.686 * Math.cos((lat * Math.PI) / 180)) / 2 ** (mapa.getZoom() + 8);
  }
  function ajustarLarguraZonas() {
    const largura = Math.max(6, (2 * RAIO_ZONA_M) / metrosPorPixel());
    linhasLargas.forEach((l) => l.setStyle({ weight: largura }));
  }
  mapa.on('zoomend', ajustarLarguraZonas);

  function desenharZonas(cursos, ponto) {
    grupoZonas.clearLayers();
    linhasLargas.length = 0;
    for (const c of cursos) {
      const pts = c.pontos.map((p) => [p.lat, p.lon]);
      const larga = L.polyline(pts, { color: '#F87171', opacity: 0.22, lineCap: 'round', lineJoin: 'round', interactive: false });
      linhasLargas.push(larga);
      grupoZonas.addLayer(larga);
      grupoZonas.addLayer(L.polyline(pts, { color: '#EF4444', opacity: 0.75, weight: 1.6, dashArray: '6 4', interactive: false }));
    }
    ajustarLarguraZonas();
    // etiqueta na zona mais próxima
    if (ponto && cursos.length) {
      const z = situacaoNaZona(ponto, cursos);
      const curso = cursos.find((c) => c.nome === z.nome) || cursos[0];
      // etiqueta a ~150 m da pessoa, para não cobrir o ponto do GPS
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
      L.marker([meio.lat, meio.lon], {
        interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'etiqueta-mapa etiqueta-mapa--zona', html: `${icones.alerta('#B91C1C', 14)}Zona de alagamento`, iconSize: null }),
      }).addTo(grupoZonas);
    }
  }

  const semMovimento = () => document.documentElement.dataset.movimento === 'reduzido' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ---------- Chuva ao redor: mancha suave + linha do tempo (estilo Windy) ----------
  let ultimaArea = null;
  let quadro = 0;
  let animacao = null;
  const camadaChuva = criarCamadaChuva(L, mapa);
  const linhaTempo = $('#linha-tempo'), slider = $('#lt-slider'), botaoTocar = $('#lt-tocar');
  function rotuloHora(k, area) {
    return k === 0 ? 'Agora' : `${formatarHora(area.horas[k])} · daqui a ${k} h`;
  }
  function mostrarQuadro(k) {
    const area = ultimaArea;
    if (!area) return;
    quadro = k;
    slider.value = String(k);
    camadaChuva.desenhar(k);
    grupoChuva.clearLayers();
    const pico = picoDoQuadro(area, k);
    const cls = classificarChuva(pico.mm);
    $('#lt-hora').textContent = rotuloHora(k, area);
    $('#lt-valor').textContent = pico.mm >= 0.1 ? `${cls.rotulo} · até ${formatarMm(pico.mm).replace(',0 ', ' ')}/h` : 'Sem chuva por perto';
    slider.setAttribute('aria-valuetext', `${rotuloHora(k, area)}: ${$('#lt-valor').textContent}`);
    if (pico.mm >= LIMITE_FORTE && pico.ponto) {
      grupoChuva.addLayer(L.marker([pico.ponto.lat, pico.ponto.lon], {
        interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'etiqueta-mapa etiqueta-mapa--chuva', html: `${icones.nuvem('#1E40AF', 14)}${pico.mm >= 50 ? 'Chuva muito forte' : 'Chuva forte'}`, iconSize: null }),
      }));
    }
  }
  function pararAnimacao() {
    clearInterval(animacao); animacao = null;
    botaoTocar.setAttribute('aria-pressed', 'false');
    botaoTocar.setAttribute('aria-label', 'Animar a chuva das próximas horas');
  }
  function tocar() {
    if (animacao) { pararAnimacao(); return; }
    // afasta o mapa para ver a chuva se movendo pela região (como no Windy)
    if (mapa.getZoom() > 13) { seguir = false; mapa.flyTo(mapa.getCenter(), 13, { duration: semMovimento() ? 0 : 0.8 }); }
    botaoTocar.setAttribute('aria-pressed', 'true');
    botaoTocar.setAttribute('aria-label', 'Pausar a animação da chuva');
    animacao = setInterval(() => mostrarQuadro((quadro + 1) % (Number(slider.max) + 1)), 800);
  }
  botaoTocar.addEventListener('click', tocar);
  slider.addEventListener('input', () => { pararAnimacao(); mostrarQuadro(Number(slider.value)); });
  function desenharChuva(area) {
    if (!area || !camadaChuvaLigada) {
      camadaChuva.remover(); grupoChuva.clearLayers(); pararAnimacao();
      linhaTempo.hidden = true;
      return;
    }
    camadaChuva.definir(area);
    slider.max = String(area.horas.length - 1);
    linhaTempo.hidden = false;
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

  function iconePosicao(direcao, ativo) {
    const cone = ativo && typeof direcao === 'number' && !Number.isNaN(direcao)
      ? `<span class="cone" style="transform:rotate(${direcao}deg)"></span>` : '';
    return L.divIcon({ className: 'ponto-gps' + (ativo ? '' : ' ponto-gps--parado'), html: `${cone}<span class="ponto"></span>`, iconSize: [28, 28], iconAnchor: [14, 14] });
  }

  function atualizarMarcador(pos, ativo = true) {
    const ll = [pos.lat, pos.lon];
    if (!marcador) {
      circuloPrecisao = L.circle(ll, { radius: pos.precisao || 30, color: '#60A5FA', weight: 1, fillColor: '#3B82F6', fillOpacity: 0.12, interactive: false }).addTo(mapa);
      marcador = L.marker(ll, { icon: iconePosicao(pos.direcao, ativo), keyboard: false, title: 'Você está aqui' }).addTo(mapa);
    } else {
      marcador.setLatLng(ll).setIcon(iconePosicao(pos.direcao, ativo));
      circuloPrecisao.setLatLng(ll).setRadius(pos.precisao || 30);
    }
  }

  let marcadorLocal = null, etiquetaUltima = null;
  function mostrarLocal(local) {
    if (marcadorLocal) { marcadorLocal.remove(); marcadorLocal = null; }
    if (!local) return;
    marcadorLocal = L.marker([local.lat, local.lon], {
      keyboard: false, title: local.nome,
      icon: L.divIcon({ className: 'pino-local', html: '<svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 43S2 29 2 17a15 15 0 0 1 30 0c0 12-15 26-15 26z" fill="#2563EB" stroke="#fff" stroke-width="2.5"/><circle cx="17" cy="17" r="6" fill="#fff"/></svg>', iconSize: [34, 44], iconAnchor: [17, 43] }),
    }).addTo(mapa);
  }
  function etiquetarUltimaPosicao(pos) {
    if (etiquetaUltima) { etiquetaUltima.remove(); etiquetaUltima = null; }
    if (!pos) return;
    etiquetaUltima = L.marker([pos.lat, pos.lon], {
      interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'etiqueta-mapa etiqueta-mapa--ultima', html: `<span class="bolinha" style="background:#94A3B8"></span>Última posição · ${formatarHorario(new Date(pos.hora))}`, iconSize: null, iconAnchor: [0, 0] }),
    }).addTo(mapa);
  }

  // ---------- Windy (visualização; o risco continua sendo calculado pelo SOSChuva) ----------
  const folhaWindy = $('#windy'), quadroWindy = $('#windy-quadro');
  let camadaWindy = 'rain';
  function urlWindy() {
    const p = estado.local || estado.posicao || SAO_PAULO;
    const q = new URLSearchParams({
      lat: p.lat.toFixed(3), lon: p.lon.toFixed(3), detailLat: p.lat.toFixed(3), detailLon: p.lon.toFixed(3),
      zoom: '10', level: 'surface', overlay: camadaWindy, product: camadaWindy === 'radar' ? 'radar' : 'ecmwf',
      menu: '', message: 'true', marker: 'true', calendar: 'now', pressure: '', type: 'map', location: 'coordinates',
      detail: '', metricWind: 'km/h', metricTemp: '°C', radarRange: '-1',
    });
    return `https://embed.windy.com/embed2.html?${q}`;
  }
  function carregarWindy() {
    quadroWindy.innerHTML = `<iframe title="Mapa do Windy: ${camadaWindy === 'radar' ? 'radar' : 'chuva'} perto de você" src="${urlWindy()}" loading="lazy" allow="fullscreen"></iframe>`;
  }
  function abrirWindy(abrir) {
    mostrarComAnimacao(folhaWindy, abrir);
    if (abrir) { carregarWindy(); $('#fechar-windy').focus({ preventScroll: true }); }
    else { setTimeout(() => { quadroWindy.innerHTML = ''; }, 300); $('#abrir-windy').focus({ preventScroll: true }); }
  }
  $('#abrir-windy').addEventListener('click', () => abrirWindy(true));
  $('#fechar-windy').addEventListener('click', () => abrirWindy(false));
  folhaWindy.querySelectorAll('[data-windy]').forEach((b) => b.addEventListener('click', () => {
    camadaWindy = b.dataset.windy;
    folhaWindy.querySelectorAll('[data-windy]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    carregarWindy();
  }));
  const aoTeclarWindy = (e) => { if (e.key === 'Escape' && !folhaWindy.hidden) abrirWindy(false); };
  document.addEventListener('keydown', aoTeclarWindy);

  // ---------- Painel inferior arrastável (começa recolhido) ----------
  const folha = $('.painel-inferior'), conteudo = $('#painel-conteudo'), alca = $('#alca-botao');
  const largo = matchMedia('(min-width: 1024px)');
  let painelAberto = false;
  let deslocamento = 0;
  const alturaConteudo = () => conteudo.offsetHeight + 12; // + gap
  function aplicarDeslocamento(d, animar = true) {
    deslocamento = largo.matches ? 0 : Math.max(0, Math.min(d, alturaConteudo()));
    folha.classList.toggle('arrastando', !animar);
    folha.style.setProperty('--desloc', `${deslocamento}px`);
    // Botões flutuantes e créditos do mapa ficam sempre logo acima da parte visível do painel
    tela.style.setProperty('--altura-painel', `${Math.ceil(folha.offsetHeight - deslocamento)}px`);
  }
  function abrirPainel(abrir, animar = true) {
    painelAberto = largo.matches || abrir;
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
  alca.addEventListener('click', () => { if (arrastou) { arrastou = false; return; } abrirPainel(!painelAberto); });
  const observador = new ResizeObserver(() => aplicarDeslocamento(painelAberto ? 0 : alturaConteudo(), false));
  observador.observe(folha);
  observador.observe(conteudo);
  largo.addEventListener?.('change', () => abrirPainel(painelAberto, false));
  abrirPainel(false, false);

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
      status(usarGps ? `Sem sinal · última posição às ${horaPos || '–'}` : 'Localização desligada', '#94A3B8');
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
    const pico = Math.max(0, ...prox.map((h) => h.mm));
    const cls = classificarChuva(pico);
    $('#r-int').textContent = cls.rotulo;
    $('#bloco-int').dataset.nivel = cls.nivel;
    $('#r-int-nota').textContent = pico > 0 ? `até ${formatarMm(pico)}/h` : 'escala INMET';
    $('#r-vol').textContent = formatarMm(hoje.reduce((s, h) => s + h.mm, 0)).replace(',0 ', ' ');
    $('#r-vol-nota').textContent = dia.chance != null ? `chance máx. ${dia.chance}%` : '';
    $('#m-temp').textContent = `${Math.round(previsao.atual.temp)}°`;
    $('#m-int').textContent = pico > 0 ? `${cls.rotulo} · até ${formatarMm(pico).replace(',0 ', ' ')}/h` : cls.rotulo;
    $('#m-int').dataset.nivel = cls.nivel;
    $('#m-vol').textContent = `${formatarMm(hoje.reduce((s, h) => s + h.mm, 0)).replace(',0 ', ' ')} hoje`;
    alca.dataset.resumo = `: ${Math.round(previsao.atual.temp)} graus, chuva ${cls.rotulo.toLowerCase()}`;
    rotularAlca();
    $('#horas').innerHTML = prox.map((h) => {
      const c = classificarChuva(h.mm);
      return `<li class="hora" data-nivel="${c.nivel}"><span class="h">${formatarHora(h.data)}</span><strong>${formatarMm(h.mm).replace(',0 ', ' ')}</strong><span class="n">${c.rotulo}</span></li>`;
    }).join('');
  }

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
        if (!estado.local) avaliarAlertas(risco);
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
      if (zonasProntas && !estado.local) avaliarAlertas(risco);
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
    if (seguir) mapa.setView([pos.lat, pos.lon], Math.max(mapa.getZoom(), 16), { animate: !document.documentElement.dataset.movimento && !matchMedia('(prefers-reduced-motion: reduce)').matches });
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
        mapa.setView([estado.posicao.lat, estado.posicao.lon], 16);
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
      mapa.setView([local.lat, local.lon], 15);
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
    mostrarAviso('Localização desligada', 'Você desligou o uso da localização na tela de Acessibilidade e dados.',
      '<a class="link-acao" href="#/busca">Buscar um bairro</a>');
    atualizarSinal();
  }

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

  mapa.on('dragstart', () => { seguir = false; });
  $('#centralizar').addEventListener('click', () => {
    seguir = true;
    const alvo = estado.local || estado.posicao;
    if (alvo) mapa.setView([alvo.lat, alvo.lon], 16);
  });

  // ---------- Camadas ----------
  const botaoCamadas = $('#botao-camadas');
  const painel = $('#painel-camadas');
  botaoCamadas.addEventListener('click', () => {
    const abrir = painel.hidden || painel.classList.contains('fechando');
    mostrarComAnimacao(painel, abrir);
    botaoCamadas.setAttribute('aria-expanded', String(abrir));
    botaoCamadas.classList.toggle('botao-redondo--ativo', abrir);
  });
  $('#camada-chuva').addEventListener('change', (e) => {
    camadaChuvaLigada = e.target.checked;
    desenharChuva(ultimaArea);
  });
  $('#camada-zonas').addEventListener('change', (e) => {
    camadaZonasLigada = e.target.checked;
    if (camadaZonasLigada && ultimasZonas) desenharZonas(ultimasZonas, estado.posicao);
    else grupoZonas.clearLayers();
  });

  // ---------- Menu ----------
  const menu = $('#menu-lateral'), fundo = $('#menu-fundo'), abrirMenu = $('#abrir-menu');
  function alternarMenu(abrir) {
    mostrarComAnimacao(menu, abrir); mostrarComAnimacao(fundo, abrir);
    abrirMenu.setAttribute('aria-expanded', String(abrir));
    if (abrir) menu.querySelector('a').focus(); else abrirMenu.focus();
  }
  abrirMenu.addEventListener('click', () => alternarMenu(true));
  $('#fechar-menu').addEventListener('click', () => alternarMenu(false));
  fundo.addEventListener('click', () => alternarMenu(false));
  const aoTeclar = (e) => { if (e.key === 'Escape' && !menu.hidden) alternarMenu(false); };
  document.addEventListener('keydown', aoTeclar);


  // Leaflet precisa recalcular o tamanho depois que a tela entra no DOM
  requestAnimationFrame(() => mapa.invalidateSize());

  return () => {
    destruido = true;
    clearTimeout(limiteCarregando);
    clearInterval(animacao);
    clearTimeout(reservaSimulacao);
    observador.disconnect();
    pararGps();
    window.removeEventListener('online', aoVoltarInternet);
    window.removeEventListener('offline', aoPerderInternet);
    document.removeEventListener('keydown', aoTeclar);
    document.removeEventListener('keydown', aoTeclarWindy);
    mapa.remove();
  };
}
