// Tela 4 — O que fazer: emergência, orientações antes/durante/depois e SMS 40199.
import { icones } from '../icones.js?v=28';
import { obterContexto, ligarAbas } from '../dados.js?v=28';
import { proximasHoras } from '../previsao.js?v=28';

const telefone = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" stroke="#B91C1C" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const mensagem = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" stroke="#1D4ED8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const ORIENTACOES = {
  antes: ['Quando há chuva forte prevista para a sua região.', [
    ['Tire o que importa do chão', 'Documentos, remédios e eletrônicos em lugar alto, de preferência em saco plástico fechado.'],
    ['Celular carregado e lanterna à mão', 'Se a energia cair, você continua recebendo os alertas.'],
    ['Evite sair durante o pico', 'Se precisar, escolha um caminho longe de córregos e das zonas de alagamento do mapa.'],
    ['Combine um ponto de encontro', 'Um lugar alto e seguro com quem mora com você.'],
    ['Bueiros e calhas livres', 'Não jogue lixo na rua: ele entope a drenagem e piora o alagamento.'],
  ]],
  durante: ['Enquanto chove forte ou a rua começa a alagar.', [
    ['Não entre na água', 'Não atravesse rua alagada a pé ou de carro: pouca água em movimento já pode derrubar uma pessoa e arrastar um carro.'],
    ['Vá para um lugar alto', 'Se a água subir, saia de subsolos e térreos. Preso no carro com água subindo? Saia e procure um ponto alto.'],
    ['Longe de fios e árvores', 'Não se abrigue sob árvores, postes ou marquises. Fio caído: não toque e ligue 193.'],
    ['Desligue a energia', 'Se a água entrar em casa, desligue o quadro de luz, só se estiver em lugar seco.'],
    ['Alguém em perigo ou ferido', 'Ligue 193 (Bombeiros) ou 192 (SAMU). Não tente resgatar alguém dentro da correnteza.'],
  ]],
  depois: ['Quando a chuva para e a água começa a baixar.', [
    ['Espere a liberação', 'Só volte para casa quando a Defesa Civil disser que é seguro.'],
    ['Cuidado com água e lama', 'Elas podem transmitir leptospirose. Use botas e luvas na limpeza e lave bem as mãos.'],
    ['Descarte o que molhou', 'Jogue fora alimentos e remédios que tiveram contato com a água da enchente.'],
    ['Fique atento à saúde', 'Febre, dor no corpo ou ferimento nos dias seguintes? Procure um posto de saúde e conte que teve contato com enchente.'],
    ['Registre os danos', 'Tire fotos das perdas antes de limpar. Elas ajudam no seguro e no pedido de apoio à Defesa Civil (199).'],
  ]],
};

const cores = { alto: ['aviso--alto', '#991B1B'], medio: ['aviso--medio', '#92400E'], baixo: ['aviso--baixo', '#166534'] };

export function render(app, { estado }) {
  app.innerHTML = `
  <div class="tela tela--o-que-fazer">
    <header class="cabecalho">
      <a class="botao-redondo" href="#/inicio" data-voltar aria-label="Voltar para o mapa">${icones.voltar()}</a>
      <div><h1>O que fazer</h1><p class="subtitulo">Antes, durante e depois do temporal</p></div>
    </header>
    <div class="conteudo conteudo--compacto">
      <div id="risco-agora" aria-live="polite"></div>

      <section class="cartao" aria-labelledby="t-emergencia">
        <h2 id="t-emergencia" class="titulo-secao">Em perigo agora? Ligue</h2>
        <div class="ligacoes">
          <a class="ligacao" href="tel:199">${telefone}<span><strong>199</strong>Defesa Civil</span></a>
          <a class="ligacao" href="tel:193">${telefone}<span><strong>193</strong>Bombeiros</span></a>
        </div>
        <a class="ligacao-samu" href="tel:192">Alguém ferido? <strong>SAMU 192</strong></a>
      </section>

      <section class="cartao" aria-labelledby="t-orientacoes">
        <h2 id="t-orientacoes" class="visualmente-oculto">Orientações por momento</h2>
        <div class="abas abas--fundo" role="tablist" aria-label="Momento do temporal">
          <button type="button" role="tab" id="aba-antes" data-aba="antes" aria-controls="passos" aria-selected="true">Antes</button>
          <button type="button" role="tab" id="aba-durante" data-aba="durante" aria-controls="passos" aria-selected="false" tabindex="-1">Durante</button>
          <button type="button" role="tab" id="aba-depois" data-aba="depois" aria-controls="passos" aria-selected="false" tabindex="-1">Depois</button>
        </div>
        <div id="passos" role="tabpanel"></div>
      </section>

      <section class="caixa-sms" aria-labelledby="t-sms">
        <h2 id="t-sms" class="titulo-sms">${mensagem}Receba os alertas da Defesa Civil</h2>
        <ol>
          <li>Abra as mensagens (SMS) do celular.</li>
          <li>Envie o <strong>CEP</strong> do lugar onde você mora ou fica mais tempo para o número <strong>40199</strong>.</li>
          <li>Pronto: os alertas para essa região chegam por SMS. É gratuito e dá para cadastrar mais de um CEP.</li>
        </ol>
        <a class="botao botao--secundario" href="sms:40199">Enviar meu CEP para 40199</a>
        <p class="nota">O SOSChuva complementa esses alertas oficiais, não substitui. Em caso de perigo, siga sempre a Defesa Civil.</p>
      </section>
    </div>
  </div>`;

  const passos = app.querySelector('#passos');
  const selecionar = ligarAbas(app.querySelector('.abas'), (aba) => {
    const [dica, lista] = ORIENTACOES[aba];
    passos.setAttribute('aria-labelledby', `aba-${aba}`);
    passos.innerHTML = `<p class="nota" style="margin:10px 2px 4px">${dica}</p>
      <ol class="passos">${lista.map(([t, d], i) => `<li><span class="numero" aria-hidden="true">${i + 1}</span><span><strong>${t}</strong>${d}</span></li>`).join('')}</ol>`;
  });
  selecionar('antes');

  // Risco do momento (sem travar a tela: o conteúdo acima já serve sem internet)
  obterContexto(estado).then(({ risco, previsao }) => {
    const caixa = app.querySelector('#risco-agora');
    if (!caixa) return;
    if (!risco) return;
    const [classe, cor] = cores[risco.nivel];
    const frase = risco.nivel === 'alto' ? ' Prepare-se agora.' : '';
    caixa.innerHTML = `<div class="aviso ${classe}">${icones.alerta(cor)}<span><strong>${risco.titulo}</strong>${risco.mensagem}${frase}</span></div>`;
    // chovendo forte agora? abre direto em "Durante"
    const agora = proximasHoras(previsao, 1)[0];
    if (agora && agora.mm >= 10) selecionar('durante');
  });
}
