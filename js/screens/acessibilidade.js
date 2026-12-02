// Tela 7 — Acessibilidade e dados (preferências, LGPD e fontes)
import { icones } from '../icones.js?v=28';
import { ler, gravar, apagarTudo } from '../store.js?v=28';

const TAMANHOS = [['normal', 'Normal', 16], ['grande', 'Grande', 20], ['muito-grande', 'Muito grande', 24]];
const FONTES = [
  ['OM', 'Open-Meteo', 'Previsão hora a hora: chuva e temperatura (média ponderada de 5 modelos), chance de chuva, temperatura e vento.'],
  ['MN', 'MET Norway', 'Previsão reserva, usada quando a Open-Meteo não responde.'],
  ['IN', 'INMET', 'Escala que classifica a chuva em fraca, moderada, forte e muito forte.'],
  ['OSM', 'OpenStreetMap', 'Mapa de ruas e cursos d’água usados para estimar as zonas de alagamento.'],
  ['GS', 'GeoSampa · Prefeitura de SP', 'Manchas de inundação oficiais: previstas para a versão final.'],
];

export function render(app, { estado, aplicarPreferencias, irPara }) {
  app.innerHTML = `
  <div class="tela tela--acessibilidade">
    <header class="cabecalho">
      <a class="botao-redondo" href="#/inicio" data-voltar aria-label="Voltar para o mapa">${icones.voltar()}</a>
      <div><h1>Acessibilidade e dados</h1><p class="subtitulo">Leitura, privacidade e de onde vêm as informações</p></div>
    </header>
    <div class="conteudo conteudo--compacto">
      <section aria-label="Prévia da leitura" class="previa">
        <span class="nota">Prévia: é assim que os textos aparecem</span>
        <div class="aviso aviso--alto">${icones.alerta('#991B1B')}<span><strong>Risco ALTO de alagamento</strong>Chuva forte entre 16h e 18h na sua zona.</span></div>
      </section>

      <section class="cartao cartao--lista" aria-labelledby="t-acess">
        <fieldset class="tamanhos">
          <legend id="t-acess" class="titulo-secao">Tamanho do texto</legend>
          <div class="opcoes">${TAMANHOS.map(([v, l, px]) => `
            <label class="opcao opcao--alta"><input type="radio" name="fonte" value="${v}"><span><span style="font-size:${px}px;font-weight:700;line-height:1" aria-hidden="true">Aa</span>${l}</span></label>`).join('')}</div>
        </fieldset>
        <label class="linha-interruptor"><span class="linha-textos"><strong>Alto contraste</strong><span>Bordas mais fortes e texto mais escuro em todas as telas.</span></span>
          <input type="checkbox" role="switch" id="contraste"></label>
        <label class="linha-interruptor"><span class="linha-textos"><strong>Reduzir movimento</strong><span>Desliga as animações do mapa e da interface.</span></span>
          <input type="checkbox" role="switch" id="movimento"></label>
        <p class="nota nota-icone">${icones.info('#334E68', 16)}Funciona com leitores de tela (TalkBack e VoiceOver). O risco nunca é mostrado só pela cor: sempre vem escrito.</p>
      </section>

      <section class="cartao" aria-labelledby="t-priv">
        <h2 id="t-priv" class="titulo-secao" style="font-size:0.9375rem">Privacidade (LGPD)</h2>
        <ul class="lista-simples">
          <li>Sua localização é usada no navegador para calcular o risco e não é enviada para servidores do SOSChuva.</li>
          <li>Ficam só neste aparelho: suas preferências, a última previsão e a última posição aproximada (para o modo sem sinal).</li>
          <li>Não pedimos nome, e-mail ou cadastro.</li>
        </ul>
        <label class="linha-interruptor linha-interruptor--caixa"><span class="linha-textos"><strong>Usar minha localização</strong></span>
          <input type="checkbox" role="switch" id="usar-gps"></label>
        <div id="aviso-gps" role="status"></div>
        <div class="acoes-local">
          <a class="botao botao--suave" href="#/privacidade">Política de Privacidade</a>
          <button type="button" class="botao botao--perigo" id="apagar">Apagar meus dados</button>
        </div>
        <div id="aviso-apagar" role="status"></div>
      </section>

      <section class="cartao cartao--lista" aria-labelledby="t-fontes">
        <h2 id="t-fontes" class="titulo-secao" style="padding:12px 14px 4px">De onde vêm os dados</h2>
        <ul class="fontes">${FONTES.map(([a, n, d]) => `<li><span class="sigla" aria-hidden="true">${a}</span><span class="linha-textos"><strong>${n}</strong><span>${d}</span></span></li>`).join('')}</ul>
      </section>

      <p class="aviso-final">A previsão do tempo pode errar e as zonas de risco são estimativas. O SOSChuva ajuda a se preparar, mas em perigo siga sempre a <strong>Defesa Civil (199)</strong>.</p>
      <p class="rodape-fontes" id="rodape">SOSChuva · Projeto A3 · Universidade São Judas</p>
      <section class="cartao opcao-demo" id="opcao-demo" ${ler('demo-visivel', false) || ler('demo-liberado', false) ? '' : 'hidden'}>
        <label class="linha-interruptor">
          <span class="linha-textos"><strong>Botão de demonstração</strong><span>Mostra no mapa um botão para simular riscos, falta de sinal, o pop-up de localização e a notificação (para gravar a apresentação).</span></span>
          <input type="checkbox" role="switch" id="demo-visivel">
        </label>
      </section>
    </div>
  </div>`;

  const $ = (s) => app.querySelector(s);

  app.querySelectorAll('input[name="fonte"]').forEach((r) => {
    r.checked = r.value === ler('fonte', 'normal');
    r.addEventListener('change', () => { gravar('fonte', r.value); aplicarPreferencias(); });
  });
  const contraste = $('#contraste');
  contraste.checked = ler('contraste', false);
  contraste.addEventListener('change', () => { gravar('contraste', contraste.checked); aplicarPreferencias(); });
  const movimento = $('#movimento');
  movimento.checked = ler('movimento-reduzido', false);
  movimento.addEventListener('change', () => { gravar('movimento-reduzido', movimento.checked); aplicarPreferencias(); });

  const gps = $('#usar-gps');
  gps.checked = ler('usar-gps', true);
  const avisoGps = () => {
    $('#aviso-gps').innerHTML = gps.checked ? '' : '<p class="aviso-curto aviso-curto--medio">Localização desligada. O mapa não mostra mais o seu risco: <a href="#/busca">busque um bairro</a> para ver a previsão.</p>';
  };
  gps.addEventListener('change', () => {
    gravar('usar-gps', gps.checked);
    if (!gps.checked) {
      estado.posicao = null; estado.previsao = null;
      try { sessionStorage.removeItem('soschuva.perguntou-local'); } catch { /* ignora */ }
    }
    avisoGps();
  });
  avisoGps();

  // Opção escondida: toque 5 vezes no rodapé para liberar o botão de demonstração
  const demo = $('#demo-visivel');
  demo.checked = ler('demo-visivel', false) === true;
  demo.addEventListener('change', () => gravar('demo-visivel', demo.checked));
  let toques = 0, zerar = null;
  $('#rodape').addEventListener('click', () => {
    toques += 1; clearTimeout(zerar); zerar = setTimeout(() => { toques = 0; }, 1500);
    if (toques >= 5) { toques = 0; gravar('demo-liberado', true); $('#opcao-demo').hidden = false; $('#opcao-demo').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  });

  $('#apagar').addEventListener('click', () => {
    apagarTudo();
    estado.posicao = null; estado.local = null; estado.previsao = null; estado.zona = null;
    aplicarPreferencias();
    app.querySelectorAll('input[name="fonte"]').forEach((r) => { r.checked = r.value === 'normal'; });
    contraste.checked = false; movimento.checked = false; gps.checked = true; avisoGps();
    $('#aviso-apagar').innerHTML = `<p class="aviso-curto aviso-curto--ok">Pronto: preferências, histórico de avisos, última previsão e última posição foram apagados deste aparelho. <a href="#/permissao">Começar de novo</a></p>`;
  });
}
