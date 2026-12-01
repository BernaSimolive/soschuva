// Tela 6 — Alertas e notificações
import { icones } from '../icones.js';
import { lerPreferencias, gravarPreferencias, estadoPermissao, pedirPermissao, historico, testarNotificacao, appInstalado, registrarSincronizacaoPeriodica, INTERVALO_MIN, diagnostico } from '../alertas.js';
import { formatarHorario } from '../previsao.js';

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
  <div class="tela">
    <header class="cabecalho">
      <a class="botao-redondo" href="#/inicio" data-voltar aria-label="Voltar para o mapa">${icones.voltar()}</a>
      <div><h1>Alertas</h1><p class="subtitulo">Escolha quando o SOSChuva deve avisar você</p></div>
    </header>
    <div class="conteudo conteudo--compacto">
      <div id="permissao"></div>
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
      <section class="cartao teste-aviso" aria-labelledby="t-teste">
        <h2 id="t-teste" class="titulo-secao">Testar o aviso</h2>
        <p class="nota">Envia uma notificação de exemplo para este celular, igual à que chega quando o risco sobe.</p>
        <div class="acoes-duplas">
          <button type="button" class="botao botao--primario botao--medio" id="testar-alto">Risco alto</button>
          <button type="button" class="botao botao--suave botao--medio" id="testar-medio">Chuva forte chegando</button>
        </div>
        <p class="nota" id="testar-status" role="status"></p>
      </section>
      <section class="caixa-sms" aria-labelledby="t-como">
        <h2 id="t-como" class="titulo-sms">${icones.info('#1D4ED8', 18)}Como os avisos funcionam</h2>
        <p class="nota" style="color:var(--texto-principal)"><strong>Com o SOSChuva aberto</strong> (mesmo em segundo plano), ele confere seu risco a cada ${INTERVALO_MIN} minutos.</p>
        <p class="nota" style="color:var(--texto-principal)"><strong>Com o SOSChuva instalado</strong> no celular, ele pede ao sistema para conferir a cada ~${INTERVALO_MIN} minutos mesmo fechado, usando a sua última posição aproximada. O próprio celular pode espaçar as conferências para poupar bateria.</p>
        <p class="nota" id="status-segundo-plano" style="color:var(--texto-principal)"></p>
        <p class="nota" style="color:var(--texto-principal)">No iPhone, os avisos só funcionam depois de <strong>adicionar o SOSChuva à tela de início</strong> pelo Safari.</p>
        <p class="nota" style="color:var(--texto-principal)">Se a notificação não aparecer no Android, confira em <strong>Configurações → Apps → ${appInstalado() ? 'SOSChuva' : 'Chrome'} → Notificações</strong> se elas estão ligadas.</p>
        <p class="nota diagnostico" id="diagnostico"></p>
      </section>
      <section class="cartao cartao--lista" aria-labelledby="t-hist">
        <span class="titulo-linha" style="padding:12px 14px 4px"><h2 id="t-hist" class="titulo-secao">Últimos avisos</h2><span class="nota">só neste aparelho · 7 dias</span></span>
        <ul class="historico" id="historico"></ul>
      </section>
    </div>
  </div>`;

  const pref = lerPreferencias();
  const $ = (s) => app.querySelector(s);

  function desenharPermissao() {
    const st = estadoPermissao();
    const caixa = $('#permissao');
    const ativo = st === 'granted';
    $('#tipos').classList.toggle('desativado', !ativo);
    $('#antecedencia').disabled = !ativo;
    app.querySelectorAll('[data-tipo]').forEach((i) => { i.disabled = !ativo; });
    if (ativo) {
      caixa.innerHTML = `<section class="exemplo-aviso" aria-label="Exemplo de aviso">
        <span class="nota">Assim chega o aviso no celular</span>
        <div class="notificacao"><span class="notificacao-icone" aria-hidden="true">${icones.nuvem('#1E40AF', 22)}</span>
          <span><span class="nota">SOSChuva · agora</span><strong style="color:#991B1B">Risco ALTO de alagamento</strong><span>Chuva forte na sua zona. Toque para ver o que fazer.</span></span></div>
      </section>`;
    } else if (st === 'denied') {
      const comoApp = appInstalado();
      caixa.innerHTML = `<div class="aviso aviso--medio">${icones.alerta('#92400E')}<span><strong>As notificações estão bloqueadas para este site</strong>
        O bloqueio fica guardado no <strong>Chrome</strong>, e não só nas configurações do app. Para liberar:
        <ol class="passos-liberar">
          ${comoApp ? '<li>Abra o <strong>Chrome</strong> e entre em <strong>soschuva.vercel.app</strong>.</li>' : ''}
          <li>Toque no <strong>ícone ao lado do endereço</strong> (cadeado ou ajustes) → <strong>Permissões</strong>.</li>
          <li>Em <strong>Notificações</strong>, escolha <strong>Permitir</strong> (ou toque em <strong>Redefinir permissões</strong>).</li>
          <li>Volte para o SOSChuva e toque no botão abaixo.</li>
        </ol>
        Outro caminho: Chrome → ⋮ → <strong>Configurações → Configurações do site → Notificações</strong> → soschuva.vercel.app → Permitir.</span></div>
        <button type="button" class="botao botao--primario botao--medio" id="verificar" style="margin-top:10px">Já liberei, verificar de novo</button>`;
      $('#verificar').addEventListener('click', async () => {
        if (estadoPermissao() !== 'denied') { desenharPermissao(); mostrarDiagnostico(); return; }
        const r = await pedirPermissao(); // se foi redefinido, o pedido aparece agora
        desenharPermissao(); mostrarDiagnostico();
        if (r === 'granted') { await testarNotificacao('confirmacao'); $('#testar-status').textContent = 'Notificações ativadas! Enviamos uma confirmação para o celular.'; }
        else $('#testar-status').textContent = 'Ainda bloqueado para o site no Chrome. Siga os passos acima e tente de novo.';
      });
    } else if (st === 'sem-suporte') {
      caixa.innerHTML = `<div class="aviso aviso--medio">${icones.alerta('#92400E')}<span><strong>Este navegador não mostra notificações</strong>No iPhone, adicione o SOSChuva à tela de início pelo Safari e abra por lá. Os alertas por SMS da Defesa Civil (40199) continuam valendo.</span></div>`;
    } else {
      caixa.innerHTML = `<section class="cartao" style="border:1.5px solid var(--azul-borda)">
        <h2 class="titulo-secao" style="font-size:1rem">Ative os avisos para saber antes da chuva</h2>
        <p class="nota">O navegador vai pedir sua permissão. Você pode desligar quando quiser, aqui mesmo.</p>
        <button type="button" class="botao botao--primario botao--medio" id="ativar">Ativar notificações</button></section>`;
      $('#ativar').addEventListener('click', async () => {
        $('#ativar').textContent = 'Aguardando sua resposta…';
        const r = await pedirPermissao();
        if (r === 'granted') {
          desenharPermissao();
          await testarNotificacao('confirmacao');
          $('#testar-status').textContent = 'Notificações ativadas. Enviamos uma notificação de confirmação para o celular.';
        } else if (r === 'denied') {
          desenharPermissao();
        } else {
          $('#ativar').textContent = 'Ativar notificações';
          caixa.insertAdjacentHTML('beforeend', `<p class="aviso-curto">O navegador não mostrou o pedido de permissão. No Android: toque nos <strong>três pontinhos ⋮</strong> → <strong>Configurações</strong> (ou o ícone de cadeado ao lado do endereço) → <strong>Notificações</strong> e permita para o SOSChuva.</p>`);
        }
        mostrarDiagnostico();
      });
    }
  }

  async function mostrarDiagnostico() {
    const d = await diagnostico();
    const nomes = { granted: 'permitida', denied: 'bloqueada', default: 'ainda não pedida', 'sem-suporte': 'sem suporte' };
    $('#diagnostico').textContent = `Neste aparelho: notificação ${nomes[d.permissao] || d.permissao} · serviço de avisos ${d.servico} · aberto como ${d.modo}`;
  }
  mostrarDiagnostico();

  for (const nivel of ['alto', 'medio']) {
    $(`#testar-${nivel}`).addEventListener('click', async () => {
      const r = await testarNotificacao(nivel);
      $('#testar-status').textContent = {
        enviada: 'Notificação enviada. Confira na barra de notificações do celular.',
        negada: 'As notificações estão bloqueadas. Permita nas configurações do navegador ou do app.',
        'sem-suporte': 'Este navegador não mostra notificações. No iPhone, adicione o SOSChuva à tela de início.',
        erro: 'O celular não aceitou a notificação. Veja o diagnóstico abaixo e as configurações de notificação do Android.',
      }[r];
      desenharPermissao();
      mostrarDiagnostico();
    });
  }
  (async () => {
    const el = $('#status-segundo-plano');
    if (!appInstalado()) { el.innerHTML = '<strong>Neste aparelho:</strong> aberto no navegador. Instale o SOSChuva (menu do navegador → <em>Instalar app</em> ou <em>Adicionar à tela inicial</em>) para conferir com ele fechado.'; return; }
    const ok = await registrarSincronizacaoPeriodica();
    el.innerHTML = ok ? '<strong>Neste aparelho:</strong> conferência em segundo plano ativa.' : '<strong>Neste aparelho:</strong> instalado, mas o navegador não liberou a conferência em segundo plano. Os avisos funcionam com o app aberto.';
  })();

  app.querySelectorAll('[data-tipo]').forEach((i) => {
    i.checked = !!pref[i.dataset.tipo];
    i.addEventListener('change', () => { pref[i.dataset.tipo] = i.checked; gravarPreferencias(pref); });
  });
  app.querySelectorAll('input[name="antecedencia"]').forEach((r) => {
    r.checked = Number(r.value) === pref.antecedencia;
    r.addEventListener('change', () => { pref.antecedencia = Number(r.value); gravarPreferencias(pref); });
  });

  const lista = historico();
  $('#historico').innerHTML = lista.length
    ? lista.map((h) => `<li><a href="${esc(h.destino)}"><span class="bolinha" style="background:${h.titulo.includes('ALTO') ? '#F87171' : h.titulo.includes('passou') ? '#4ADE80' : '#60A5FA'};width:10px;height:10px;margin-top:5px"></span>
        <span class="linha-textos"><strong>${esc(h.titulo)}</strong><span>${esc(h.texto)}</span></span><span class="nota">${quando(h.hora)}</span></a></li>`).join('')
    : '<li class="vazio-lista">Nenhum aviso nos últimos 7 dias.</li>';

  desenharPermissao();

  // Ao voltar das configurações do celular/Chrome, confere de novo a permissão
  const reverificar = () => { if (document.visibilityState === 'visible' && app.isConnected) { desenharPermissao(); mostrarDiagnostico(); } };
  document.addEventListener('visibilitychange', reverificar);
  window.addEventListener('focus', reverificar);
  navigator.permissions?.query({ name: 'notifications' }).then((p) => { p.onchange = reverificar; }).catch(() => {});
  return () => {
    document.removeEventListener('visibilitychange', reverificar);
    window.removeEventListener('focus', reverificar);
  };
}
