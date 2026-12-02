// Tela 5 — Buscar local (bairro, cidade ou CEP). Nada da busca fica salvo.
import { icones } from '../icones.js?v=28';
import { buscarLugares, pareceCep } from '../busca-local.js?v=28';
import { buscarPrevisao, formatarHora } from '../previsao.js?v=28';
import { carregarZonas, situacaoNaZona } from '../zonas.js?v=28';
import { calcularRisco } from '../risco.js?v=28';

const pino = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" stroke="#334E68" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="9.5" r="2.5" stroke="#334E68" stroke-width="2"/></svg>';
const nuvem = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 15a4 4 0 1 1 .9-7.9A5.5 5.5 0 0 1 18.5 9 3.5 3.5 0 0 1 18 16H7" stroke="#1E40AF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 19l-1 2M14 19l-1 2" stroke="#1E40AF" stroke-width="2" stroke-linecap="round"/></svg>';
const NIVEIS = {
  alto: { rotulo: 'Risco alto', classe: 'risco-alto', cor: '#991B1B', icone: '#B91C1C' },
  medio: { rotulo: 'Risco médio', classe: 'risco-medio', cor: '#92400E', icone: '#B45309' },
  baixo: { rotulo: 'Risco baixo', classe: 'risco-baixo', cor: '#166534', icone: '#15803D' },
};
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function render(app, { estado, irPara }) {
  app.innerHTML = `
  <div class="tela tela--busca">
    <header class="cabecalho">
      <a class="botao-redondo" href="#/inicio" data-voltar aria-label="Voltar">${icones.voltar()}</a>
      <div><h1>Buscar local</h1><p class="subtitulo">Veja o risco de chuva em outro lugar</p></div>
    </header>
    <div class="conteudo conteudo--compacto">
      <form class="campo-busca" role="search" id="form-busca">
        <label for="busca-local">Bairro, cidade ou CEP</label>
        <div class="campo">
          ${icones.busca('#334E68', 20)}
          <input id="busca-local" type="search" autocomplete="off" enterkeyhint="search" placeholder="Ex.: Butantã, Osasco, 05503-001" aria-describedby="dica-busca">
          <button type="button" id="limpar" class="botao-limpar" aria-label="Limpar busca" hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" stroke="#334E68" stroke-width="2.2" stroke-linecap="round"/></svg>
          </button>
        </div>
      </form>

      <a class="botao-gps" href="#/inicio" id="usar-gps">${icones.navegar('#2563EB', 20)}<span>Usar minha localização (GPS)</span></a>

      <p class="aviso-privacidade" id="dica-busca">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" stroke="#334E68" stroke-width="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="#334E68" stroke-width="2" stroke-linecap="round"/></svg>
        Sua busca não fica salva nem é compartilhada. Ao sair desta tela, ela é apagada.
      </p>

      <div id="escolhido" aria-live="polite"></div>
      <div id="resultados" aria-live="polite"></div>
      <p class="rodape-fontes">Busca: OpenStreetMap (Photon) e ViaCEP · Zonas: OpenStreetMap · Chuva: Open-Meteo</p>
    </div>
  </div>`;

  const campo = app.querySelector('#busca-local');
  const limpar = app.querySelector('#limpar');
  const caixaResultados = app.querySelector('#resultados');
  const caixaEscolhido = app.querySelector('#escolhido');
  let lugares = [];
  let espera = null;
  let pedido = 0;

  function mostrarLista(titulo, itens, comRisco = {}) {
    if (!itens.length) { caixaResultados.innerHTML = ''; return; }
    caixaResultados.innerHTML = `<section class="lista-resultados" aria-labelledby="t-res">
      <h2 id="t-res" class="titulo-secao">${titulo}</h2>
      <ul>${itens.map((l, i) => `<li><button type="button" class="resultado" data-i="${i}">
        ${pino}<span class="resultado-texto"><strong>${esc(l.nome)}</strong><span>${esc(l.regiao || '')}</span></span>
        ${comRisco[i] ? `<span class="selo-risco ${NIVEIS[comRisco[i]].classe}">${NIVEIS[comRisco[i]].rotulo}</span>` : ''}
        </button></li>`).join('')}</ul></section>`;
    caixaResultados.querySelectorAll('.resultado').forEach((b) => b.addEventListener('click', () => escolher(itens[Number(b.dataset.i)])));
  }

  async function pesquisar() {
    const texto = campo.value.trim();
    limpar.hidden = !texto;
    caixaEscolhido.innerHTML = '';
    if (texto.length < 2 && !pareceCep(texto)) { caixaResultados.innerHTML = ''; return; }
    const meu = ++pedido;
    caixaResultados.innerHTML = '<p class="nota" style="padding:4px">Buscando…</p>';
    try {
      lugares = await buscarLugares(texto, estado.posicao);
      if (meu !== pedido) return;
      if (!lugares.length) {
        caixaResultados.innerHTML = `<section class="vazio">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="#7DB3F2" stroke-width="1.8"/><path d="m20 20-4-4" stroke="#7DB3F2" stroke-width="1.8" stroke-linecap="round"/></svg>
          <strong>Nenhum lugar encontrado</strong>
          <span>Confira a grafia ou tente o nome do bairro, da cidade ou o CEP.</span></section>`;
        return;
      }
      mostrarLista('Resultados', lugares);
    } catch {
      if (meu !== pedido) return;
      caixaResultados.innerHTML = `<div class="aviso aviso--medio">${icones.alerta('#92400E')}<span><strong>Não foi possível buscar agora</strong>Verifique sua internet e tente de novo.</span></div>`;
    }
  }

  async function escolher(lugar) {
    const meu = ++pedido;
    caixaEscolhido.innerHTML = `<p class="nota" style="padding:4px">Calculando o risco em ${esc(lugar.nome)}…</p>`;
    const [rPrev, rZonas] = await Promise.allSettled([buscarPrevisao(lugar.lat, lugar.lon), carregarZonas(lugar.lat, lugar.lon)]);
    if (meu !== pedido) return;
    if (rPrev.status !== 'fulfilled') {
      caixaEscolhido.innerHTML = `<div class="aviso aviso--medio">${icones.alerta('#92400E')}<span><strong>Não foi possível carregar a previsão</strong>Tente de novo em instantes.</span></div>`;
      return;
    }
    const zona = rZonas.status === 'fulfilled' ? situacaoNaZona(lugar, rZonas.value) : { situacao: 'desconhecida' };
    const risco = calcularRisco(rPrev.value, zona);
    const n = NIVEIS[risco.nivel];
    const textoZona = {
      dentro: `Fica numa zona de alagamento${zona.nome && zona.nome !== 'Córrego' ? ` (${esc(zona.nome)})` : ''}.`,
      perto: `Fica perto de uma zona de alagamento${zona.nome && zona.nome !== 'Córrego' ? ` (${esc(zona.nome)})` : ''}.`,
      fora: 'Fora das zonas de alagamento próximas a córregos.',
      desconhecida: 'Zonas de alagamento indisponíveis agora.',
    }[zona.situacao];
    const textoChuva = risco.janela
      ? `Chuva ${risco.janela.pico >= 10 ? 'forte' : 'moderada'} prevista entre ${formatarHora(risco.janela.inicio)} e ${formatarHora(risco.janela.fim)}.`
      : 'Sem chuva forte prevista nas próximas 12 horas.';
    caixaEscolhido.innerHTML = `
      <section class="cartao cartao-local ${n.classe}" aria-label="Risco em ${esc(lugar.nome)}">
        <div class="cartao-local-topo">
          <span><strong class="nome-local">${esc(lugar.nome)}</strong><span class="nota">${esc(lugar.regiao || '')}${lugar.aproximado ? ' · posição aproximada do bairro' : ''}</span></span>
          <span class="selo-risco ${n.classe}">${n.rotulo}</span>
        </div>
        <p class="linha-info">${icones.alerta(n.icone, 18)}<span>${textoZona}</span></p>
        <p class="linha-info">${nuvem}<span>${textoChuva}</span></p>
        <div class="acoes-local">
          <button type="button" class="botao botao--primario botao--medio" id="ver-mapa">Ver no mapa</button>
          <button type="button" class="botao botao--suave" id="ver-previsao">Ver previsão</button>
        </div>
        ${risco.nivel !== 'baixo' ? `<a class="link-acao" style="color:${n.cor}" href="#/o-que-fazer">O que fazer se for para lá</a>` : ''}
      </section>`;
    const definir = (destino) => {
      estado.local = { nome: lugar.nome, lat: lugar.lat, lon: lugar.lon, tipo: lugar.tipo };
      estado.previsao = rPrev.value;
      estado.zona = zona;
      irPara(destino);
    };
    caixaEscolhido.querySelector('#ver-mapa').addEventListener('click', () => definir('inicio'));
    caixaEscolhido.querySelector('#ver-previsao').addEventListener('click', () => definir('previsao'));
    const outros = lugares.filter((l) => l !== lugar);
    mostrarLista('Outros resultados', outros);
    caixaEscolhido.querySelector('.cartao-local').focus?.();
  }

  campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(pesquisar, 350); });
  app.querySelector('#form-busca').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(espera); pesquisar(); });
  limpar.addEventListener('click', () => { campo.value = ''; pesquisar(); campo.focus(); });
  app.querySelector('#usar-gps').addEventListener('click', () => { estado.local = null; estado.previsao = null; });
  campo.focus();

  return () => { clearTimeout(espera); pedido++; };
}
