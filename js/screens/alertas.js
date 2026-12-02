// Tela 6 — Alertas e notificações
import { icones } from '../icones.js?v=28';
import { lerPreferencias, gravarPreferencias, historico, testarNotificacao, INTERVALO_MIN } from '../alertas.js?v=28';
import { formatarHorario } from '../previsao.js?v=28';

const TIPOS = [
  ['alto', 'Estou numa zona de risco com chuva forte', 'O aviso mais importante. Recomendamos deixar ligado.', '#F87171'],
  ['forte', 'Chuva forte se aproximando', 'Mesmo fora de zona de risco, com a antecedência escolhida abaixo.', '#60A5FA'],
  ['medio', 'Risco médio', 'Chuva moderada numa zona de risco ou chuva forte por perto.', '#FBBF24'],
];
const ANTECEDENCIAS = [[30, '30 min'], [60, '1 hora'], [120, '2 horas']];
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function quando(ms) {
  const d = new Date(ms);
  const hoje = new Date();
  const ontem = new Date(); ontem.setDate(hoje.getDate() - 1);
  const dia = d.toDateString() === hoje.toDateString() ? 'hoje' : d.toDateString() === ontem.toDateString() ? 'ontem' : `${d.getDate()}/${d.getMonth() + 1}`;
  return `${dia} ${formatarHorario(d)}`;
}

export function render(app) {
  app.innerHTML = `
  <div class="tela tela--alertas">
    <header class="cabecalho">
      <a class="botao-redondo" href="#/inicio" data-voltar aria-label="Voltar para o mapa">${icones.voltar()}</a>
      <div><h1>Alertas</h1><p class="subtitulo">Escolha quando o SOSChuva deve avisar você</p></div>
    </header>
    <div class="conteudo conteudo--compacto">
      <section class="exemplo-aviso" aria-label="Exemplo de aviso">
        <span class="nota">Assim o aviso aparece no topo do SOSChuva</span>
        <div class="notificacao"><span class="notificacao-icone" aria-hidden="true">${icones.nuvem('#1E40AF', 22)}</span>
          <span><span class="nota">SOSChuva · agora</span><strong style="color:#991B1B">Risco ALTO de alagamento</strong><span>Chuva forte na sua zona. Toque para ver o que fazer.</span></span></div>
      </section>
      <section class="cartao teste-aviso" aria-labelledby="t-teste">
        <h2 id="t-teste" class="titulo-secao">Testar o aviso</h2>
        <div class="acoes-duplas">
          <button type="button" class="botao botao--primario botao--medio" id="testar-alto">Risco alto</button>
          <button type="button" class="botao botao--suave botao--medio" id="testar-medio">Chuva forte chegando</button>
        </div>
      </section>
      <section class="cartao cartao--lista" aria-labelledby="t-tipos" id="tipos">
        <h2 id="t-tipos" class="titulo-secao" style="padding:12px 14px 4px">Me avise quando</h2>
        ${TIPOS.map(([k, t, d, cor]) => `
          <label class="linha-interruptor">
            <span class="linha-textos"><strong><span class="bolinha" style="background:${cor};width:10px;height:10px"></span>${t}</strong><span>${d}</span></span>
            <input type="checkbox" role="switch" data-tipo="${k}">
          </label>`).join('')}
      </section>
      <fieldset class="cartao antecedencia" id="antecedencia">
        <legend class="titulo-secao">Avisar a chuva forte com antecedência de</legend>
        <div class="opcoes">${ANTECEDENCIAS.map(([v, l]) => `
          <label class="opcao"><input type="radio" name="antecedencia" value="${v}"><span>${l}</span></label>`).join('')}</div>
      </fieldset>
      <section class="caixa-sms" aria-labelledby="t-como">
        <h2 id="t-como" class="titulo-sms">${icones.info('#1D4ED8', 18)}Como os avisos funcionam</h2>
        <p class="nota" style="color:var(--texto-principal)">Enquanto o SOSChuva está aberto, ele confere seu risco a cada ${INTERVALO_MIN} minutos. Quando o risco sobe, o aviso desce no topo da tela e o celular vibra.</p>
        <p class="nota" style="color:var(--texto-principal)">Com o SOSChuva fechado, os avisos não chegam. Para emergências, cadastre também o <strong>SMS da Defesa Civil: envie seu CEP para 40199</strong>.</p>
      </section>
      <section class="cartao cartao--lista" aria-labelledby="t-hist">
        <span class="titulo-linha" style="padding:12px 14px 4px"><h2 id="t-hist" class="titulo-secao">Últimos avisos</h2><span class="nota">só neste aparelho · 7 dias</span></span>
        <ul class="historico" id="historico"></ul>
      </section>
    </div>
  </div>`;

  const pref = lerPreferencias();
  const $ = (s) => app.querySelector(s);

  for (const nivel of ['alto', 'medio']) $(`#testar-${nivel}`).addEventListener('click', () => testarNotificacao(nivel));

  app.querySelectorAll('[data-tipo]').forEach((i) => {
    i.checked = !!pref[i.dataset.tipo];
    i.addEventListener('change', () => { pref[i.dataset.tipo] = i.checked; gravarPreferencias(pref); });
  });
  app.querySelectorAll('input[name="antecedencia"]').forEach((r) => {
    r.checked = Number(r.value) === pref.antecedencia;
    r.addEventListener('change', () => { pref.antecedencia = Number(r.value); gravarPreferencias(pref); });
  });

}
