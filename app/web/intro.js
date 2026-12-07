/* Abertura do Jarvis: som de carregamento + Highway to Hell; 2 s depois a voz (bom dia até 12:59,
   boa tarde das 13:00 às 18:59, boa noite a partir das 19:00), sorteando entre as 2 versões.
   A música segue tocando; à noite mais baixa. Só nas 4 primeiras aberturas do dia. */
(() => {
const hora = () => new Date().getHours();
const periodo = () => { const h = hora(); return h >= 19 || h < 5 ? 'noite' : h >= 13 ? 'tarde' : 'dia'; };
const volMusica = () => (hora() >= 19 || hora() < 6) ? 0.18 : 0.42;
const mus = new Audio('/static/musica.mp3'); mus.preload = 'auto'; mus.loop = false;
window.jarvisMusic = mus;

/* som de carregamento sintetizado (sem arquivo) */
function sfx() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)(), t = ac.currentTime, out = ac.createGain();
    out.gain.value = .22; out.connect(ac.destination);
    const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(880, t + 1.3);
    f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(5000, t + 1.3);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.6, t + .15); g.gain.exponentialRampToValueAtTime(.001, t + 1.6);
    o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 1.7);
    [0.25, 0.5, 0.75, 1.0, 1.25].forEach((d, i) => {
      const b = ac.createOscillator(), bg = ac.createGain(); b.type = 'square'; b.frequency.value = 900 + i * 220;
      bg.gain.setValueAtTime(0, t + d); bg.gain.linearRampToValueAtTime(.25, t + d + .01); bg.gain.exponentialRampToValueAtTime(.001, t + d + .09);
      b.connect(bg).connect(out); b.start(t + d); b.stop(t + d + .1);
    });
    const n = ac.createBufferSource(), buf = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate), dd = buf.getChannelData(0);
    for (let i = 0; i < dd.length; i++) dd[i] = (Math.random() * 2 - 1) * (1 - i / dd.length);
    const ng = ac.createGain(), nf = ac.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 2000; ng.gain.value = .35;
    n.buffer = buf; n.connect(nf).connect(ng).connect(out); n.start(t + 1.35);
  } catch (e) {}
}

/* player fixo para pausar/voltar a música */
function player() {
  if (document.getElementById('mplay')) return;
  const b = document.createElement('button');
  b.id = 'mplay'; b.className = 'mplay'; b.setAttribute('aria-label', 'Música');
  const draw = () => { b.classList.toggle('on', !mus.paused); b.innerHTML = `<span class="eq"><i></i><i></i><i></i></span><span>${mus.paused ? 'Tocar música' : 'Pausar música'}</span>`; };
  b.onclick = () => { if (mus.paused) { mus.volume = volMusica(); mus.play().catch(() => {}); } else mus.pause(); };
  mus.addEventListener('play', draw); mus.addEventListener('pause', draw); mus.addEventListener('ended', draw);
  draw(); document.body.appendChild(b);
}

function tocar(voz) {
  sfx();
  mus.currentTime = 0; mus.volume = volMusica();
  const p = mus.play();
  setTimeout(() => voz.play().catch(() => {}), 2000);
  return p;
}

