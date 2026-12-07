{
const $ = s => document.querySelector(s);
const V = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ARQ = /((?:~\/|\/home\/jarvis\/|(?:imagens|clientes|conteudo|propostas|relatorios|dados|marca)\/)[^\s`'"<>()]+?\.(png|jpe?g|webp|gif|svg|pdf|mp4|mov|webm|mp3|wav|m4a|html|md|txt|csv|xlsx|docx|pptx|zip|json))(?=[\s`'")<.,;:]|$)/gi;
const arqUrl = (p, b) => '/api/arquivo?p=' + encodeURIComponent(p) + (b ? '&baixar=1' : '');
const arquivos = s => { const vistos = new Set(), out = []; String(s ?? '').replace(ARQ, (m, p, e) => { if (vistos.has(p)) return; vistos.add(p); e = e.toLowerCase(); const nome = esc(p.split('/').pop());
  const prev = /png|jpe?g|webp|gif|svg/.test(e) ? `<a href="${arqUrl(p)}" target="_blank" rel="noopener"><img src="${arqUrl(p)}" alt="${nome}" loading="lazy"></a>` : /mp4|mov|webm/.test(e) ? `<video src="${arqUrl(p)}" controls playsinline preload="metadata"></video>` : /mp3|wav|m4a/.test(e) ? `<audio src="${arqUrl(p)}" controls preload="none"></audio>` : '';
  out.push(`<div class="arq">${prev}<div class="arq-b"><span>${nome}</span><a class="btn sm ghost" href="${arqUrl(p)}" target="_blank" rel="noopener">Abrir</a><a class="btn sm" href="${arqUrl(p, 1)}">Baixar</a></div></div>`); }); return out.join(''); };
const link = s => esc(s).replace(/https?:\/\/[^\s<)]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`) + arquivos(s);
const api = async (p, o = {}) => {
  const r = await fetch(p, {headers: o.body && !(o.body instanceof FormData) ? {'content-type': 'application/json'} : {}, credentials: 'same-origin', ...o,
    body: o.body && !(o.body instanceof FormData) ? JSON.stringify(o.body) : o.body});
  if (r.status === 401) { location.href = '/login'; throw new Error('login'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.detail || d.erro || 'Erro ' + r.status);
  return d;
};
const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 2600); };
const ago = t => { if (!t) return ''; const s = Date.now() / 1000 - t; return s < 60 ? 'agora' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' d'; };
const ST = {fila: ['na fila', 'var(--muted)'], iniciando: ['iniciando', 'var(--blue)'], rodando: ['rodando', 'var(--blue)'], ok: ['pronto', 'var(--green)'], erro: ['erro', 'var(--red)'], limite: ['limite', 'var(--gold2)'], parado: ['parado', 'var(--muted)'], cancelado: ['cancelado', 'var(--muted)'],
  novo: ['novo', 'var(--blue)'], gerando: ['gerando prévia', 'var(--gold2)'], previa: ['prévia pronta', 'var(--green)'], enviada: ['enviada', 'var(--violet)'], fechou: ['fechou', 'var(--green)'], recusou: ['recusou', 'var(--red)']};
const st = k => { const [t, c] = ST[k] || [k, 'var(--muted)']; return `<span class="st" style="--c:${c}">${esc(t)}</span>`; };
let S = {usage: {}, counts: {}, pending: [], jobs: []};

/* ---------- módulos e menu ---------- */
const IC = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  chats: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8"/>',
  prospeccao: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  previas: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 14h5"/>',
  clientes: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2 .8 3 3 3 6"/>',
  trafego: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  sites: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  mensagens: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  responder: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 5 5v5"/>',
  imagens: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  crm: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 11h6M9 14h4"/>',
  tarefas: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  aprovacoes: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.6 15 1.7 1.7 0 0 0 2 14H2a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 3.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
const svg = k => `<svg viewBox="0 0 24 24">${IC[k]}</svg>`;
const MODS = [
  ['chats', 'Chats', 'Converse com o Jarvis no Claude ou no ChatGPT', '#73ff90', () => [S.counts.threads, 'conversas']],
  ['prospeccao', 'Prospecção', 'Negócios por nicho e cidade para vender site', '#55e6de', () => [S.counts.prospects, 'na base']],
  ['previas', 'Prévias', 'Sites prontos com a mensagem para mandar', '#2fd182', () => [S.counts.previews, 'prontas']],
  ['crm', 'CRM', 'Mandar a primeira mensagem para prévias e prospecção', '#2fd182', () => [S.counts.previews || '', 'para mandar']],
  ['clientes', 'Clientes', 'Ficha e contexto de cada cliente', '#a78bfa', () => [S.counts.clients, 'clientes']],
  ['trafego', 'Tráfego', 'Pausar, subir e relatar campanhas', '#ff7a45'],
  ['sites', 'Sites', 'Velocidade, SEO e se está no ar', '#2fd182', () => [S.counts.sites, 'sites']],
  ['mensagens', 'Mensagens', 'O que chegou pelos formulários', '#ff6b6b', () => [S.counts.unread || '', 'novas']],
  ['responder', 'Responder', 'Mande o print e ele responde no seu jeito', '#73ff90'],
  ['imagens', 'Imagens', 'Gerar artes pelo ChatGPT', '#a78bfa'],
  ['tarefas', 'Tarefas', 'Histórico e fila do Jarvis', '#55e6de', () => [S.usage.running || '', 'rodando']],
  ['aprovacoes', 'Aprovações', 'Só os casos extremos', '#ff6b6b', () => [S.pending.length || '', 'esperando']],
  ['ajustes', 'Ajustes', 'Conectar as IAs, CRM e avisos no celular', '#a2b9b0'],
];
const MAIN = ['home', 'chats', 'crm', 'prospeccao', 'tarefas'];
const NAMES = {home: 'Início'}; MODS.forEach(m => NAMES[m[0]] = m[1]);
$('#nav').innerHTML = ['home', ...MODS.map(m => m[0])].map(k => `<a href="#${k}" data-k="${k}" class="${MAIN.includes(k) ? '' : 'extra'}">${svg(k)}<span>${NAMES[k]}</span>${k === 'aprovacoes' ? '<b class="n" id="bellN" hidden></b>' : ''}</a>`).join('');

/* ---------- topo ---------- */
const hora = t => { if (!t) return ''; const d = new Date(t * 1000), hoje = new Date(); return d.toDateString() === hoje.toDateString() ? 'renova às ' + d.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}) : 'renova ' + d.toLocaleDateString('pt-BR', {weekday: 'short', day: '2-digit'}).replace('.', ''); };
function meters() {
  const u = S.usage, ia = [['claude', 'Claude', 'var(--gold2)'], ['codex', 'ChatGPT', 'var(--blue)']];
  $('#meters').innerHTML = ia.map(([k, n, c]) => { const x = u[k] || {};
    if (!x.ok) return `<a class="meter off" href="#ajustes"><div><b>${n}</b><span>${x.erro ? esc(x.erro) : '...'}</span></div><small>Toque para conectar</small></a>`;
    return `<div class="meter"><div><b>${n}</b><span class="num">${x.h5.pct}%</span></div><i><b style="width:${Math.min(100, x.h5.pct)}%;background:${c}"></b></i><small>5 h · ${hora(x.h5.reset)}</small>
      <div style="margin-top:4px"><span>Semana</span><span class="num">${x.semana.pct}%</span></div><i><b style="width:${Math.min(100, x.semana.pct)}%;background:${c};opacity:.6"></b></i><small>${hora(x.semana.reset)}</small></div>`; }).join('');
  const b = $('#bellN'); if (b) { b.textContent = S.pending.length; b.hidden = !S.pending.length; }
}
async function refresh() { try { S = await api('/api/state'); meters(); } catch (e) {} }
setInterval(refresh, 8000);

/* ---------- roteamento ---------- */
const R = {};
function go(k, arg) {
  k = R[k] ? k : 'home';
  if (location.hash.slice(1).split('-')[0] !== k) history.replaceState(null, '', '#' + k);
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('on', a.dataset.k === k));
  stopPoll();
  V.innerHTML = '';
  R[k](arg);
  window.scrollTo(0, 0);
  if (window.gsap) gsap.from(V.querySelectorAll('.top,.sec,.card,.mod,.lead'), {y: 10, opacity: 0, duration: .4, stagger: .025, ease: 'power2.out', clearProps: 'all'});
}
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go, g.dataset.arg); } const n = e.target.closest('[data-novo]'); if (n) { e.preventDefault(); thread = null; go('chats', 'novo'); } });
window.addEventListener('hashchange', () => { const [k, a] = location.hash.slice(1).split('-'); go(k, a); });
let poll = null; const stopPoll = () => { clearInterval(poll); poll = null; };

/* ---------- início ---------- */
R.home = () => {
  const h = new Date().getHours(), oi = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const run = S.jobs.filter(j => ['rodando', 'fila', 'iniciando'].includes(j.status));
  V.innerHTML = `<div class="top"><div><h1>${oi}, <em>${esc(S.dono || 'Senhor')}</em></h1><p class="sub">${run.length ? run.length + ' tarefa(s) em andamento.' : 'Nada rodando agora.'} ${S.pending.length ? `<a href="#aprovacoes">${S.pending.length} aprovação(ões) esperando você.</a>` : ''}</p></div>
    <div class="row" style="flex:0 0 auto"><button class="btn" data-aovivo="1">Falar com o Jarvis</button><a class="btn y" href="#chats" data-novo="1">Novo chat</a></div></div>
  <div class="mods">${MODS.map(([k, n, d, c, cnt]) => { const [v, l] = cnt ? cnt() : ['', '']; return `<a class="mod" href="#${k}" style="--c:${c}"><span class="ic">${svg(k)}</span>${v !== '' && v != null && v !== 0 ? `<span class="cnt">${esc(v)}<small>${l}</small></span>` : ''}<div><b>${n}</b><br><span>${d}</span></div></a>`; }).join('')}</div>
  <div class="sec"><h2 style="margin:0">Últimas tarefas</h2><a class="btn sm" href="#tarefas">Ver todas</a></div>
  ${jobsTable(S.jobs.slice(0, 6))}`;
};
const jobsTable = js => js.length ? `<div class="card scroll"><table><thead><tr><th>Tarefa</th><th>Status</th><th>Motor</th><th class="n">Quando</th></tr></thead><tbody>${js.map(j => `<tr class="click" data-go="chats" data-arg="${j.thread || j.id}"><td>${esc(j.title)}${j.client ? ` <span class="tag">${esc(j.client)}</span>` : ''}</td><td>${st(j.status)}</td><td>${esc(j.engine)}</td><td class="n num">${ago(j.created)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nenhuma tarefa ainda. Comece por um chat.</div>';

/* ---------- chats ---------- */
let thread = null;
R.comando = a => go('chats', a);
R.chats = async arg => {
  if (arg === 'novo') { thread = null; arg = null; }
  else if (arg) thread = +arg;
  const [cls, ths] = await Promise.all([api('/api/clients').catch(() => []), api('/api/threads').catch(() => [])]);
  V.innerHTML = `<div class="chatwrap${!thread && !arg && innerWidth < 900 && ths.length ? ' list' : ''}" id="cw">
  <div class="card convs"><button class="btn y" id="novo">Novo chat</button><input id="busca" placeholder="Buscar" style="min-height:38px">
    <div class="list" id="tl">${ths.map(t => `<button class="conv${t.id === thread ? ' on' : ''}" data-t="${t.id}"><span>${esc(t.title)}</span></button>`).join('') || '<p class="sub" style="padding:8px">Nenhuma conversa ainda.</p>'}</div></div>
  <div class="card pane"><div class="head"><button class="btn sm ghost" id="voltar" aria-label="Conversas">${svg('chats')}</button><h3 id="ttl">${esc(ths.find(t => t.id === thread)?.title || 'Novo chat')}</h3>
    ${thread ? '<button class="btn sm ghost" id="mais" aria-label="Opções">...</button>' : ''}</div>
    <div class="chat" id="chat">${thread ? '' : `<div class="hello"><img src="/static/logo.svg" alt=""><h2>Em que posso ajudar?</h2><div class="sugs">${QUICK.slice(0, 3).map((p, i) => `<button class="sug" data-q="${i}">${esc(p[0])}</button>`).join('')}</div></div>`}</div>
    <form class="composer2" id="ask"><div class="opts"><button type="button" class="pill" id="engB"></button><select id="cli" class="pill" aria-label="Cliente"><option value="">Sem cliente</option>${cls.map(c => `<option>${esc(c.name)}</option>`).join('')}</select><span id="jinfo"></span></div>
    <div class="anx" id="anx"></div><div class="inbox"><button type="button" class="clip" id="clip" aria-label="Anexar arquivos" title="Anexar criativos, prints ou PDFs"><svg viewBox="0 0 24 24"><path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7-7l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/></svg></button><input type="file" id="fin" multiple hidden><textarea id="pedido" rows="1" placeholder="Mensagem para o Jarvis"></textarea><button class="send" aria-label="Enviar"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div></form></div></div>`;
  let eng = localStorage.getItem('jv-eng2') || 'auto';
  const engShow = () => { $('#engB').textContent = {auto: 'Auto', codex: 'ChatGPT', claude: 'Claude'}[eng]; $('#engB').dataset.e = eng; $('#engB').title = 'Auto: trabalho no Claude; dúvidas gerais e imagens no ChatGPT. Escreva \"usa o ChatGPT\" ou \"usa o Claude\" pra forçar'; };
  engShow(); $('#engB').onclick = () => { eng = {auto: 'claude', claude: 'codex', codex: 'auto'}[eng]; try { localStorage.setItem('jv-eng2', eng); } catch (e) {} engShow(); };
  const ta = $('#pedido'), grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(200, ta.scrollHeight) + 'px'; };
  ta.oninput = grow;
  let anexos = [];
  const drawAnx = () => { $('#anx').innerHTML = anexos.map((a, i) => `<span class="chip">${a.up ? '' : 'enviando '}${esc(a.nome)}<button type="button" data-rx="${i}" aria-label="Tirar">x</button></span>`).join(''); };
  const subir = async files => {
    files = [...files]; if (!files.length) return;
    const fd = new FormData(); files.forEach(f => fd.append('files', f));
    const novos = files.map(f => ({nome: f.name})); anexos.push(...novos); drawAnx();
    try {
      const r = await fetch('/api/anexos', {method: 'POST', body: fd, credentials: 'same-origin'}); const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Falhou');
      d.forEach((x, i) => Object.assign(novos[i], {path: x.path, up: true}));
    } catch (e) { anexos = anexos.filter(a => !novos.includes(a)); alert('Não subiu: ' + e.message); }
    drawAnx();
  };
  $('#clip').onclick = () => $('#fin').click();
  $('#fin').onchange = e => { subir(e.target.files); e.target.value = ''; };
  $('#anx').onclick = e => { const b = e.target.closest('[data-rx]'); if (b) { anexos.splice(+b.dataset.rx, 1); drawAnx(); } };
  ta.addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); subir(fs); } });
  const pane = $('#ask').closest('.pane');
  pane.addEventListener('dragover', e => { e.preventDefault(); pane.classList.add('drop'); });
  pane.addEventListener('dragleave', e => { if (!pane.contains(e.relatedTarget)) pane.classList.remove('drop'); });
  pane.addEventListener('drop', e => { e.preventDefault(); pane.classList.remove('drop'); subir(e.dataTransfer.files); });
  $('#novo').onclick = () => { thread = null; history.replaceState(null, '', '#chats'); R.chats('novo'); };
  $('#voltar').onclick = () => $('#cw').classList.add('list');
  $('#tl').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { stopPoll(); R.chats(b.dataset.t); } };
  $('#busca').oninput = e => { const v = e.target.value.toLowerCase(); $('#tl').querySelectorAll('.conv').forEach(c => c.hidden = !c.textContent.toLowerCase().includes(v)); };
  $('#mais') && ($('#mais').onclick = async () => {
    const o = prompt('Digite um novo nome para renomear, ou APAGAR para tirar da lista', $('#ttl').textContent); if (!o) return;
    if (o.trim().toUpperCase() === 'APAGAR') { await api(`/api/threads/${thread}/hide`, {method: 'POST'}); thread = null; return R.chats('novo'); }
    await api(`/api/threads/${thread}/rename`, {method: 'POST', body: {title: o}}); R.chats(thread); });
  V.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { ta.value = QUICK[b.dataset.q][1]; grow(); ta.focus(); });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && innerWidth > 900) { e.preventDefault(); $('#ask').requestSubmit(); } });
  $('#ask').onsubmit = async e => {
    e.preventDefault();
    if (anexos.some(a => !a.up)) return alert('Espere os arquivos terminarem de subir.');
    let p = ta.value.trim(); if (!p && !anexos.length) return;
    if (anexos.length) p = (p || 'Veja os arquivos anexados.') + '\n\nArquivos anexados (já estão no servidor):\n' + anexos.map(a => '- ' + a.path).join('\n');
    anexos = []; drawAnx();
    const kind = /campanha|anuncio|anúncio|conjunto|orçamento|pausa/i.test(p) ? 'campanha' : /relat[oó]rio/i.test(p) ? 'relatorio' : /pr[eé]via|site/i.test(p) ? 'previa' : 'chat';
    const r = await api('/api/jobs', {method: 'POST', body: {prompt: p, engine: eng, client: $('#cli').value || null, kind, thread}});
    ta.value = ''; grow();
    if (!thread) { thread = r.id; history.replaceState(null, '', '#chats'); return R.chats(thread); }
    openJob(r.id);
  };
  if (thread) {
    const t = await api('/api/threads/' + thread).catch(() => []);
    if (!t.length) return;
    eng = t[t.length - 1].engine; engShow(); if (t[0].client) $('#cli').value = t[0].client;
    $('#chat').innerHTML = t.slice(0, -1).map(j => bubble(j)).join(''); openJob(t[t.length - 1].id);
  }
};
const bubble = j => `<div class="msg me">${esc(j.prompt.split('\n\n').pop().slice(0, 1500))}</div>${j.result ? `<div class="msg">${link(j.result)}</div>` : ''}`;
async function estBox() {}
function openJob(id) {
  const chat = $('#chat'); let last = 0, shown = false, passos = 0;
  const box = document.createElement('div'); chat.appendChild(box);
  const tick = async () => {
    const d = await api(`/api/jobs/${id}?after=${last}`).catch(() => null); if (!d || !$('#chat')) return;
    const j = d.job;
    if (!shown) { box.insertAdjacentHTML('beforeend', `<div class="msg me">${esc(j.prompt.split('\n\n').pop().slice(0, 1500))}</div><details class="work" hidden><summary></summary><div class="steps"></div></details><div class="live"></div>`); shown = true; }
    const live = box.querySelector('.live'), work = box.querySelector('.work');
    d.log.forEach(l => { last = l.id;
      if (l.kind === 'texto') live.insertAdjacentHTML('beforeend', `<div class="msg">${link(l.text)}</div>`);
      else { passos++; work.hidden = false; work.querySelector('.steps').insertAdjacentHTML('beforeend', `<div class="tool">${esc(l.text.slice(0, 200))}</div>`); work.querySelector('summary').textContent = passos + (passos > 1 ? ' passos' : ' passo') + ' · ' + l.text.split(':')[0]; } });
    box.querySelector('.typing')?.remove();
    const done = !['fila', 'iniciando', 'rodando'].includes(j.status);
    if (!done) live.insertAdjacentHTML('afterend', `<div class="typing"><i></i><i></i><i></i><span>${j.status === 'fila' ? 'na fila' : 'trabalhando'}</span></div>`);
    chat.scrollTop = chat.scrollHeight;
    $('#jinfo').innerHTML = `${done && j.status !== 'ok' ? st(j.status) : ''}${done ? '' : `<button type="button" class="pill r" id="stop">Parar</button>`}${j.engine === 'claude' && ['erro', 'limite', 'parado'].includes(j.status) ? `<button type="button" class="pill" id="cdx">Continuar no ChatGPT</button>` : ''}`;
    $('#stop') && ($('#stop').onclick = () => api(`/api/jobs/${id}/stop`, {method: 'POST'}));
    $('#cdx') && ($('#cdx').onclick = async () => { const r = await api(`/api/jobs/${id}/codex`, {method: 'POST'}); toast('O ChatGPT assumiu.'); stopPoll(); openJob(r.id); });
    if (done) { stopPoll(); refresh(); }
  };
  stopPoll(); tick(); poll = setInterval(tick, 2000);
}
const QUICK = [
  ['Resumo do meu dia', 'Me dá um resumo do que tenho pra hoje e do que ficou pendente nas últimas tarefas.', 'chat'],
  ['Relatório mensal de cliente', 'Gera o relatório mensal do cliente ___ do mês passado e me manda o link.', 'relatorio'],
  ['Como estão minhas campanhas hoje', 'Me dá um resumo de hoje das campanhas ativas: gasto, resultados e o que está ruim.', 'campanha'],
];

/* ---------- prospecção ---------- */
let pfilter = '';
R.prospeccao = async () => {
  const ps = await api('/api/prospects').catch(() => []);
  const niches = [...new Set(ps.map(p => p.niche).filter(Boolean))];
  V.innerHTML = `<div class="top"><div><h1>Prospecção</h1><p class="sub">Negócios que fazem sentido para vender site. O painel monta a prévia e te entrega link, mensagem e preço.</p></div></div>
  <div class="card"><h2>Nova busca</h2><form id="busca" class="row"><input id="bn" placeholder="Nicho (ex.: oficina mecânica)" required><input id="bc" placeholder="Cidade (ex.: Goiânia-GO)" required><select id="bq"><option>10</option><option selected>15</option><option>20</option></select><button class="btn y" style="flex:0 0 auto">Buscar</button></form></div>
  <div class="sec"><div class="chips">${['', ...niches].map(n => `<button class="chip${n === pfilter ? ' on' : ''}" data-n="${esc(n)}">${esc(n || 'Todos')}</button>`).join('')}</div>
  <button class="btn sm" id="addp">Adicionar manual</button></div>
  <div class="grid" id="leads"></div>`;
  const draw = () => {
    const list = ps.filter(p => !pfilter || p.niche === pfilter);
    $('#leads').innerHTML = list.length ? list.map(lead).join('') : '<div class="empty">Nenhum negócio ainda. Faça uma busca acima.</div>';
  };
  draw();
  V.querySelectorAll('.chip').forEach(c => c.onclick = () => { pfilter = c.dataset.n; V.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === c)); draw(); });
  $('#busca').onsubmit = async e => { e.preventDefault(); await api('/api/prospects/search', {method: 'POST', body: {niche: $('#bn').value, city: $('#bc').value, qty: $('#bq').value}}); toast('Buscando. Te aviso no celular quando terminar.'); go('tarefas'); };
  $('#addp').onclick = () => { const n = prompt('Nome do negócio'); if (!n) return; const ig = prompt('Instagram (@)') || ''; const c = prompt('Cidade') || ''; const ni = prompt('Nicho') || ''; api('/api/prospects', {method: 'POST', body: {name: n, instagram: ig, city: c, niche: ni}}).then(() => go('prospeccao')); };
  V.addEventListener('click', async e => {
    const s = e.target.closest('[data-sell]');
    if (s) { if (!confirm('Gerar a prévia completa para este negócio?')) return; s.disabled = true; const r = await api(`/api/prospects/${s.dataset.sell}/sell`, {method: 'POST'}); toast('Gerando a prévia.'); go('chats', r.id); }
    const m = e.target.closest('[data-mark]');
    if (m) { await api(`/api/prospects/${m.dataset.id}/status`, {method: 'POST', body: {status: m.dataset.mark}}); go('prospeccao'); }
  });
};
const COLORS = ['#73ff90', '#a78bfa', '#55e6de', '#ff7a45', '#2fd182'];
const lead = p => `<div class="card lead"><div class="av" style="background:${COLORS[p.id % 5]}">${esc((p.name || '?')[0])}</div>
  <div><h3>${esc(p.name)}</h3><div class="meta">${p.city ? `<span>${esc(p.city)}</span>` : ''}${p.rating ? `<span class="num">${esc(p.rating)} (${esc(p.reviews || 0)})</span>` : ''}${p.followers ? `<span>${Number(p.followers).toLocaleString('pt-BR')} seguidores</span>` : ''}${p.phone ? `<span class="num">${esc(p.phone)}</span>` : ''}</div>
  <div class="meta">${p.niche ? `<span class="tag">${esc(p.niche)}</span>` : ''}${st(p.status)}${p.why ? `<span>${esc(p.why)}</span>` : ''}</div></div>
  <div class="score">${esc(p.score ?? '')}<small>chance</small></div>
  <div class="acts">${p.status === 'novo' ? `<button class="btn y sm" data-sell="${p.id}">Quero vender site</button>` : ''}${p.status === 'previa' ? `<button class="btn y sm" data-go="previas">Ver prévia</button>` : ''}
  ${p.instagram ? `<a class="btn sm" target="_blank" rel="noopener" href="https://instagram.com/${esc(String(p.instagram).replace('@', ''))}">Instagram</a>` : ''}
  <a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/${encodeURIComponent((p.name || '') + ' ' + (p.city || ''))}">Google</a>
  <button class="btn sm" data-mark="enviada" data-id="${p.id}">Enviei</button><button class="btn sm" data-mark="fechou" data-id="${p.id}">Fechou</button><button class="btn sm r" data-mark="recusou" data-id="${p.id}">Recusou</button></div></div>`;

/* ---------- prévias ---------- */
R.previas = async () => {
  const ps = (await api('/api/prospects').catch(() => [])).filter(p => p.preview);
  V.innerHTML = `<div class="top"><div><h1>Prévias</h1><p class="sub">Prévias geradas, com a mensagem pronta para você mandar.</p></div><button class="btn" data-go="prospeccao">Gerar outra</button></div>
  <div class="grid auto">${ps.length ? ps.map(p => { const v = JSON.parse(p.preview || '{}'); return `<div class="card"><div class="row" style="justify-content:space-between"><div style="flex:1">${marca(p.name)}</div>${st(p.status)}</div>
    ${v.url ? `<p><a class="btn y sm" href="${esc(v.url)}" target="_blank" rel="noopener">Abrir prévia</a></p>` : ''}<p class="sub">${esc(v.preco || '')}</p>
    <details><summary>Mensagem de WhatsApp</summary><pre>${esc(v.mensagem_whatsapp || '')}</pre><button class="btn sm" data-copy="${esc(v.mensagem_whatsapp || '')}">Copiar</button></details>
    <details><summary>Mensagem de direct</summary><pre>${esc(v.mensagem_direct || '')}</pre></details>${v.faltou ? `<p class="sub">Faltou: ${esc(v.faltou)}</p>` : ''}</div>`; }).join('') : '<div class="empty">Nenhuma prévia ainda. Na Prospecção, toque em "Quero vender site".</div>'}</div>`;
};
document.addEventListener('click', e => { const c = e.target.closest('[data-copy]'); if (c) navigator.clipboard.writeText(c.dataset.copy).then(() => toast('Copiado'), () => toast('Selecione e copie')); });

/* ---------- logos ---------- */
const logoUrl = n => '/api/logo?n=' + encodeURIComponent(n);
const marca = (n, tem) => `<div class="marca">${tem !== false ? `<img src="${logoUrl(n)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<b>${esc(n)}</b></div>`;

/* ---------- clientes ---------- */
R.clientes = async () => {
  const cs = await api('/api/clients').catch(() => []);
  V.innerHTML = `<div class="top"><div><h1>Clientes</h1><p class="sub">Contexto de cada cliente. Se um cliente de site quiser tráfego depois, já está tudo aqui.</p></div><button class="btn y" id="onb">Novo cliente (onboarding)</button></div>
  <div class="grid auto">${cs.length ? cs.map(c => `<div class="card cli${c.logo ? ' com-logo' : ''}"><div class="cli-top">${c.logo ? `<div class="cli-logo"><img src="${logoUrl(c.name)}" alt="Logo ${esc(c.name)}" loading="lazy" onerror="this.parentNode.remove()"></div>` : ''}<div class="cli-n"><h3>${esc(c.name)}</h3>${c.owner ? `<span class="tag">${esc(c.owner)}</span>` : ''}</div></div>
    ${c.services ? `<p class="sub">${esc(c.services)}</p>` : ''}
    <div class="row cli-acts"><button class="btn sm" data-ficha="${esc(c.name)}">Ficha</button><button class="btn sm y" data-pedir="${esc(c.name)}">Pedir algo</button><label class="btn sm ghost" title="Trocar logo">Logo<input type="file" accept="image/*" hidden data-logo="${esc(c.name)}"></label></div></div>`).join('') : '<div class="empty">Nenhum cliente. Use "Novo cliente".</div>'}</div><div id="ficha"></div>`;
  $('#onb').onclick = async () => {
    const n = prompt('Nome do cliente'); if (!n) return; const own = '';
    const ig = prompt('Instagram, site ou Google (opcional)') || '';
    await api('/api/clients', {method: 'POST', body: {name: n, owner: own, folder: 'clientes/' + slug(n), services: '', status: 'onboarding'}});
    const r = await api('/api/jobs', {method: 'POST', body: {kind: 'chat', client: n, prompt: `Faça o onboarding do cliente ${n}. Referências: ${ig}. Sem perguntas (use a skill de onboarding, se houver): grave contexto, persona e mercado na pasta do cliente e faça commit no repositório certo.`}});
    go('chats', r.id);
  };
  V.addEventListener('change', async e => { const i = e.target.closest('[data-logo]'); if (!i || !i.files[0]) return; const fd = new FormData(); fd.append('n', i.dataset.logo); fd.append('file', i.files[0]); await api('/api/logo', {method: 'POST', body: fd}); toast('Logo trocada'); go('clientes'); });
  V.addEventListener('click', async e => {
    const f = e.target.closest('[data-ficha]');
    if (f) { const fs = await api('/api/clients/' + encodeURIComponent(f.dataset.ficha) + '/files'); $('#ficha').innerHTML = `<div class="sec"><h2 style="margin:0">${esc(f.dataset.ficha)}</h2></div>${fs.length ? fs.map(x => `<details class="card" style="margin-bottom:10px"><summary>${esc(x.path)}</summary><pre>${esc(x.text)}</pre></details>`).join('') : '<div class="empty">Sem arquivos de contexto ainda.</div>'}`; $('#ficha').scrollIntoView({behavior: 'smooth'}); }
    const p = e.target.closest('[data-pedir]');
    if (p) { thread = null; go('chats', 'novo'); setTimeout(() => { $('#cli').value = p.dataset.pedir; $('#pedido').focus(); }, 300); }
  });
};
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---------- tráfego ---------- */
const TRAF = [
  ['Pausar campanha ou anúncio', 'Pausa ___ na conta do cliente ___.', 'campanha'],
    ['Resumo do dia', 'Resumo de hoje de todas as campanhas ativas dos meus clientes: gasto, resultado, custo por resultado e alertas.', 'campanha'],
  ['Relatório mensal de cliente', 'Gera o relatório mensal do cliente ___ do mês passado (HTML + PDF) e me passa o link.', 'relatorio'],
  ['Auditar conta do Google Ads', 'Audita a conta do Google Ads do cliente ___ e me entrega o plano de correção, sem alterar nada.', 'relatorio'],
  ['Criar campanha de tráfego pro perfil', 'Cria campanha de tráfego pro perfil do Instagram do cliente ___ com o vídeo ___. Deixa pausada.', 'campanha'],
];
R.trafego = () => {
  V.innerHTML = `<div class="top"><div><h1>Tráfego</h1><p class="sub">Toque num atalho, complete os espaços e mande. Ativar campanha ou mexer em orçamento alto sempre pede sua aprovação.</p></div></div>
  <div class="grid auto">${TRAF.map((t, i) => `<button class="card preset" style="--c:#ff5c9a" data-t="${i}"><h3>${esc(t[0])}</h3><p class="sub" style="font-size:13px">${esc(t[1])}</p></button>`).join('')}</div>`;
  V.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { thread = null; go('chats', 'novo'); setTimeout(() => { const t = TRAF[b.dataset.t]; $('#pedido').value = t[1]; $('#pedido').focus(); }, 300); });
};

/* ---------- sites ---------- */
R.sites = async () => {
  const ss = await api('/api/sites').catch(() => []);
  const col = v => v == null ? 'var(--muted)' : v >= 90 ? 'var(--green)' : v >= 70 ? 'var(--gold2)' : 'var(--red)';
  V.innerHTML = `<div class="top"><div><h1>Sites</h1><p class="sub">Medido todo dia pelo PageSpeed (celular). Se um site cair, você recebe aviso.</p></div><div class="row" style="flex:0 0 auto"><button class="btn" id="add">Adicionar</button><button class="btn y" id="chk">Medir agora</button></div></div>
  <div class="card scroll"><table><thead><tr><th>Site</th><th>Status</th><th class="n">Velocidade</th><th class="n">SEO</th><th class="n">Mensagens 7 d</th><th class="n">Medido</th></tr></thead><tbody>${ss.map(s => `<tr><td><a href="https://${esc(s.url)}" target="_blank" rel="noopener" style="color:var(--text)">${esc(s.url)}</a></td><td><span class="st" style="--c:${s.status >= 200 && s.status < 400 ? 'var(--green)' : s.status ? 'var(--red)' : 'var(--muted)'}">${s.status >= 200 && s.status < 400 ? 'no ar' : s.status ? 'erro ' + s.status : 'sem medida'}</span></td><td class="n num" style="color:${col(s.perf)}">${s.perf ?? '-'}</td><td class="n num" style="color:${col(s.seo)}">${s.seo ?? '-'}</td><td class="n num">${s.msgs}</td><td class="n num">${ago(s.checked)}</td></tr>`).join('') || '<tr><td colspan="6" class="sub">Nenhum site.</td></tr>'}</tbody></table></div>
  <div class="card" style="margin-top:16px"><h2>Receber mensagens do formulário de um site</h2><p class="sub">No formulário do site, envie um POST para <span class="num">${esc(location.origin)}/f/NOME-DO-SITE</span> com os campos nome, contato e mensagem. Cada mensagem chega em Mensagens e no seu celular. Peça ao Jarvis: "liga o formulário do site X no Jarvis".</p></div>`;
  $('#chk').onclick = async () => { await api('/api/sites/check', {method: 'POST'}); toast('Medindo. Leva alguns minutos.'); };
  $('#add').onclick = async () => { const u = prompt('Domínio do site (ex.: grrevisao.com.br)'); if (u) { await api('/api/sites', {method: 'POST', body: {url: u}}); go('sites'); } };
};

/* ---------- mensagens ---------- */
R.mensagens = async () => {
  const ms = await api('/api/messages').catch(() => []);
  V.innerHTML = `<div class="top"><div><h1>Mensagens</h1><p class="sub">O que chegou pelos formulários dos sites.</p></div></div>
  <div class="grid">${ms.length ? ms.map(m => `<div class="card" style="${m.read ? 'opacity:.65' : 'border-color:var(--gold2)'}"><div class="row" style="justify-content:space-between"><h3 style="flex:1">${esc(m.name || 'Sem nome')} <span class="tag">${esc(m.site)}</span></h3><span class="num">${ago(m.created)}</span></div><p style="white-space:pre-wrap">${esc(m.body)}</p><div class="row"><span class="num" style="flex:1">${esc(m.contact)}</span>${m.read ? '' : `<button class="btn sm" data-read="${m.id}">Marcar como lida</button>`}</div></div>`).join('') : '<div class="empty">Nenhuma mensagem ainda.</div>'}</div>`;
  V.querySelectorAll('[data-read]').forEach(b => b.onclick = async () => { await api(`/api/messages/${b.dataset.read}/read`, {method: 'POST'}); go('mensagens'); });
};

/* ---------- responder ---------- */
R.responder = async () => {
  const cls = await api('/api/clients').catch(() => []);
  V.innerHTML = `<div class="top"><div><h1>Responder cliente</h1><p class="sub">Mande o print da conversa. Ele lê, entende o contexto e sugere respostas no seu jeito.</p></div></div>
  <div class="grid g2"><form class="card" id="rf"><label class="drop" id="drop" for="file"><span>Solte o print aqui<br>ou toque para escolher</span></label><input type="file" id="file" accept="image/*" hidden>
    <label class="f">Cliente<select id="rc"><option value="">Não sei / outro</option>${cls.map(c => `<option>${esc(c.name)}</option>`).join('')}</select></label>
    <label class="f">Contexto extra (opcional)<input id="rx" placeholder="Ex.: já mandei a proposta de R$ 750 ontem"></label><button class="btn y" style="width:100%">Sugerir respostas</button></form>
  <div class="card"><h2>Ensinar seu jeito</h2><p class="sub">Cole aqui mensagens reais suas. Quanto mais exemplos, mais parecido fica.</p><textarea id="sty" placeholder="Opa, líder! Tranquilo, às 14h te chamo."></textarea><button class="btn" id="sbtn" style="margin-top:10px">Salvar exemplos</button></div></div>`;
  let file = null; const show = f => { file = f; const u = URL.createObjectURL(f); $('#drop').innerHTML = `<img src="${u}" alt="Print">`; };
  $('#file').onchange = e => e.target.files[0] && show(e.target.files[0]);
  $('#drop').ondragover = e => e.preventDefault(); $('#drop').ondrop = e => { e.preventDefault(); e.dataTransfer.files[0] && show(e.dataTransfer.files[0]); };
  document.onpaste = e => { const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image')); if (it && $('#drop')) show(it.getAsFile()); };
  $('#rf').onsubmit = async e => { e.preventDefault(); if (!file) return toast('Mande o print primeiro'); const fd = new FormData(); fd.append('file', file); fd.append('contexto', $('#rx').value); fd.append('client', $('#rc').value); const r = await api('/api/reply', {method: 'POST', body: fd}); thread = null; go('chats', r.id); };
  $('#sbtn').onclick = async () => { if (!$('#sty').value.trim()) return; await api('/api/style', {method: 'POST', body: {text: $('#sty').value}}); $('#sty').value = ''; toast('Exemplos salvos'); };
};

/* ---------- imagens ---------- */
R.imagens = () => {
  V.innerHTML = `<div class="top"><div><h1>Imagens</h1><p class="sub">Descreva a arte. O Codex gera com o gerador de imagens do ChatGPT e salva na pasta do cliente.</p></div></div>
  <form class="card" id="imf"><label class="f">O que gerar<textarea id="ip" placeholder="Arte 1080x1350 para o feed da GR Revisão: carro no elevador, luz de oficina à noite, espaço para título em cima."></textarea></label>
  <div class="row"><select id="ifmt"><option>1080x1350 (feed)</option><option>1080x1920 (story)</option><option>1200x630 (site)</option><option>1024x1024</option></select><button class="btn y" style="flex:0 0 auto">Gerar</button></div></form>`;
  $('#imf').onsubmit = async e => { e.preventDefault(); const r = await api('/api/jobs', {method: 'POST', body: {kind: 'imagem', engine: 'codex', title: 'Imagem: ' + $('#ip').value.slice(0, 60), prompt: `Gere uma imagem com a ferramenta de geração de imagens: ${$('#ip').value}. Formato ${$('#ifmt').value}. Salve em ~/trabalho/imagens/ (ou na pasta do cliente, se citado) com nome kebab-case e me diga o caminho.`}}); thread = null; go('chats', r.id); };
};

/* ---------- CRM ---------- */
let cfiltro = 'mandar', cSel = null;
R.crm = async () => {
  const d = await api('/api/crm').catch(() => ({leads: [], crm: false}));
  const grupos = {mandar: l => ['previa', 'novo'].includes(l.status), enviadas: l => l.status === 'enviada', fechou: l => l.status === 'fechou'};
  V.innerHTML = `<div class="top"><div><h1>CRM</h1><p class="sub">Escolha a pessoa, confira a mensagem e mande pelo WhatsApp do seu CRM. A conversa continua lá.</p></div></div>
  ${d.crm ? '' : '<div class="card" style="margin-bottom:14px;border-color:var(--gold2)"><b>Falta ligar o seu CRM.</b> <a href="#ajustes">Abrir Ajustes</a>. Enquanto isso, use Copiar ou Abrir no WhatsApp.</div>'}
  <div class="chips" style="margin-bottom:14px">${[['mandar', 'Para mandar'], ['enviadas', 'Enviadas'], ['fechou', 'Fecharam']].map(([k, n]) => `<button class="chip${k === cfiltro ? ' on' : ''}" data-f="${k}">${n} <span class="num">${d.leads.filter(grupos[k]).length}</span></button>`).join('')}</div>
  <div class="crm"><div class="card crm-list" id="cl"></div><div class="card crm-ed" id="ced"></div></div>`;
  const lista = () => d.leads.filter(grupos[cfiltro]);
  const drawList = () => { const ls = lista();
    $('#cl').innerHTML = ls.length ? ls.map(l => `<button class="crm-it${l.id === cSel ? ' on' : ''}" data-id="${l.id}">${marca(l.name)}<span class="sub">${esc([l.niche, l.city].filter(Boolean).join(' · '))}</span>${st(l.status)}</button>`).join('') : '<div class="empty">Ninguém aqui. Gere prévias na Prospecção.</div>';
    if (!ls.find(l => l.id === cSel)) cSel = ls[0]?.id ?? null; drawEd(); };
  const drawEd = () => { const l = d.leads.find(x => x.id === cSel); const ed = $('#ced');
    if (!l) { ed.innerHTML = '<div class="empty">Escolha alguém na lista.</div>'; return; }
    ed.innerHTML = `<div class="row" style="justify-content:space-between;align-items:flex-start"><div style="flex:1">${marca(l.name)}<p class="sub">${esc(l.why || '')}</p></div><button class="btn sm ghost" id="cvolta">Voltar</button></div>
      <div class="row" style="margin:10px 0">${l.url ? `<a class="btn sm" href="${esc(l.url)}" target="_blank" rel="noopener">Ver prévia</a>` : ''}${l.instagram ? `<a class="btn sm" target="_blank" rel="noopener" href="https://instagram.com/${esc(String(l.instagram).replace('@', ''))}">Instagram</a>` : ''}</div>
      <label class="f">WhatsApp<input id="ctel" inputmode="tel" value="${esc(l.phone || '')}" placeholder="(63) 99999-9999"></label>
      <label class="f">Mensagem<textarea id="cmsg" rows="7" placeholder="Toque em Escrever com IA ou escreva aqui">${esc(l.msg || '')}</textarea></label>
      <div class="row"><button class="btn" id="cia">Escrever com IA</button><button class="btn y" id="cenv"${d.crm ? '' : ' disabled'}>Enviar pelo WhatsApp</button></div>
      <div class="row" style="margin-top:10px"><button class="btn sm ghost" id="ccp">Copiar</button><a class="btn sm ghost" id="cwa" target="_blank" rel="noopener">Abrir no WhatsApp</a><button class="btn sm ghost" data-st="fechou">Fechou</button><button class="btn sm ghost" data-st="recusou">Não quis</button></div>`;
    const wa = () => { let f = $('#ctel').value.replace(/\D/g, ''); if (f && !f.startsWith('55')) f = '55' + f; $('#cwa').href = `https://wa.me/${f}?text=${encodeURIComponent($('#cmsg').value)}`; };
    wa(); $('#ctel').oninput = wa; $('#cmsg').oninput = wa;
    $('#cvolta').onclick = () => $('.crm').classList.remove('ed');
    $('#ccp').onclick = () => navigator.clipboard.writeText($('#cmsg').value).then(() => toast('Copiado'), () => toast('Selecione e copie'));
    $('#cia').onclick = async () => { const b = $('#cia'); b.disabled = true; b.textContent = 'Escrevendo...';
      try { const r = await api('/api/crm/rascunho/' + l.id, {method: 'POST'}); $('#cmsg').value = l.msg = r.texto; wa(); } catch (e) { toast(e.message); }
      b.disabled = false; b.textContent = 'Escrever de novo'; };
    $('#cenv').onclick = async () => { const b = $('#cenv'); b.disabled = true; b.textContent = 'Enviando...';
      try { await api('/api/crm/enviar/' + l.id, {method: 'POST', body: {texto: $('#cmsg').value, telefone: $('#ctel').value}}); toast('Enviado. A conversa segue no CRM.'); l.status = 'enviada'; drawList(); }
      catch (e) { toast(e.message); b.disabled = false; b.textContent = 'Enviar pelo WhatsApp'; } };
    ed.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => { await api(`/api/prospects/${l.id}/status`, {method: 'POST', body: {status: b.dataset.st}}); l.status = b.dataset.st; drawList(); });
  };
  V.querySelector('.chips').onclick = e => { const c = e.target.closest('[data-f]'); if (!c) return; cfiltro = c.dataset.f; V.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === c)); drawList(); };
  $('#cl').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; cSel = +b.dataset.id; $('#cl').querySelectorAll('.crm-it').forEach(x => x.classList.toggle('on', x === b)); drawEd(); $('.crm').classList.add('ed'); };
  drawList();
};

/* ---------- tarefas ---------- */
R.tarefas = async () => { await refresh(); V.innerHTML = `<div class="top"><div><h1>Tarefas</h1><p class="sub">${S.usage.running || 0} rodando, ${S.usage.queued || 0} na fila. Toque numa tarefa para ver o que ele fez.</p></div></div>${jobsTable(S.jobs)}`; poll = setInterval(async () => { await refresh(); const t = V.querySelector('.card,.empty'); if (t) t.outerHTML = jobsTable(S.jobs); }, 5000); };

/* ---------- aprovações ---------- */
R.aprovacoes = async () => {
  await refresh();
  V.innerHTML = `<div class="top"><div><h1>Aprovações</h1><p class="sub">O Jarvis roda sozinho e só para aqui nos casos extremos: apagar coisas, ativar campanha, orçamento alto, push forçado, mexer no servidor. Sem resposta em 30 min, ele pula a ação.</p></div></div>
  <div class="grid">${S.pending.length ? S.pending.map(a => `<div class="card" style="border-color:var(--red)"><h3>${esc(a.reason)}</h3><p class="sub">Tarefa #${a.job} · ${esc(a.tool)} · ${ago(a.created)}</p><pre>${esc(a.detail)}</pre><div class="row"><button class="btn y" data-dec="aprovado" data-id="${a.id}">Aprovar</button><button class="btn r" data-dec="negado" data-id="${a.id}">Negar</button></div></div>`).join('') : '<div class="empty">Nada esperando você.</div>'}</div>`;
  V.querySelectorAll('[data-dec]').forEach(b => b.onclick = async () => { await api(`/api/approvals/${b.dataset.id}/${b.dataset.dec}`, {method: 'POST'}); toast(b.dataset.dec === 'aprovado' ? 'Aprovado' : 'Negado'); go('aprovacoes'); });
};

/* ---------- ajustes ---------- */
R.ajustes = async () => {
  const c = await api('/api/settings'); await refresh();
  const ia = (k, n) => { const x = S.usage[k] || {}; return `<div class="ia"><div><b>${n}</b><span class="st" style="--c:${x.ok ? 'var(--green)' : 'var(--red)'}">${x.ok ? 'conectado' : esc(x.erro || 'desconectado')}</span></div><button class="btn sm${x.ok ? '' : ' y'}" data-ia="${k}">${x.ok ? 'Reconectar' : 'Conectar'}</button></div>`; };
  V.innerHTML = `<div class="top"><div><h1>Ajustes</h1></div><button class="btn r" id="out">Sair</button></div>
  <div class="grid g2">
  <div class="card"><h2>Conectar as IAs</h2><p class="sub">Se o Claude ou o ChatGPT desconectar, toque em Conectar, abra o link, entre na sua conta e, se pedir, cole o código aqui.</p>
    <div class="ias">${ia('claude', 'Claude')}${ia('codex', 'ChatGPT (Codex)')}</div><div id="login"></div>
    <label class="f" style="display:flex;gap:10px;align-items:center;margin-top:14px"><input type="checkbox" id="ac" style="width:22px;min-height:22px" ${c.auto_codex !== false ? 'checked' : ''}> Passar para o ChatGPT sozinho quando o Claude bater o limite</label>
    <label class="f">Tarefas ao mesmo tempo<select id="par"><option ${c.parallel == 1 ? 'selected' : ''}>1</option><option ${c.parallel == 2 ? 'selected' : ''}>2</option></select></label></div>
  <form class="card" id="crmf"><h2>Seu CRM</h2><p class="sub">O Jarvis manda a primeira mensagem pelo WhatsApp do seu CRM. Use o mesmo login que você usa para entrar nele.</p>
    <label class="f">Endereço<input id="cu" placeholder="https://crm.seudominio.com.br" value="${esc(c.crm_url || '')}"></label>
    <label class="f">Usuário ou e-mail<input id="cus" autocomplete="off" value="${esc(c.crm_user || '')}"></label>
    <label class="f">Senha<input id="cps" type="password" autocomplete="new-password" placeholder="${c.crm_pass ? 'salva (deixe vazio para manter)' : ''}"></label>
    <div class="row"><button class="btn y">Salvar e testar</button></div></form>
  <div class="card"><h2>Avisos no celular</h2><p class="sub">Instale o app gratuito <b>ntfy</b>, toque em "+" e assine este tópico.</p><pre>${esc(c.ntfy_topic || 'não configurado')}</pre><button class="btn sm" data-copy="${esc(c.ntfy_topic || '')}">Copiar tópico</button></div>
  <div class="card"><h2>Voz</h2><p class="sub">Conversa ao vivo: botão "Falar com o Jarvis" no menu. Ditado rápido: segure o botão de microfone (ou Alt direito) no PC; no celular diga "Ok Jarvis".</p><div class="row" style="margin-top:10px"><button class="btn sm" id="wk">${window.jarvisWakeOn && jarvisWakeOn() ? 'Desligar "Ok Jarvis"' : 'Ligar "Ok Jarvis"'}</button><button class="btn sm" id="rep">Ver a abertura de novo</button></div>
  <h2 style="margin-top:22px">Instalar como app</h2><p class="sub">No celular, toque em Compartilhar (iPhone) ou no menu (Android) e escolha "Adicionar à tela de início".</p></div></div>`;
  const salvar = b => api('/api/settings', {method: 'POST', body: b}).then(() => toast('Salvo'));
  $('#ac').onchange = () => salvar({auto_codex: $('#ac').checked}); $('#par').onchange = () => salvar({parallel: +$('#par').value});
  $('#crmf').onsubmit = async e => { e.preventDefault(); await api('/api/settings', {method: 'POST', body: {crm_url: $('#cu').value.trim(), crm_user: $('#cus').value.trim(), crm_pass: $('#cps').value}});
    try { await api('/api/crm/testar', {method: 'POST'}); toast('CRM ligado'); } catch (er) { toast(er.message); } };
  V.querySelectorAll('[data-ia]').forEach(b => b.onclick = async () => { await api(`/api/ia/${b.dataset.ia}/conectar`, {method: 'POST'}); acompanhar(); });
  function acompanhar() {
    const box = $('#login'); let enviado = false;
    const t = async () => { if (!$('#login')) return stopPoll(); const d = await api('/api/ia/conectar').catch(() => null); if (!d) return;
      if (d.ok) { stopPoll(); box.innerHTML = '<p class="st" style="--c:var(--green)">Conectado.</p>'; S.usage = {}; setTimeout(() => go('ajustes'), 1200); return; }
      if (!d.rodando && !d.urls.length) { box.innerHTML = `<pre>${esc(d.texto || 'Não iniciou.')}</pre>`; return stopPoll(); }
      const nome = d.eng === 'codex' ? 'ChatGPT' : 'Claude';
      if (!box.dataset.on) { box.dataset.on = 1; box.innerHTML = `<div class="login"><b>Conectando o ${nome}</b><ol><li>Abra o link e entre na sua conta.</li><li id="lcod"></li></ol><div id="lurl"></div>
        ${d.eng === 'claude' ? '<form class="row" id="lf"><input id="lc" placeholder="Cole aqui o código que apareceu"><button class="btn y" style="flex:0 0 auto">Enviar</button></form>' : ''}</div>`;
        $('#lf') && ($('#lf').onsubmit = async e => { e.preventDefault(); await api('/api/ia/conectar/codigo', {method: 'POST', body: {codigo: $('#lc').value}}); enviado = true; toast('Código enviado'); }); }
      $('#lurl').innerHTML = d.urls.slice(-1).map(u => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">Abrir login do ${nome}</a>`).join('');
      $('#lcod').innerHTML = d.codigo ? `Digite este código: <b class="num" style="font-size:20px">${esc(d.codigo)}</b>` : d.eng === 'claude' ? 'Copie o código que aparecer e cole abaixo.' : 'Espere o código aparecer.';
      if (!d.rodando) { stopPoll(); box.insertAdjacentHTML('beforeend', `<pre>${esc(d.texto.slice(-400))}</pre>`); } };
    stopPoll(); t(); poll = setInterval(t, 2000);
  }
  $('#wk').onclick = () => { jarvisWake(); go('ajustes'); };
  $('#rep').onclick = () => jarvisIntro(true);
  $('#out').onclick = async () => { await api('/api/logout', {method: 'POST'}); location.href = '/login'; };
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
/* comando de voz: decide a tela e cria a tarefa */
const TELAS = [['imagens', /imagem|imagens|foto|arte|logo|banner|desenh|ilustra/], ['previas', /previa|site pra|site para|landing/], ['prospeccao', /prospec|lead|cliente novo|clientes novos/],
  ['trafego', /campanha|trafego|anuncio|meta ads|google ads|orcamento|pausa/], ['sites', /pagespeed|velocidade|site.*(fora|caiu|no ar)/], ['mensagens', /mensage|formulario/],
  ['responder', /responde|resposta/], ['tarefas', /tarefa|fila/], ['aprovacoes', /aprova/], ['clientes', /clientes?$/], ['ajustes', /ajuste|configura/], ['chats', /chat|conversa/]];
window.jarvisComando = async cmd => {
  const t = cmd.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const tela = (TELAS.find(([, r]) => r.test(t)) || [])[0];
  if (/^(abre|abrir|abra|mostra|mostrar|vai pra|vai para|ir para|ir pra|volta pra|volta para)\b/.test(t) && t.split(' ').length <= 5) { go(tela || 'home'); toast('Abrindo ' + (tela || 'início')); return; }
  const img = tela === 'imagens';
  const r = await api('/api/jobs', {method: 'POST', body: img
    ? {kind: 'imagem', engine: 'codex', title: 'Voz: ' + cmd.slice(0, 60), prompt: `Gere uma imagem com a ferramenta de geração de imagens: ${cmd}. Salve em ~/trabalho/imagens/ (ou na pasta do cliente, se citado) com nome kebab-case e me diga o caminho.`}
    : {kind: 'chat', title: 'Voz: ' + cmd.slice(0, 60), prompt: cmd + (tela && tela !== 'chats' ? `\n\n(Pedido feito por voz. Área do painel: ${tela}. Use a skill certa para isso.)` : '\n\n(Pedido feito por voz.)')}});
  toast((tela && tela !== 'chats' ? (MODS.find(m => m[0] === tela) || [])[1] || tela : 'Jarvis') + ': fazendo');
  go('chats', r.id);
};
window.jarvisGo = (k, a) => go(k, a);
window.jarvisState = () => S;
refresh().then(() => (window.jarvisIntro ? jarvisIntro() : Promise.resolve())).then(() => go(location.hash.slice(1) || 'home'));
}
