/* Conversa ao vivo com o Jarvis (agente de voz da ElevenLabs).
   Fala e escuta em tempo real, dá pra interromper. Quando o pedido precisa de trabalho de verdade,
   o agente chama criar_tarefa: vira uma tarefa no painel, e quando ela termina o Jarvis conta o resultado. */
(() => {
const LIB = 'https://unpkg.com/@elevenlabs/client@1.35.0/dist/lib.iife.js';
let conv = null, globo = null, tarefas = new Map(), timer = null;

const ov = document.createElement('div');
ov.className = 'avz'; ov.hidden = true;
ov.innerHTML = `<div class="av-box"><canvas class="av-globo"></canvas><p class="av-st" id="avS">Conectando</p>
<div class="av-leg" id="avL"></div><div class="av-tk" id="avT"></div>
<div class="row av-acts"><button class="btn" id="avM">Silenciar microfone</button><button class="btn r" id="avX">Desligar</button></div></div>`;
document.body.appendChild(ov);
const $a = s => ov.querySelector(s);

const carregar = () => window.ElevenLabsClient ? Promise.resolve() : new Promise((ok, erro) => {
  const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = () => erro(new Error('Não carregou a biblioteca de voz.')); document.head.appendChild(s);
});
const estado = (e, t) => { globo && globo.estado(e); $a('#avS').textContent = t; };
const legenda = (quem, txt) => { const l = $a('#avL'); l.insertAdjacentHTML('beforeend', `<p class="${quem}"></p>`); l.lastChild.textContent = txt.replace(/\[[a-z ]+\]\s*/gi, ''); while (l.children.length > 4) l.firstChild.remove(); };
const drawT = () => { $a('#avT').innerHTML = [...tarefas.values()].map(t => `<span class="st" style="--c:${t.fim ? 'var(--green)' : 'var(--blue)'}">${t.fim ? 'pronto' : 'trabalhando'}: ${t.titulo.replace(/[<>&]/g, '')}</span>`).join(''); globo && globo.trabalhando([...tarefas.values()].some(t => !t.fim)); };

async function vigiar() {
  for (const [id, t] of tarefas) {
    if (t.fim) continue;
    const d = await fetch(`/api/jobs/${id}`, {credentials: 'same-origin'}).then(r => r.json()).catch(() => null);
    if (!d || ['fila', 'iniciando', 'rodando'].includes(d.job.status)) continue;
    t.fim = true; drawT();
    const res = (d.job.result || d.job.status).replace(/https?:\/\/\S+/g, '(link no painel)').slice(0, 700);
    try { conv && conv.sendUserMessage(`[Resultado da tarefa ${id}: ${t.titulo}] ${res}\nConte ao Senhor em uma ou duas frases, sem ler links.`); } catch (e) {}
  }
}

async function ligar() {
  ov.hidden = false; document.documentElement.classList.add('av-on');
  if (!globo && window.criarGlobo) globo = window.criarGlobo($a('.av-globo'));
  estado('conectando', 'Conectando'); $a('#avL').innerHTML = '';
  const m = window.jarvisMusic; if (m && !m.paused) m.pause();
  try {
    await carregar();
    await navigator.mediaDevices.getUserMedia({audio: true}).then(s => s.getTracks().forEach(t => t.stop()));
    const r = await fetch('/api/voice/session', {credentials: 'same-origin'}); const s = await r.json();
    if (!r.ok) throw new Error(s.detail || 'Sem sessão de voz');
    conv = await ElevenLabsClient.Conversation.startSession({
      signedUrl: s.signedUrl, connectionType: 'websocket',
      clientTools: {
        criar_tarefa: async ({pedido, cliente}) => {
          const j = await fetch('/api/jobs', {method: 'POST', credentials: 'same-origin', headers: {'content-type': 'application/json'},
            body: JSON.stringify({kind: 'chat', title: 'Voz: ' + pedido.slice(0, 70), client: cliente || null, prompt: pedido + '\n\n(Pedido feito na conversa de voz.)'})}).then(r => r.json());
          tarefas.set(j.id, {titulo: pedido.slice(0, 60)}); drawT();
          clearInterval(timer); timer = setInterval(vigiar, 4000);
          return `Tarefa ${j.id} criada e já começou. Avise o Senhor que você conta quando terminar.`;
        },
        abrir_tela: ({tela}) => { window.jarvisGo && jarvisGo(String(tela || 'home').toLowerCase()); return 'Tela aberta: ' + tela; },
        status_jarvis: () => { const S = window.jarvisState ? jarvisState() : {}; const u = S.usage || {};
          return `Rodando: ${u.running || 0}. Na fila: ${u.queued || 0}. Aprovações esperando: ${(S.pending || []).length}. Claude: ${u.claude?.ok ? u.claude.h5.pct + '% da janela de 5 horas' : 'desconectado'}. ChatGPT: ${u.codex?.ok ? u.codex.h5.pct + '% da janela de 5 horas' : 'desconectado'}.`; },
      },
      onConnect: () => estado('ouvindo', 'Pode falar'),
      onModeChange: ({mode}) => mode === 'speaking' ? estado('falando', 'Falando') : estado('ouvindo', 'Ouvindo'),
      onMessage: ({source, message}) => message && legenda(source === 'user' ? 'eu' : 'ele', message),
      onError: (msg) => estado('erro', 'Erro: ' + msg),
      onDisconnect: () => fechar(true),
    });
    globo && globo.niveis(() => conv?.getInputVolume?.() || 0, () => conv?.getOutputVolume?.() || 0);
  } catch (e) {
    estado('erro', e.name === 'NotAllowedError' ? 'Libere o microfone para conversar.' : (e.message || 'Não conectou'));
  }
}
async function fechar(jaCaiu) {
  const c = conv; conv = null;
  if (c && !jaCaiu) try { await c.endSession(); } catch (e) {}
  if ([...tarefas.values()].some(t => !t.fim)) { estado('desligado', 'Desligado. As tarefas seguem no painel.'); setTimeout(() => !conv && esconder(), 1800); }
  else esconder();
}
function esconder() { ov.hidden = true; document.documentElement.classList.remove('av-on'); clearInterval(timer); tarefas.clear(); drawT(); }

$a('#avX').onclick = () => fechar();
let mudo = false;
$a('#avM').onclick = () => { mudo = !mudo; try { conv && conv.setMicMuted(mudo); } catch (e) {} $a('#avM').textContent = mudo ? 'Ligar microfone' : 'Silenciar microfone'; };
window.jarvisAoVivo = () => conv ? fechar() : ligar();
document.addEventListener('click', e => { if (e.target.closest('[data-aovivo]')) { e.preventDefault(); window.jarvisAoVivo(); } });
})();