window.jarvisIntro = function (force) {
  return new Promise(done => {
    player();
    const d = new Date(), key = 'jv-intro-' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    let n = 0; try { n = +localStorage.getItem(key) || 0; } catch (e) {}
    if (!force && (n >= 4 || !window.gsap)) return done();
    try { localStorage.setItem(key, n + 1); } catch (e) {}
    const per = periodo(), voz = new Audio(`/static/voz-${per}-${1 + Math.floor(Math.random() * 2)}.mp3`);
    const txt = {dia: 'Bom dia', tarde: 'Boa tarde', noite: 'Boa noite'}[per];
    const ticks = Array.from({length: 72}, (_, i) => { const a = i * 5 * Math.PI / 180, r1 = 252, r2 = i % 6 ? 244 : 232; return `<line x1="${300 + r1 * Math.cos(a)}" y1="${300 + r1 * Math.sin(a)}" x2="${300 + r2 * Math.cos(a)}" y2="${300 + r2 * Math.sin(a)}"/>`; }).join('');
    const el = document.createElement('div');
    el.className = 'intro';
    el.innerHTML = `<div class="scan"></div>
    <svg viewBox="0 0 600 600" aria-hidden="true">
      <defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      <g filter="url(#glow)">
      <g class="rg" id="i-ticks" stroke-width="2" opacity=".6">${ticks}</g>
      <circle class="rg" id="i-r1" cx="300" cy="300" r="272" stroke-width="1.5" stroke-dasharray="1710" stroke-dashoffset="1710" opacity=".55"/>
      <circle class="rg cs" id="i-r2" cx="300" cy="300" r="208" stroke-width="9" stroke-dasharray="210 60 90 60 300 70 130 387"/>
      <circle class="rg v" id="i-r3" cx="300" cy="300" r="182" stroke-width="2" stroke-dasharray="3 9" opacity=".8"/>
      <circle class="rg cs" id="i-r4" cx="300" cy="300" r="152" stroke-width="20" stroke-dasharray="52 18" opacity=".2"/>
      <circle class="rg b" id="i-r5" cx="300" cy="300" r="232" stroke-width="3" stroke-dasharray="40 520" opacity=".9"/>
      </g>
      <circle cx="300" cy="300" r="124" fill="rgba(90,255,139,.05)" stroke="rgba(90,255,139,.4)" stroke-width="1" id="i-core"/>
      <image href="/static/logo.svg" x="203" y="262" width="194" height="80" id="i-logo" opacity="0"/>
    </svg>
    <div class="tx" id="i-tx"><span id="i-boot">Iniciando sistemas</span><b id="i-hi">${txt}, Senhor.</b></div>
    <div class="pct" id="i-pct">0%</div>
    <button class="btn y start" hidden>Toque para iniciar</button>
    <button class="btn ghost pular">Pular</button>`;
    document.body.appendChild(el);
    gsap.set(el.querySelectorAll('.rg:not(.cs)'), {svgOrigin: '300 300'});
    const start = el.querySelector('.start'), pct = el.querySelector('#i-pct');
    let tl = null;
    const build = () => { tl = gsap.timeline({onComplete: fim});
    const cnt = {v: 0};
    tl.to(cnt, {v: 100, duration: 1.9, ease: 'power2.inOut', onUpdate: () => pct.textContent = Math.round(cnt.v) + '%'}, 0)
      .from('#i-ticks', {rotation: -90, opacity: 0, duration: 1.1, ease: 'power3.out'}, 0)
      .to('#i-r1', {strokeDashoffset: 0, duration: 1.5, ease: 'power2.inOut'}, 0)
      .from('#i-r2', {opacity: 0, duration: 1.4}, .15)
      .from('#i-r3', {rotation: -160, opacity: 0, duration: 1.2, ease: 'expo.out'}, .3)
      .from('#i-r4', {opacity: 0, duration: 1.2}, .35)
      .to('#i-r5', {rotation: 720, duration: 2.2, ease: 'power2.inOut'}, 0)
      .from('#i-core', {scale: 0, svgOrigin: '300 300', duration: .7, ease: 'back.out(2)'}, .8)
      .to('#i-logo', {opacity: 1, duration: .4}, 1.3)
      .from('#i-logo', {scale: 1.5, svgOrigin: '300 300', duration: .8, ease: 'expo.out'}, 1.3)
      .to('#i-boot', {opacity: 0, duration: .3}, 1.85).to(pct, {opacity: 0, duration: .3}, 1.9)
      .fromTo('#i-hi', {opacity: 0, y: 8}, {opacity: 1, y: 0, duration: .6}, 2.0)
      .to('#i-ticks', {rotation: '+=30', duration: 3.6, ease: 'none'}, 1.4)
      .to(el, {opacity: 0, duration: .6, ease: 'power2.in'}, 5.1); };
    const go = () => { start.hidden = true; el.classList.add('play'); build(); tocar(voz).catch(() => {}); };
    /* tenta tocar sozinho; se o navegador bloquear, pede um toque */
    mus.volume = 0; mus.play().then(() => { mus.pause(); go(); }).catch(() => { start.hidden = false; gsap.from(start, {opacity: 0, y: 10, duration: .5}); gsap.to('#i-logo', {opacity: .9, duration: .6}); gsap.to('#i-r1', {strokeDashoffset: 0, duration: 1.2}); });
    start.onclick = e => { e.stopPropagation(); go(); };
    el.querySelector('.pular').onclick = e => { e.stopPropagation(); if (tl) tl.progress(1); else fim(); };
    function fim() { if (!el.isConnected) return; el.remove(); done(); }
  });
};
})();
