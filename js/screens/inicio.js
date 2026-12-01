// Tela 2 — Início com mapa: GPS ao vivo, zonas de alagamento, risco e próximas horas.
import { icones } from '../icones.js';
import { acompanharPosicao } from '../localizacao.js';
import {
  buscarPrevisao, ultimaPrevisaoSalva, classificarChuva, proximasHoras, horasDeHoje,
  formatarMm, formatarHora, formatarHorario,
} from '../previsao.js';
import { carregarZonas, situacaoNaZona, RAIO_ZONA_M } from '../zonas.js';
import { calcularRisco } from '../risco.js';
import { buscarAreaDeChuva, LIMITE_FORTE } from '../chuva-area.js';
import { ler, gravar } from '../store.js';
import { avaliarAlertas } from '../alertas.js';
import { adicionarMapaBase } from '../mapa-base.js';

const SAO_PAULO = { lat: -23.5505, lon: -46.6333 };
const RECARREGAR_APOS_M = 300;

const iconeMenu = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const iconeCamadas = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="m3 13 9 5 9-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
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
      <section id="cartao-risco" class="aviso aviso--info cartao-risco" aria-live="polite" aria-label="Seu nível de risco agora">
        ${icones.info()}<span><strong>Calculando seu risco…</strong>Buscando a previsão e as zonas de alagamento perto de você.</span>
      </section>
    </div>

    <div id="painel-camadas" class="painel-camadas" role="group" aria-label="Camadas do mapa" hidden>
      <span class="painel-titulo">Áreas em alerta</span>
      <label class="interruptor"><span><span class="amostra amostra--zona"></span>Zonas de alagamento</span>
        <input type="checkbox" role="switch" id="camada-zonas" checked></label>
      <label class="interruptor interruptor--azul"><span><span class="amostra amostra--chuva"></span>Chuva forte</span>
        <input type="checkbox" role="switch" id="camada-chuva" checked></label>
      <p class="painel-fonte">Zonas: cursos d'água do OpenStreetMap · Chuva: Open-Meteo</p>
    </div>

    <div class="botoes-flutuantes">
      <button type="button" class="botao-redondo botao-redondo--48" id="centralizar" aria-label="Centralizar no GPS">${icones.navegar('#2563EB', 22)}</button>
      <a class="botao-redondo botao-redondo--48 botao-sos" href="#/o-que-fazer" aria-label="SOS: o que fazer e contatos de emergência">SOS</a>
    </div>

    <section class="painel-inferior" aria-label="Agora e próximas horas">
      <span class="alca" aria-hidden="true"></span>
      <div class="resumo">
        <div class="bloco"><span class="rotulo">Temperatura</span><strong id="r-temp" class="valor">–</strong><span id="r-temp-nota" class="nota">&nbsp;</span></div>
        <div class="bloco" id="bloco-int"><span class="rotulo">Intensidade</span><strong id="r-int" class="valor valor--menor">–</strong><span id="r-int-nota" class="nota">escala INMET</span></div>
        <div class="bloco"><span class="rotulo">Volume hoje</span><strong id="r-vol" class="valor">–</strong><span id="r-vol-nota" class="nota">&nbsp;</span></div>
      </div>
      <h2 class="titulo-secao">Próximas horas</h2>
      <ol class="horas" id="horas" aria-label="Chuva nas próximas 6 horas"></ol>
      <a class="botao botao--suave" href="#/previsao">Ver previsão completa ${seta('#1D4ED8')}</a>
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
      </div>
    </nav>
  </div>`;

  const $ = (s) => app.querySelector(s);
  const cartao = $('#cartao-risco');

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

  let ultimaArea = null;
  function desenharChuva(area) {
    grupoChuva.clearLayers();
    if (!area || !camadaChuvaLigada) return;
    const fortes = area.filter((p) => p.pico >= LIMITE_FORTE);
    for (const p of area) {
      if (p.pico >= LIMITE_FORTE) {
        grupoChuva.addLayer(L.circle([p.lat, p.lon], { radius: 900, stroke: false, fillColor: '#5EA2EE', fillOpacity: 0.2, interactive: false }));
        grupoChuva.addLayer(L.circle([p.lat, p.lon], { radius: 500, stroke: false, fillColor: '#5EA2EE', fillOpacity: 0.14, interactive: false }));
      } else if (p.pico >= 2.5) {
        grupoChuva.addLayer(L.circle([p.lat, p.lon], { radius: 800, stroke: false, fillColor: '#9CC6F5', fillOpacity: 0.12, interactive: false }));
      }
    }
    if (fortes.length) {
      const c = fortes.reduce((a, p) => ({ lat: a.lat + p.lat / fortes.length, lon: a.lon + p.lon / fortes.length }), { lat: 0, lon: 0 });
      grupoChuva.addLayer(L.marker([c.lat, c.lon], {
        interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'etiqueta-mapa etiqueta-mapa--chuva', html: `${icones.nuvem('#1E40AF', 14)}Chuva forte`, iconSize: null }),
      }));
    }
  }
  async function carregarChuva(pos) {
    try {
      ultimaArea = await buscarAreaDeChuva(pos.lat, pos.lon);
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

  function mostrarRisco(risco) {
    const c = coresRisco[risco.nivel] || coresRisco.neutro;
    cartao.className = `aviso ${c.classe} cartao-risco`;
    cartao.innerHTML = `${icones.alerta(c.cor)}<span><strong>${risco.titulo}</strong>${risco.mensagem}
      ${risco.nivel !== 'baixo' ? `<a class="link-acao" style="color:${c.cor}" href="#/o-que-fazer">O que fazer agora ${seta(c.cor)}</a>` : ''}</span>`;
  }

  function mostrarAviso(titulo, texto, acaoHtml = '') {
    cartao.className = 'aviso aviso--medio cartao-risco';
    cartao.innerHTML = `${icones.alerta('#92400E')}<span><strong>${titulo}</strong>${texto}${acaoHtml}</span>`;
  }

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
    $('#horas').innerHTML = prox.map((h) => {
      const c = classificarChuva(h.mm);
      return `<li class="hora" data-nivel="${c.nivel}"><span class="h">${formatarHora(h.data)}</span><strong>${formatarMm(h.mm).replace(',0 ', ' ')}</strong><span class="n">${c.rotulo}</span></li>`;
    }).join('');
  }

  // ---------- Dados ----------
  let ultimoCarregado = null;
  let carregando = false;

  async function carregarDados(pos) {
    if (carregando) return;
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
  const tela = app.querySelector('.tela--mapa');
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
    const abrir = painel.hidden;
    painel.hidden = !abrir;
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
    menu.hidden = !abrir; fundo.hidden = !abrir;
    abrirMenu.setAttribute('aria-expanded', String(abrir));
    if (abrir) menu.querySelector('a').focus(); else abrirMenu.focus();
  }
  abrirMenu.addEventListener('click', () => alternarMenu(true));
  $('#fechar-menu').addEventListener('click', () => alternarMenu(false));
  fundo.addEventListener('click', () => alternarMenu(false));
  const aoTeclar = (e) => { if (e.key === 'Escape' && !menu.hidden) alternarMenu(false); };
  document.addEventListener('keydown', aoTeclar);

  // Botões flutuantes e créditos do mapa ficam sempre logo acima do painel inferior
  const observador = new ResizeObserver(([e]) => {
    tela.style.setProperty('--altura-painel', `${Math.ceil(e.target.getBoundingClientRect().height)}px`);
  });
  observador.observe($('.painel-inferior'));

  // Leaflet precisa recalcular o tamanho depois que a tela entra no DOM
  requestAnimationFrame(() => mapa.invalidateSize());

  return () => {
    destruido = true;
    observador.disconnect();
    pararGps();
    window.removeEventListener('online', aoVoltarInternet);
    window.removeEventListener('offline', aoPerderInternet);
    document.removeEventListener('keydown', aoTeclar);
    mapa.remove();
  };
}
