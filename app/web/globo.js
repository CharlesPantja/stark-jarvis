// O globo da conversa: uma esfera de partículas em canvas 2D que respira com a voz. Cada estado tem cor e ritmo
// (desligado, conectando, ouvindo, pensando, falando, erro); "trabalhando" acende o anel de quando o agente do chat
// está com um pedido. A amplitude vem do nível do microfone (ouvindo) ou do áudio do Jarvis (falando).
window.criarGlobo = function criarGlobo(canvas) {
  const ctx = canvas.getContext('2d');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const N = 1500, FAIXAS = 10;
  const pontos = [];
  for (let i = 0; i < N; i++) { // esfera de Fibonacci: pontos espalhados por igual
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963229728653;
    pontos.push({ x: Math.cos(th) * r, y, z: Math.sin(th) * r, f: Math.random() * Math.PI * 2 });
  }
  const anel = Array.from({ length: 160 }, (_, i) => ({ a: (i / 160) * Math.PI * 2, r: 1.32 + Math.random() * 0.16, v: 0.35 + Math.random() * 0.5, f: Math.random() * 6 }));
  const PALETA = {
    desligado: [118, 128, 152], conectando: [130, 150, 255], ouvindo: [94, 225, 255],
    pensando: [172, 124, 255], falando: [255, 190, 112], erro: [255, 112, 112],
  };
  let estado = 'desligado', trabalhando = false, nivelEntrada = () => 0, nivelSaida = () => 0;
  let cor = [...PALETA.desligado], amp = 0, rot = 0, brilhoAnel = 0, antes = performance.now(), w = 0, h = 0, dpr = 1;

  function medir() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const caixa = canvas.getBoundingClientRect();
    w = Math.max(1, caixa.width); h = Math.max(1, caixa.height);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  new ResizeObserver(medir).observe(canvas);
  medir();

  function alvo(t) {
    switch (estado) {
      case 'ouvindo': return 0.06 + Math.min(1, nivelEntrada() * 1.6);
      case 'falando': return 0.12 + Math.min(0.75, nivelSaida() * 1.6);
      case 'pensando': return 0.22 + 0.08 * Math.sin(t * 3.2);
      case 'conectando': return 0.12 + 0.1 * Math.sin(t * 5);
      case 'erro': return 0.05;
      default: return 0.025;
    }
  }
  const giro = () => ({ pensando: 0.75, falando: 0.32, ouvindo: 0.22, conectando: 0.5 }[estado] ?? 0.1) * (calmo ? 0.3 : 1);

  function quadro(agora) {
    requestAnimationFrame(quadro);
    if (document.hidden) return;
    const dt = Math.min(0.05, (agora - antes) / 1000); antes = agora;
    const t = agora / 1000;
    const destino = PALETA[estado] || PALETA.desligado;
    for (let i = 0; i < 3; i++) cor[i] += (destino[i] - cor[i]) * Math.min(1, dt * 4);
    amp += (alvo(t) * (calmo ? 0.5 : 1) - amp) * Math.min(1, dt * 9);
    rot += dt * (giro() + amp * 0.6);
    brilhoAnel += ((trabalhando ? 1 : 0) - brilhoAnel) * Math.min(1, dt * 3);

    const W = w * dpr, H = h * dpr, cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * 0.3;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);

    // brilho do miolo
    const [r, g, b] = cor.map(Math.round);
    const halo = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.7);
    halo.addColorStop(0, `rgba(${r},${g},${b},${0.16 + amp * 0.22})`);
    halo.addColorStop(0.55, `rgba(${r},${g},${b},${0.05 + amp * 0.06})`);
    halo.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = 'lighter';
    const cosR = Math.cos(rot), senR = Math.sin(rot), incl = 0.38, cosI = Math.cos(incl), senI = Math.sin(incl);
    const faixas = Array.from({ length: FAIXAS }, () => []);
    for (const p of pontos) {
      // gira em Y, inclina em X
      const x1 = p.x * cosR + p.z * senR, z1 = -p.x * senR + p.z * cosR;
      const y2 = p.y * cosI - z1 * senI, z2 = p.y * senI + z1 * cosI;
      // onda que deforma a superfície com a voz
      const onda = Math.sin(p.x * 3.1 + t * 1.9) * Math.cos(p.y * 3.7 - t * 1.4) * Math.sin(p.z * 2.9 + t * 1.1);
      const raio = R * (1 + amp * 0.36 * onda + 0.012 * Math.sin(t * 2 + p.f));
      const persp = 2.4 / (2.4 - z2);
      const sx = cx + x1 * raio * persp, sy = cy + y2 * raio * persp;
      const prof = (z2 + 1) / 2; // 0 = fundo, 1 = frente
      const tam = (0.7 + prof * 1.5 + amp * 0.8) * dpr;
      faixas[Math.min(FAIXAS - 1, Math.floor(prof * FAIXAS))].push(sx, sy, tam);
    }
    for (let f = 0; f < FAIXAS; f++) {
      const lista = faixas[f];
      if (!lista.length) continue;
      const alfa = 0.08 + (f / (FAIXAS - 1)) * (0.62 + amp * 0.3);
      ctx.fillStyle = `rgba(${Math.min(255, r + 40)},${Math.min(255, g + 40)},${Math.min(255, b + 40)},${alfa})`;
      ctx.beginPath();
      for (let i = 0; i < lista.length; i += 3) { const s = lista[i + 2]; ctx.rect(lista[i] - s / 2, lista[i + 1] - s / 2, s, s); }
      ctx.fill();
    }

    // o anel de quando o agente está trabalhando
    if (brilhoAnel > 0.01) {
      ctx.beginPath();
      for (const a of anel) {
        const ang = a.a + t * a.v * (calmo ? 0.3 : 1);
        const x = Math.cos(ang) * R * a.r, z = Math.sin(ang) * R * a.r;
        const y = z * 0.28 + Math.sin(t * 2 + a.f) * R * 0.02;
        const s = (1 + (z / (R * a.r) + 1) * 0.8) * dpr;
        ctx.rect(cx + x - s / 2, cy + y - s / 2, s, s);
      }
      ctx.fillStyle = `rgba(255,214,140,${0.55 * brilhoAnel})`;
      ctx.fill();
    }
  }
  requestAnimationFrame(quadro);

  return {
    estado(e) { estado = e; },
    trabalhando(b) { trabalhando = Boolean(b); },
    niveis(entrada, saida) { nivelEntrada = entrada || (() => 0); nivelSaida = saida || (() => 0); },
  };
};
