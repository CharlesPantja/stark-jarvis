/* Comando de voz do Jarvis (ditado pelo navegador, sem custo).
   PC: segure o botão (ou a tecla Alt direita) enquanto fala; ao soltar, o comando é enviado.
   Celular: diga "Ok Jarvis" (ou toque no botão), fale, confira o texto e toque em Enviar.
   O comando vira tarefa e o painel abre na tela certa. */
(() => {
if (window.__jarvisVoz) return; window.__jarvisVoz = true;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const PC = matchMedia('(pointer:fine)').matches && innerWidth > 900;
let wakeOn = false; try { wakeOn = localStorage.getItem('jv-wake') === '1'; } catch (e) {}
let rec = null, modo = 'off', texto = '', parcial = '';

const box = document.createElement('div');
box.className = 'vz';
box.innerHTML = `<div class="vz-panel" id="vzP" hidden><div class="vz-h"><span class="vz-dot"></span><b id="vzT">Ouvindo</b></div><div class="vz-txt" id="vzX"></div>
<div class="vz-act" id="vzA"><button class="btn ghost sm" id="vzC">Cancelar</button><button class="btn y sm" id="vzE">Enviar</button></div></div>
<button class="vz-btn" id="vzBtn" aria-label="${PC ? 'Segure para falar com o Jarvis' : 'Falar com o Jarvis'}"><span class="vz-ring"></span><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>
<div class="vz-hint" id="vzH">${PC ? 'Segure para falar' : ''}</div>`;
document.body.appendChild(box);
const $v = s => box.querySelector(s), btn = $v('#vzBtn'), pan = $v('#vzP'), tx = $v('#vzX'), tt = $v('#vzT');
const set = s => { box.dataset.s = s; };
const show = () => { pan.hidden = false; tx.textContent = (texto + ' ' + parcial).trim() || 'Pode falar...'; $v('#vzA').hidden = PC; };
const hide = () => { pan.hidden = true; };
set('idle');

function nova(continuo) {
  const r = new SR(); r.lang = 'pt-BR'; r.continuous = continuo; r.interimResults = true; r.maxAlternatives = 1;
  return r;
}
const norm = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const WAKE = /(ok|okay|oque|oi|ei|hey)[ ,]*(jarvis|jarvi|djarvis|jarves|jarbas)[ ,.]*/;

/* escuta de comando */
function ouvir(inicio) {
  if (!SR) return aviso('Este navegador não entende voz. Use o Chrome (PC/Android) ou o Safari (iPhone).');
  pararTudo();
  modo = 'cmd'; texto = inicio || ''; parcial = '';
  const m = window.jarvisMusic; if (m && !m.paused) { m._wasOn = true; m.volume = .04; }
  rec = nova(true);
  rec.onresult = ev => {
    parcial = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const t = ev.results[i][0].transcript;
      if (ev.results[i].isFinal) texto = (texto + ' ' + t).trim(); else parcial += t;
    }
    show();
  };
  rec.onerror = e => { if (e.error === 'not-allowed') aviso('Libere o microfone para o Jarvis.'); };
  rec.onend = () => { rec = null; if (modo === 'cmd') ouvirDeNovo(); else if (modo === 'enviar') enviar(); };
  try { rec.start(); } catch (e) {}
  set('ouvindo'); tt.textContent = PC ? 'Ouvindo, solte para enviar' : 'Ouvindo'; show();
}
/* no celular o navegador corta a escuta sozinho; religa mantendo o texto */
function ouvirDeNovo() { if (modo !== 'cmd') return; const t = texto; ouvir(t); }

function soltar() { // PC: soltou o botão
  if (modo !== 'cmd') return;
  modo = 'enviar'; tt.textContent = 'Enviando';
  if (rec) { try { rec.stop(); } catch (e) { enviar(); } } else enviar();
  setTimeout(() => modo === 'enviar' && enviar(), 1500);
}
function cancelar() { modo = 'off'; texto = parcial = ''; if (rec) { rec.onend = null; try { rec.abort(); } catch (e) {} rec = null; } fim(); }
function fim() { hide(); set('idle'); const m = window.jarvisMusic; if (m && m._wasOn) { m.volume = (new Date().getHours() >= 19 || new Date().getHours() < 6) ? .18 : .42; m._wasOn = false; } if (wakeOn) setTimeout(escutarWake, 600); }
function pararTudo() { if (rec) { rec.onend = null; try { rec.abort(); } catch (e) {} rec = null; } box.dataset.w = ''; }

async function enviar() {
  if (modo === 'off') return;
  const cmd = (texto + ' ' + parcial).trim(); modo = 'off';
  if (rec) { rec.onend = null; try { rec.abort(); } catch (e) {} rec = null; }
  if (cmd.length < 3) { aviso('Não entendi. Tente de novo.'); return fim(); }
  tt.textContent = 'Enviando'; tx.textContent = cmd;
  try { await window.jarvisComando(cmd); } catch (e) { aviso('Não consegui enviar: ' + (e.message || e)); }
  texto = parcial = ''; fim();
}
function aviso(t) { pan.hidden = false; tt.textContent = t; tx.textContent = ''; $v('#vzA').hidden = true; clearTimeout(aviso.t); aviso.t = setTimeout(() => modo === 'off' && hide(), 3500); }

/* botão */
if (PC) {
  btn.addEventListener('pointerdown', e => { e.preventDefault(); btn.setPointerCapture(e.pointerId); ouvir(); });
  btn.addEventListener('pointerup', soltar); btn.addEventListener('pointercancel', soltar);
  /* atalho: segurar Alt direita */
  addEventListener('keydown', e => { if (e.code === 'AltRight' && !e.repeat && modo !== 'cmd') { e.preventDefault(); ouvir(); } });
  addEventListener('keyup', e => { if (e.code === 'AltRight') { e.preventDefault(); soltar(); } });
} else {
  btn.onclick = () => modo === 'cmd' ? enviar() : ouvir();
}
$v('#vzE').onclick = () => enviar();
$v('#vzC').onclick = () => cancelar();

/* "Ok Jarvis": fica escutando; ao ouvir, passa a gravar o comando */
let wake = null;
function escutarWake() {
  if (!SR || !wakeOn || modo !== 'off' || wake || document.hidden) return;
  wake = nova(true);
  wake.onresult = ev => {
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const t = norm(ev.results[i][0].transcript), m = t.match(WAKE);
      if (m) { const resto = ev.results[i].isFinal ? t.slice(m.index + m[0].length) : ''; pararWake(); navigator.vibrate && navigator.vibrate(40); ouvir(resto); return; }
    }
  };
  wake.onend = () => { wake = null; if (wakeOn && modo === 'off') setTimeout(escutarWake, 400); };
  wake.onerror = e => { if (e.error === 'not-allowed') { wakeOn = false; aviso('Microfone bloqueado: "Ok Jarvis" desligado.'); } };
  try { wake.start(); box.dataset.w = '1'; } catch (e) { wake = null; }
}
function pararWake() { box.dataset.w = ''; if (wake) { wake.onend = null; try { wake.abort(); } catch (e) {} wake = null; } }
function toggleWake(v) {
  wakeOn = v ?? !wakeOn; try { localStorage.setItem('jv-wake', wakeOn ? '1' : '0'); } catch (e) {}
  if (wakeOn) { escutarWake(); aviso('"Ok Jarvis" ligado'); } else { pararWake(); aviso('"Ok Jarvis" desligado'); }
}
window.jarvisWake = toggleWake;
window.jarvisWakeOn = () => wakeOn;
if (wakeOn) document.addEventListener('pointerdown', () => escutarWake(), {once: true});
document.addEventListener('visibilitychange', () => { if (document.hidden) pararWake(); else escutarWake(); });
})();
