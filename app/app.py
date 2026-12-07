"""Stark Jarvis: central de IA pessoal (Claude Code + Codex num servidor seu).
Roda Claude Code e Codex em modo direto no servidor, com fila, aprovação de casos extremos,
prospecção, prévias, clientes, sites, mensagens de formulário e monitor de uso.
"""
import urllib.error, base64, hashlib, hmac, json, os, re, secrets, sqlite3, subprocess, threading, time, urllib.parse, urllib.request
from pathlib import Path
from fastapi import FastAPI, Request, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse, RedirectResponse
import pyotp

BASE = Path(__file__).parent
DATA = Path(os.environ.get("JARVIS_DATA", BASE / "data")); DATA.mkdir(exist_ok=True)
(DATA / "inbox").mkdir(exist_ok=True); (DATA / "uploads").mkdir(exist_ok=True)
CFG_PATH = DATA / "config.json"
HOME = Path.home()
REPOS = {
    "trabalho": Path(os.environ.get("REPO_TRABALHO", HOME / "trabalho")),
    "previas": Path(os.environ.get("REPO_PREVIAS", HOME / "trabalho/previas")),
}

def cfg():
    return json.loads(CFG_PATH.read_text()) if CFG_PATH.exists() else {}

def save_cfg(c):
    CFG_PATH.write_text(json.dumps(c, indent=2)); os.chmod(CFG_PATH, 0o600)

# ---------- banco ----------
DB = DATA / "jarvis.db"
_lock = threading.Lock()

def db():
    c = sqlite3.connect(DB, timeout=30); c.row_factory = sqlite3.Row; return c

with db() as c:
    c.executescript("""
    create table if not exists jobs(id integer primary key, kind text, agent text, engine text, client text,
      title text, prompt text, status text default 'fila', session text, thread integer, created real, started real,
      ended real, tokens integer default 0, cost real default 0, result text, hidden integer default 0);
    create table if not exists log(id integer primary key, job integer, t real, kind text, text text);
    create table if not exists prospects(id integer primary key, name text, niche text, city text, instagram text,
      followers integer, rating real, reviews integer, site text, phone text, why text, score integer,
      status text default 'novo', preview text, data text, created real);
    create table if not exists clients(id integer primary key, name text unique, owner text, folder text,
      services text, status text, notes text, created real);
    create table if not exists sites(id integer primary key, url text unique, client text, status integer,
      perf integer, seo integer, checked real);
    create table if not exists messages(id integer primary key, site text, name text, contact text, body text,
      ip text, created real, read integer default 0);
    create table if not exists approvals(id integer primary key, job integer, tool text, detail text, reason text,
      status text default 'pendente', created real, decided real);
    create table if not exists sessions(token text primary key, created real);
    """)
    try: c.execute("alter table jobs add column hidden integer default 0")
    except Exception: pass

def q(sql, *a):
    with _lock, db() as c:
        cur = c.execute(sql, a); return [dict(r) for r in cur.fetchall()] if cur.description else cur.lastrowid

# ---------- agentes ----------
AGENTS = {
    "jarvis": {"nome": "Jarvis", "cor": "#5ab0ff", "papel": "assistente pessoal do dono deste painel. Conhece as skills da pasta de trabalho e decide sozinho qual usar.", "skills": []},
}


GIT_RULES = """Regras do Jarvis:
- Você roda sem pedir permissão. Só ações extremas passam por aprovação automática; não pergunte nada no chat, decida e execute.
- Siga o AGENTS.md da pasta de trabalho (~/trabalho): ele diz onde fica cada coisa e como o dono gosta que seja feito.
- Git: ao terminar, se a pasta for um repositório, faça commit com mensagem clara e push (git pull --rebase antes).
  Nunca push --force, nunca commitar .env, chaves ou tokens.
- Chaves vêm do ~/trabalho/.env (nunca imprimir valores).
- O dono acompanha pelo celular: todo arquivo que você gerar ou alterar para ele ver (imagem, vídeo, PDF, HTML, planilha) deve aparecer na resposta final com o caminho completo começando em ~/ (ex.: ~/trabalho/imagens/nome.png), um por linha. O painel transforma esse caminho em prévia e link de download.
- Responda em português do Brasil, curto e com o resultado (links clicáveis)."""

def estado_path(job): return DATA / "inbox" / f"estado-{job}.md"

# ---------- execução ----------
ENGINE_CMD = {
    "claude": lambda p, sid: ["claude", "-p", p, "--output-format", "stream-json", "--verbose",
                              "--permission-mode", "bypassPermissions", "--append-system-prompt", GIT_RULES]
                             + (["--resume", sid] if sid else []),
    "codex": lambda p, sid: ["codex", "exec", "--json", "--dangerously-bypass-approvals-and-sandbox",
                             "--skip-git-repo-check", GIT_RULES + "\n\n" + p],
}
RUNNING = {}

def add_log(job, kind, text):
    q("insert into log(job,t,kind,text) values(?,?,?,?)", job, time.time(), kind, text[:20000])

def notify(title, body, prio="default", url=None):
    topic = cfg().get("ntfy_topic")
    if not topic: return
    try:
        h = {"Title": title.encode("utf-8").decode("latin-1", "ignore"), "Priority": prio}
        if url: h["Click"] = url
        urllib.request.urlopen(urllib.request.Request(f"https://ntfy.sh/{topic}", body.encode(), h), timeout=10)
    except Exception: pass

def run_job(j):
    jid = j["id"]; eng = j["engine"]
    sid = None
    if j["thread"]:
        prev = q("select session from jobs where (id=? or thread=?) and session is not null and engine=? order by id desc limit 1", j["thread"], j["thread"], eng)
        sid = prev[0]["session"] if prev else None
    prompt = j["prompt"]
    ag = AGENTS.get(j["agent"] or "jarvis", AGENTS["jarvis"])
    pre = f"Você é {ag['nome']}: {ag['papel']}"
    if ag["skills"]: pre += f" Skills principais: {', '.join(ag['skills'])}."
    if j["client"]:
        cl = q("select * from clients where name=?", j["client"])
        pre += f"\nCliente em foco: {j['client']}" + (f" (dono {cl[0]['owner']}, pasta {cl[0]['folder']})" if cl else "")
    pre += f"\nA cada etapa importante, atualize {estado_path(jid)} com: pedido, feito, falta, arquivos mexidos (serve de reserva se outro agente precisar continuar)."
    full = pre + "\n\n" + prompt if not sid else prompt
    q("update jobs set status='rodando', started=? where id=?", time.time(), jid)
    env = dict(os.environ, JARVIS_JOB=str(jid), JARVIS_URL="http://127.0.0.1:8787", JARVIS_INTERNAL=cfg().get("internal_token", ""))
    try:
        p = subprocess.Popen(ENGINE_CMD[eng](full, sid), cwd=REPOS["trabalho"] if REPOS["trabalho"].exists() else HOME,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env=env, bufsize=1)
    except FileNotFoundError:
        add_log(jid, "erro", f"{eng} não está instalado no servidor."); q("update jobs set status='erro', ended=? where id=?", time.time(), jid); return
    RUNNING[jid] = p
    result, tokens, cost, limit_hit = "", 0, 0.0, False
    for line in p.stdout:
        line = line.strip()
        if not line: continue
        try: ev = json.loads(line)
        except Exception:
            add_log(jid, "raw", line)
            if re.search(r"usage limit|rate limit|limit reached|5-hour limit", line, re.I): limit_hit = True
            continue
        if eng == "claude":
            t = ev.get("type")
            if t == "system" and ev.get("session_id"): q("update jobs set session=? where id=?", ev["session_id"], jid)
            elif t == "assistant":
                for b in ev.get("message", {}).get("content", []):
                    if b.get("type") == "text" and b["text"].strip(): add_log(jid, "texto", b["text"])
                    elif b.get("type") == "tool_use":
                        inp = b.get("input", {})
                        desc = inp.get("description") or inp.get("command") or inp.get("file_path") or inp.get("pattern") or ""
                        add_log(jid, "ferramenta", f"{b['name']}: {str(desc)[:300]}")
            elif t == "result":
                result = ev.get("result") or ""
                u = ev.get("usage", {}); tokens = sum(u.get(k, 0) or 0 for k in ("input_tokens", "output_tokens", "cache_creation_input_tokens")) + (u.get("cache_read_input_tokens", 0) or 0) // 10
                cost = ev.get("total_cost_usd") or 0
                if ev.get("is_error") and re.search(r"limit", result, re.I): limit_hit = True
        else:
            item = ev.get("item") or ev.get("msg") or {}
            txt = item.get("text") or item.get("message") or ""
            typ = item.get("type") or ev.get("type", "")
            if ev.get("type") == "thread.started": q("update jobs set session=? where id=?", ev.get("thread_id"), jid)
            if txt: add_log(jid, "texto" if "message" in typ else "ferramenta", txt); result = txt if "message" in typ else result
            elif "command" in item: add_log(jid, "ferramenta", f"shell: {item['command'][:300]}")
            if ev.get("type") == "turn.completed":
                u = ev.get("usage", {}); tokens = (u.get("input_tokens", 0) or 0) + (u.get("output_tokens", 0) or 0)
            if re.search(r"usage limit|rate limit", json.dumps(ev), re.I) and ev.get("type") in ("error", "turn.failed"): limit_hit = True
    p.wait(); RUNNING.pop(jid, None)
    st = "limite" if limit_hit else ("ok" if p.returncode == 0 else ("parado" if p.returncode < 0 else "erro"))
    q("update jobs set status=?, ended=?, tokens=?, cost=?, result=? where id=?", st, time.time(), tokens, cost, result[:20000], jid)
    after_job(jid, j)
    title = {"ok": "Pronto", "limite": "Limite atingido", "erro": "Deu erro", "parado": "Parado"}[st]
    notify(f"{title}: {j['title'][:60]}", (result or "Abra o Jarvis para ver.")[:300], "high" if st != "ok" else "default", cfg().get("public_url"))
    if st == "limite" and eng == "claude" and cfg().get("auto_codex", True):
        handoff(jid)

def handoff(jid):
    j = q("select * from jobs where id=?", jid)[0]
    est = estado_path(jid).read_text() if estado_path(jid).exists() else ""
    tail = "\n".join(r["text"] for r in q("select text from log where job=? order by id desc limit 25", jid)[::-1])
    p = f"Continue uma tarefa que o Claude não terminou por limite de uso.\nPedido original:\n{j['prompt']}\n\nEstado salvo:\n{est}\n\nÚltimos passos:\n{tail}\n\nConfira o que já está feito antes de refazer e termine."
    return new_job("handoff", "Continuação: " + j["title"], p, engine="codex", agent=j["agent"], client=j["client"], thread=None)

def after_job(jid, j):
    f = DATA / "inbox" / f"prospects-{jid}.json"
    if f.exists():
        try:
            for r in json.loads(f.read_text()):
                q("insert into prospects(name,niche,city,instagram,followers,rating,reviews,site,phone,why,score,created,data) values(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  r.get("name"), r.get("niche"), r.get("city"), r.get("instagram"), r.get("followers"), r.get("rating"), r.get("reviews"),
                  r.get("site"), r.get("phone"), r.get("why"), r.get("score"), time.time(), json.dumps(r))
        except Exception as e: add_log(jid, "erro", f"Importar prospects: {e}")
    f = DATA / "inbox" / f"venda-{jid}.json"
    if f.exists():
        try:
            r = json.loads(f.read_text())
            if r.get("prospect"): q("update prospects set status='previa', preview=? where id=?", json.dumps(r), r["prospect"])
        except Exception as e: add_log(jid, "erro", f"Importar venda: {e}")

def worker():
    while True:
        nxt = q("select * from jobs where status='fila' order by id limit 1")
        if nxt and len(RUNNING) < int(cfg().get("parallel", 1)):
            threading.Thread(target=run_job, args=(nxt[0],), daemon=True).start()
            q("update jobs set status='iniciando' where id=? and status='fila'", nxt[0]["id"])
        time.sleep(2)

def new_job(kind, title, prompt, engine="claude", agent="jarvis", client=None, thread=None):
    jid = q("insert into jobs(kind,title,prompt,engine,agent,client,thread,created) values(?,?,?,?,?,?,?,?)",
            kind, title[:140], prompt, engine, agent, client, thread, time.time())
    if thread is None and kind != "handoff": pass
    return jid

def git_sync():
    while True:
        if not RUNNING:
            for name, path in REPOS.items():
                if (path / ".git").exists():
                    subprocess.run(["git", "-C", str(path), "pull", "--rebase", "--autostash", "-q"], capture_output=True, timeout=120)
        time.sleep(900)

# ---------- previsão e uso ----------
DEFAULT_EST = {"chat": 150_000, "previa": 2_500_000, "prospeccao": 900_000, "responder": 80_000, "campanha": 400_000, "relatorio": 1_200_000, "imagem": 60_000, "handoff": 600_000}

_USO = {"t": 0, "v": {}}

def _get_json(url, headers):
    return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=15).read())

def uso_claude():
    """Uso real da assinatura do Claude (o mesmo número do app): janela de 5 h e semana."""
    f = HOME / ".claude" / ".credentials.json"
    if not f.exists(): return {"ok": False, "erro": "desconectado"}
    try:
        tok = json.loads(f.read_text())["claudeAiOauth"]["accessToken"]
        d = _get_json("https://api.anthropic.com/api/oauth/usage", {"Authorization": "Bearer " + tok, "anthropic-beta": "oauth-2025-04-20", "User-Agent": "claude-code/2.1"})
        import calendar
        iso = lambda s: calendar.timegm(time.strptime(s[:19], "%Y-%m-%dT%H:%M:%S")) if s else None
        w = lambda k: {"pct": round((d.get(k) or {}).get("utilization") or 0), "reset": iso((d.get(k) or {}).get("resets_at"))}
        return {"ok": True, "h5": w("five_hour"), "semana": w("seven_day")}
    except urllib.error.HTTPError as e:
        return {"ok": False, "erro": "desconectado" if e.code in (401, 403) else f"erro {e.code}"}
    except Exception as e:
        return {"ok": False, "erro": "sem resposta"}

def uso_codex():
    """Uso real do plano do ChatGPT no Codex: janela de 5 h e semana."""
    f = HOME / ".codex" / "auth.json"
    if not f.exists(): return {"ok": False, "erro": "desconectado"}
    try:
        t = json.loads(f.read_text())["tokens"]
        d = _get_json("https://chatgpt.com/backend-api/wham/usage", {"Authorization": "Bearer " + t["access_token"], "ChatGPT-Account-Id": t.get("account_id", ""), "User-Agent": "codex_cli_rs"})
        rl = d.get("rate_limit") or {}
        w = lambda k: {"pct": round((rl.get(k) or {}).get("used_percent") or 0), "reset": (rl.get(k) or {}).get("reset_at")}
        return {"ok": True, "h5": w("primary_window"), "semana": w("secondary_window"), "plano": d.get("plan_type")}
    except urllib.error.HTTPError as e:
        return {"ok": False, "erro": "desconectado" if e.code in (401, 403) else f"erro {e.code}"}
    except Exception:
        return {"ok": False, "erro": "sem resposta"}

def usage():
    if time.time() - _USO["t"] > 60:
        _USO["v"] = {"claude": uso_claude(), "codex": uso_codex()}; _USO["t"] = time.time()
    v = dict(_USO["v"])
    v.update({"running": len(RUNNING), "queued": len(q("select id from jobs where status='fila'"))})
    return v

def estimate(kind):
    c = cfg(); rows = q("select tokens from jobs where kind=? and status='ok' and tokens>0 order by id desc limit 10", kind)
    t = sum(r["tokens"] for r in rows) / len(rows) if rows else DEFAULT_EST.get(kind, 300_000)
    return {"tokens": int(t), "pct_5h": round(100 * t / c.get("limit_5h", 9_000_000), 1),
            "pct_week": round(100 * t / c.get("limit_week", 120_000_000), 1), "base": "média das suas últimas" if rows else "estimativa inicial"}

# ---------- sites ----------
def check_site(row):
    url = row["url"] if row["url"].startswith("http") else "https://" + row["url"]
    try: st = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "JarvisMonitor"}), timeout=20).status
    except Exception as e: st = getattr(e, "code", 0) or 0
    perf = seo = None
    try:
        key = cfg().get("pagespeed_key") or ""
        api = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?" + urllib.parse.urlencode([("url", url), ("strategy", "mobile"), ("category", "performance"), ("category", "seo")] + ([("key", key)] if key else []))
        d = json.loads(urllib.request.urlopen(api, timeout=120).read())
        cats = d["lighthouseResult"]["categories"]; perf = round(cats["performance"]["score"] * 100); seo = round(cats["seo"]["score"] * 100)
    except Exception: pass
    q("update sites set status=?, perf=coalesce(?,perf), seo=coalesce(?,seo), checked=? where id=?", st, perf, seo, time.time(), row["id"])
    if st and st >= 400 or st == 0: notify("Site fora do ar", f"{row['url']} respondeu {st}", "high")

def site_loop():
    while True:
        for r in q("select * from sites where checked is null or checked < ?", time.time() - 86400): check_site(r)
        time.sleep(3600)

# ---------- app ----------
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
FAILS = {}

def sign(tok): return hmac.new(cfg().get("session_secret", "x").encode(), tok.encode(), hashlib.sha256).hexdigest()

def authed(req: Request):
    raw = req.cookies.get("jv", "")
    tok, _, sig = raw.partition(".")
    return bool(tok) and hmac.compare_digest(sign(tok), sig) and bool(q("select token from sessions where token=? and created>?", tok, time.time() - 30 * 86400))

PUBLIC = ("/login", "/api/login", "/f/", "/manifest.webmanifest", "/sw.js", "/icon", "/static/login", "/static/logo.svg", "/internal/")

@app.middleware("http")
async def guard(req: Request, call_next):
    p = req.url.path
    if not any(p.startswith(x) for x in PUBLIC) and not authed(req):
        if p.startswith("/api/"): return JSONResponse({"erro": "login"}, 401)
        return RedirectResponse("/login")
    r = await call_next(req)
    r.headers.update({"X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
                      "Strict-Transport-Security": "max-age=31536000", "X-Robots-Tag": "noindex, nofollow"})
    return r

@app.get("/login")
def login_page(): return FileResponse(BASE / "web" / "login.html")

@app.post("/api/login")
async def login(req: Request):
    ip = req.headers.get("cf-connecting-ip") or req.client.host
    f = [t for t in FAILS.get(ip, []) if t > time.time() - 900]
    if len(f) >= 5: raise HTTPException(429, "Muitas tentativas. Espere 15 minutos.")
    b = await req.json(); c = cfg()
    salt, h = c["password_hash"].split("$")
    ok = hmac.compare_digest(hashlib.scrypt(b.get("senha", "").encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1).hex(), h)
    ok = ok and pyotp.TOTP(c["totp_secret"]).verify(str(b.get("codigo", "")), valid_window=1)
    if not ok:
        FAILS[ip] = f + [time.time()]; notify("Tentativa de login errada", f"IP {ip}", "high"); raise HTTPException(401, "Senha ou código errado.")
    tok = secrets.token_urlsafe(32); q("insert into sessions values(?,?)", tok, time.time())
    r = JSONResponse({"ok": True})
    r.set_cookie("jv", f"{tok}.{sign(tok)}", httponly=True, secure=True, samesite="lax", max_age=30 * 86400)
    return r

@app.post("/api/logout")
def logout(req: Request):
    q("delete from sessions where token=?", req.cookies.get("jv", "").partition(".")[0]); r = JSONResponse({"ok": True}); r.delete_cookie("jv"); return r

@app.get("/")
def index(): return FileResponse(BASE / "web" / "index.html")

ARQ_EXT = {".png",".jpg",".jpeg",".webp",".gif",".svg",".pdf",".mp4",".mov",".webm",".mp3",".wav",".m4a",".html",".md",".txt",".csv",".xlsx",".docx",".pptx",".zip",".json"}
@app.get("/api/arquivo")
def arquivo(p: str, baixar: int = 0):
    """Entrega ao painel (com login) um arquivo que o Jarvis gerou, para ver no celular."""
    p = p.strip().strip("`'\"")
    if p.startswith("~/"): f = HOME / p[2:]
    elif p.startswith("/"): f = Path(p)
    else: f = REPOS["trabalho"] / p
    f = f.resolve()
    home = HOME.resolve()
    rel = f.relative_to(home).parts if str(f).startswith(str(home) + "/") else None
    if not rel or any(x.startswith(".") for x in rel) or f.suffix.lower() not in ARQ_EXT or not f.is_file(): raise HTTPException(404)
    if "env" in f.name.lower() or "acesso" in f.name.lower(): raise HTTPException(404)
    return FileResponse(f, filename=f.name if baixar else None, headers={"Cache-Control": "private, max-age=3600", "Content-Security-Policy": "sandbox"} if f.suffix.lower() in {".html", ".svg"} else {"Cache-Control": "private, max-age=3600"})

@app.get("/static/{name}")
def static(name: str):
    f = (BASE / "web" / name).resolve()
    if f.parent != (BASE / "web").resolve() or not f.exists(): raise HTTPException(404)
    return FileResponse(f)

@app.get("/manifest.webmanifest")
def manifest(): return FileResponse(BASE / "web" / "manifest.webmanifest", media_type="application/manifest+json")
@app.get("/sw.js")
def sw(): return FileResponse(BASE / "web" / "sw.js", media_type="text/javascript")
@app.get("/icon-{n}.png")
def icon(n: int): return FileResponse(BASE / "web" / f"icon-{n}.png")

@app.get("/api/state")
def state():
    return {"usage": usage(), "agents": AGENTS, "dono": cfg().get("como_chamar") or "Senhor",
            "pending": q("select * from approvals where status='pendente' order by id desc"),
            "counts": {"prospects": len(q("select id from prospects")), "clients": len(q("select id from clients")),
                       "sites": len(q("select id from sites")), "unread": len(q("select id from messages where read=0")),
                       "previews": len(q("select id from prospects where status='previa'")),
                       "threads": len(q("select id from jobs where thread is null and hidden=0"))},
            "jobs": q("select id,kind,title,engine,agent,client,status,created,ended,tokens,thread from jobs order by id desc limit 30")}

@app.get("/api/estimate/{kind}")
def est(kind: str): return estimate(kind)

PEDE_GPT = re.compile(r"\b(chat ?gpt|gpt|codex|openai)\b", re.I)
PEDE_CLAUDE = re.compile(r"\b(claude|claudinho)\b", re.I)
GERAL = re.compile(r"previs[aã]o do tempo|\bclima\b|\bo que (é|e|significa)\b|\bquem (é|foi)\b|\bcomo funciona\b|\bqual a diferen[cç]a\b|\breceita de\b|\btraduz|\bcuriosidade|\bme explica\b|\bresultado do jogo\b|\bcota[cç][aã]o\b|\bque horas\b|\bpiada\b|\bfilme\b|\bs[eé]rie\b|\bpesquisa (r[aá]pida|aleat)", re.I)
def rotear(prompt, client=None, kind="chat"):
    """Padrão é o Claude (todo o trabalho). ChatGPT: imagem, quando o dono pede, ou dúvida geral sem cliente."""
    if PEDE_GPT.search(prompt): return "codex"
    if PEDE_CLAUDE.search(prompt): return "claude"
    if kind == "imagem": return "codex"
    return "codex" if not client and kind == "chat" and GERAL.search(prompt) else "claude"

@app.post("/api/jobs")
async def create_job(req: Request):
    b = await req.json()
    if not b.get("prompt", "").strip(): raise HTTPException(400, "Pedido vazio")
    jid = new_job(b.get("kind", "chat"), b.get("title") or b["prompt"][:80], b["prompt"], (b.get("engine") if b.get("engine") in ("claude", "codex") else rotear(b["prompt"], b.get("client"), b.get("kind", "chat"))), b.get("agent", "jarvis"), b.get("client"), b.get("thread"))
    return {"id": jid}

@app.get("/api/jobs/{jid}")
def job(jid: int, after: int = 0):
    j = q("select * from jobs where id=?", jid)
    if not j: raise HTTPException(404)
    return {"job": j[0], "log": q("select id,t,kind,text from log where job=? and id>? order by id", jid, after)}

@app.get("/api/threads")
def threads():
    return q("select id,title,engine,client,created from jobs where thread is null and hidden=0 and kind not in ('handoff') order by id desc limit 200")

@app.post("/api/threads/{tid}/rename")
async def rename(tid: int, req: Request):
    q("update jobs set title=? where id=?", (await req.json())["title"][:140], tid); return {"ok": True}

@app.post("/api/threads/{tid}/hide")
def hide(tid: int):
    q("update jobs set hidden=1 where id=? or thread=?", tid, tid); return {"ok": True}

@app.get("/api/threads/{tid}")
def thread(tid: int):
    return q("select id,prompt,result,status,engine,agent,created from jobs where id=? or thread=? order by id", tid, tid)

@app.post("/api/jobs/{jid}/stop")
def stop(jid: int):
    p = RUNNING.get(jid)
    if p: p.terminate()
    else: q("update jobs set status='cancelado' where id=? and status='fila'", jid)
    return {"ok": True}

@app.post("/api/jobs/{jid}/codex")
def to_codex(jid: int): return {"id": handoff(jid)}

# aprovações (o hook do Claude chama /internal)
@app.post("/internal/approval")
async def ask_approval(req: Request):
    if not hmac.compare_digest(req.headers.get("x-internal", ""), cfg().get("internal_token", "-")): raise HTTPException(403)
    b = await req.json()
    aid = q("insert into approvals(job,tool,detail,reason,created) values(?,?,?,?,?)", b.get("job"), b.get("tool"), b.get("detail", "")[:4000], b.get("reason"), time.time())
    notify("Aprovação necessária", f"{b.get('reason')}: {b.get('detail','')[:200]}", "urgent", cfg().get("public_url"))
    return {"id": aid}

@app.get("/internal/approval/{aid}")
def approval_status(aid: int, req: Request):
    if not hmac.compare_digest(req.headers.get("x-internal", ""), cfg().get("internal_token", "-")): raise HTTPException(403)
    return q("select status from approvals where id=?", aid)[0]

@app.post("/api/approvals/{aid}/{dec}")
def decide(aid: int, dec: str):
    if dec not in ("aprovado", "negado"): raise HTTPException(400)
    q("update approvals set status=?, decided=? where id=?", dec, time.time(), aid); return {"ok": True}

# prospecção
@app.get("/api/prospects")
def prospects(niche: str = "", status: str = ""):
    sql, a = "select * from prospects where 1=1", []
    if niche: sql += " and niche=?"; a.append(niche)
    if status: sql += " and status=?"; a.append(status)
    return q(sql + " order by score desc, id desc", *a)

@app.post("/api/prospects/search")
async def search(req: Request):
    b = await req.json(); n, cid, qt = b["niche"], b["city"], int(b.get("qty", 15))
    jid = new_job("prospeccao", f"Prospecção: {n} em {cid}", "", "claude", "jarvis")
    p = (f"Prospecção (use uma skill de prospecção da pasta de trabalho, se houver; senão pesquise na web e no Google Maps). Nicho: {n}. Cidade: {cid}. Ache {qt} negócios que fazem sentido para vender site "
         f"(sem site, site quebrado ou fraco, ativos no Instagram, boas avaliações no Google). "
         f"Para cada um, colete Instagram, nota e avaliações do Google, telefone e site. Grave um JSON (lista) em {DATA}/inbox/prospects-{jid}.json "
         f"com: name, niche, city, instagram, followers, rating, reviews, site, phone, why (uma linha), score (0 a 100). Não construa prévia.")
    q("update jobs set prompt=? where id=?", p, jid); return {"id": jid}

@app.post("/api/prospects")
async def add_prospect(req: Request):
    b = await req.json()
    return {"id": q("insert into prospects(name,niche,city,instagram,site,phone,why,score,created) values(?,?,?,?,?,?,?,?,?)",
                    b["name"], b.get("niche"), b.get("city"), b.get("instagram"), b.get("site"), b.get("phone"), b.get("why"), b.get("score", 50), time.time())}

@app.post("/api/prospects/{pid}/sell")
def sell(pid: int):
    p = q("select * from prospects where id=?", pid)[0]
    jid = new_job("previa", f"Prévia: {p['name']}", "", "claude", "jarvis", p["name"])
    prompt = (f"Monte uma prévia de site de uma página (use uma skill de prévia da pasta de trabalho, se houver) para {p['name']} (Instagram {p['instagram'] or 'buscar'}, {p['niche']}, {p['city']}, telefone {p['phone'] or 'buscar'}). "
              "O dono já aprovou seguir sem perguntas: monte, revise, publique a prévia onde o AGENTS.md mandar e escreva a mensagem de oferta. "
              f"No fim grave {DATA}/inbox/venda-{jid}.json com: prospect={pid}, url, mensagem_whatsapp, mensagem_direct, preco, faltou.")
    q("update jobs set prompt=? where id=?", prompt, jid); q("update prospects set status='gerando' where id=?", pid)
    return {"id": jid}

@app.post("/api/prospects/{pid}/status")
async def p_status(pid: int, req: Request):
    q("update prospects set status=? where id=?", (await req.json())["status"], pid); return {"ok": True}

# clientes
@app.get("/api/clients")
def clients():
    rows = q("select * from clients order by name")
    for r in rows: r["logo"] = bool(find_logo(r["name"], r["folder"]))
    return rows

@app.post("/api/clients")
async def add_client(req: Request):
    b = await req.json()
    q("insert or replace into clients(name,owner,folder,services,status,notes,created) values(?,?,?,?,?,?,?)", b["name"], b.get("owner", ""),
      b.get("folder"), b.get("services"), b.get("status", "ativo"), b.get("notes"), time.time()); return {"ok": True}

@app.get("/api/clients/{name}/files")
def client_files(name: str):
    c = q("select folder from clients where name=?", name)
    if not c or not c[0]["folder"]: return []
    root = (REPOS["trabalho"] / c[0]["folder"]).resolve()
    if not str(root).startswith(str(REPOS["trabalho"].resolve())) or not root.exists(): return []
    out = []
    for f in sorted(root.rglob("*.md"))[:40]:
        out.append({"path": str(f.relative_to(root)), "text": f.read_text(errors="ignore")[:6000]})
    return out

# logos: procura na pasta do cliente e nas prévias; dá pra trocar enviando uma imagem
(DATA / "logos").mkdir(exist_ok=True)
_LOGO = {}
IMG = (".png", ".svg", ".webp", ".jpg", ".jpeg")

def _slug(s):
    import unicodedata
    s = unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")

def find_logo(name, folder=None):
    key = name
    if key in _LOGO and (_LOGO[key] is None or _LOGO[key].exists()): return _LOGO[key]
    sl = _slug(name)
    for f in (DATA / "logos").glob(sl + ".*"):
        _LOGO[key] = f; return f
    roots = []
    if folder: roots.append(REPOS["trabalho"] / folder)
    pv = REPOS["previas"] / "clientes"
    if pv.exists():
        alvo = {sl, _slug(name.replace(".", "")), Path(folder or "").name}
        roots += [d for d in pv.iterdir() if d.is_dir() and (d.name in alvo or (len(sl) > 3 and (d.name.startswith(sl[:8]) or sl.startswith(d.name))))]
    achados = []
    for r in roots:
        if not r.exists(): continue
        for dp, dns, fns in os.walk(r):
          dns[:] = [d for d in dns if d not in ("node_modules", ".git", "dist", ".astro", ".wrangler")]
          for fn in fns:
            f = Path(dp) / fn; n = fn.lower()
            if f.suffix.lower() in IMG and ("logo" in n or n.startswith("perfil")) and f.stat().st_size < 1_500_000:
                ruim = sum(x in n for x in ("branc", "mono", "negativ", "white", "texto", "favicon"))
                achados.append((ruim, "public" not in f.parts and "site" not in f.parts, len(str(f)), f))
    _LOGO[key] = sorted(achados)[0][3] if achados else None
    return _LOGO[key]

@app.get("/api/logo")
def logo(n: str):
    c = q("select folder from clients where name=?", n)
    f = find_logo(n, c[0]["folder"] if c else None)
    if not f: raise HTTPException(404)
    return FileResponse(f, headers={"Cache-Control": "private, max-age=86400"})

@app.post("/api/logo")
async def set_logo(n: str = Form(...), file: UploadFile = File(...)):
    ext = Path(file.filename or "x.png").suffix.lower()
    if ext not in IMG: raise HTTPException(400, "Mande PNG, JPG, WEBP ou SVG")
    for f in (DATA / "logos").glob(_slug(n) + ".*"): f.unlink()
    (DATA / "logos" / (_slug(n) + ext)).write_bytes(await file.read()); _LOGO.pop(n, None)
    return {"ok": True}

# conectar as IAs (login do Claude e do ChatGPT pelo painel)
import pty, select
LOGIN = {"p": None, "fd": None, "out": "", "eng": None}

def _login_reader():
    p, fd = LOGIN["p"], LOGIN["fd"]
    while p.poll() is None:
        r, _, _ = select.select([fd], [], [], 1)
        if r:
            try: LOGIN["out"] += os.read(fd, 4096).decode(errors="ignore")
            except OSError: break
    try:
        while True:
            b = os.read(fd, 4096)
            if not b: break
            LOGIN["out"] += b.decode(errors="ignore")
    except OSError: pass
    _USO["t"] = 0

@app.post("/api/ia/{eng}/conectar")
def ia_login(eng: str):
    if eng not in ("claude", "codex"): raise HTTPException(400)
    if LOGIN["p"] and LOGIN["p"].poll() is None: LOGIN["p"].terminate()
    cmd = ["claude", "auth", "login", "--claudeai"] if eng == "claude" else ["codex", "login", "--device-auth"]
    m, s = pty.openpty()
    LOGIN.update(p=subprocess.Popen(cmd, stdin=s, stdout=s, stderr=s, close_fds=True, env=dict(os.environ, BROWSER="echo", NO_COLOR="1")), fd=m, out="", eng=eng)
    os.close(s); threading.Thread(target=_login_reader, daemon=True).start()
    return {"ok": True}

@app.get("/api/ia/conectar")
def ia_login_status():
    txt = re.sub(r"\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*\x07|\r", "", LOGIN["out"])
    urls = list(dict.fromkeys(re.findall(r"https://[^\s\"'<>]+", txt)))
    codigo = re.findall(r"\b[A-Z0-9]{4}-[A-Z0-9]{4,5}\b", txt)
    p = LOGIN["p"]
    return {"eng": LOGIN["eng"], "rodando": bool(p and p.poll() is None), "ok": bool(p and p.poll() == 0), "urls": urls, "codigo": codigo[-1] if codigo else None, "texto": txt[-1500:]}

@app.post("/api/ia/conectar/codigo")
async def ia_login_code(req: Request):
    t = (await req.json()).get("codigo", "").strip()
    if not (LOGIN["p"] and LOGIN["p"].poll() is None): raise HTTPException(400, "O login não está esperando código.")
    os.write(LOGIN["fd"], (t + "\r").encode()); return {"ok": True}

# CRM: manda a primeira mensagem pelo WhatsApp do seu CRM (o CRM com WhatsApp que você usa)
def crm_call(path, body=None, cookie=None):
    c = cfg(); base = (c.get("crm_url") or "").rstrip("/")
    if not base: raise HTTPException(400, "Configure o CRM em Ajustes.")
    h = {"Content-Type": "application/json"}
    if cookie: h["Cookie"] = cookie
    r = urllib.request.Request(base + path, json.dumps(body).encode() if body is not None else None, h, method="POST" if body is not None else "GET")
    try:
        res = urllib.request.urlopen(r, timeout=40)
        return json.loads(res.read() or b"{}"), res.headers.get("Set-Cookie", "")
    except urllib.error.HTTPError as e:
        try: msg = json.loads(e.read()).get("error")
        except Exception: msg = None
        raise HTTPException(502, "CRM: " + (msg or f"erro {e.code}"))
    except urllib.error.URLError:
        raise HTTPException(502, "CRM fora do ar ou endereço errado.")

def crm_login():
    c = cfg()
    _, ck = crm_call("/api/login", {"email": c.get("crm_user", ""), "password": c.get("crm_pass", "")})
    return ck.split(";")[0]

@app.get("/api/crm")
def crm_list():
    rows = q("select * from prospects where status not in ('recusou') order by case status when 'previa' then 0 when 'novo' then 1 when 'enviada' then 2 else 3 end, score desc, id desc limit 300")
    for r in rows:
        v = json.loads(r["preview"] or "{}") if r.get("preview") else {}
        r["msg"] = v.get("mensagem_whatsapp") or ""; r["url"] = v.get("url") or ""; r.pop("data", None); r.pop("preview", None)
    return {"leads": rows, "crm": bool(cfg().get("crm_url"))}

@app.post("/api/crm/rascunho/{pid}")
def crm_draft(pid: int):
    p = q("select * from prospects where id=?", pid)
    if not p: raise HTTPException(404)
    p = p[0]; v = json.loads(p["preview"] or "{}") if p.get("preview") else {}
    estilo = (DATA / "estilo.md").read_text()[-2500:] if (DATA / "estilo.md").exists() else ""
    prompt = (f"Escreva a PRIMEIRA mensagem de WhatsApp do dono do painel ({cfg().get('negocio') or 'veja o AGENTS.md'}) para {p['name']} "
              f"({p['niche'] or ''}, {p['city'] or ''}). Motivo da abordagem: {p['why'] or 'não tem site bom'}. "
              + (f"Já existe uma prévia do site pronta: {v.get('url')}. Mostre a prévia como presente, sem pedir nada em troca. " if v.get("url") else "Ainda não tem prévia: ofereça montar uma de graça. ")
              + "Regras: curta (3 a 5 linhas), humana, informal, sem emoji, sem travessão, sem cara de robô, uma pergunta no fim, não fale preço. "
              + (f"Jeito do dono escrever:\n{estilo}\n" if estilo else "") + "Responda só com a mensagem.")
    try:
        r = subprocess.run(["claude", "-p", prompt, "--model", "haiku"], capture_output=True, text=True, timeout=120, cwd=HOME)
        txt = r.stdout.strip()
        if r.returncode or not txt: raise RuntimeError(r.stderr[-200:])
    except Exception as e:
        raise HTTPException(502, "A IA não respondeu agora. Confira em Ajustes se o Claude está conectado.")
    return {"texto": txt}

@app.post("/api/crm/enviar/{pid}")
async def crm_send(pid: int, req: Request):
    b = await req.json(); txt = (b.get("texto") or "").strip()
    p = q("select * from prospects where id=?", pid)
    if not p or not txt: raise HTTPException(400, "Mensagem vazia")
    p = p[0]; fone = re.sub(r"\D", "", b.get("telefone") or p["phone"] or "")
    if len(fone) < 10: raise HTTPException(400, "Falta o WhatsApp com DDD.")
    if not fone.startswith("55"): fone = "55" + fone
    ck = crm_login()
    c, _ = crm_call("/api/contacts", {"name": p["name"], "phone": fone, "origin": "Jarvis: " + ("prévia" if p["status"] == "previa" else "prospecção"), "status": "humano"}, ck)
    crm_call(f"/api/contacts/{c['id']}/messages", {"text": txt}, ck)
    q("update prospects set status='enviada', phone=? where id=?", fone, pid)
    return {"ok": True}

@app.post("/api/crm/testar")
def crm_test():
    crm_login(); return {"ok": True}

# sites e mensagens
@app.get("/api/sites")
def sites(): return q("select s.*, (select count(*) from messages m where m.site=s.url and m.created>?) as msgs from sites s order by url", time.time() - 7 * 86400)

@app.post("/api/sites")
async def add_site(req: Request):
    b = await req.json(); q("insert or ignore into sites(url,client) values(?,?)", b["url"].replace("https://", "").strip("/"), b.get("client")); return {"ok": True}

@app.post("/api/sites/check")
def check_all():
    threading.Thread(target=lambda: [check_site(r) for r in q("select * from sites")], daemon=True).start(); return {"ok": True}

RATE = {}
@app.post("/f/{site}")
async def form(site: str, req: Request):
    ip = req.headers.get("cf-connecting-ip") or req.client.host
    hits = [t for t in RATE.get(ip, []) if t > time.time() - 3600]
    # notifiquei chama direto pela rede interna (sem passar pelo Traefik, então sem X-Forwarded-For)
    interno = req.client.host.startswith(("10.", "127.")) and not req.headers.get("x-forwarded-for")
    if len(hits) >= 10 and not interno: raise HTTPException(429)
    RATE[ip] = hits + [time.time()]
    try: b = await req.json()
    except Exception: b = dict(await req.form())
    if b.get("website"): return {"ok": True}  # armadilha de robô
    q("insert into messages(site,name,contact,body,ip,created) values(?,?,?,?,?,?)", site[:100], str(b.get("nome", ""))[:200], str(b.get("contato", ""))[:200], str(b.get("mensagem", ""))[:4000], ip, time.time())
    notify(f"Mensagem pelo site {site}", f"{b.get('nome','')}: {str(b.get('mensagem',''))[:200]}")
    r = JSONResponse({"ok": True}); r.headers["Access-Control-Allow-Origin"] = "*"; return r

@app.options("/f/{site}")
def form_cors(site: str):
    return JSONResponse({}, headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "content-type"})

@app.post("/api/anexos")
async def anexos(files: list[UploadFile] = File(...)):
    """Arquivos do chat (criativos, prints, PDFs): ficam em data/uploads/chat/AAAA-MM-DD e o caminho vai junto no pedido."""
    pasta = DATA / "uploads" / "chat" / time.strftime("%Y-%m-%d"); pasta.mkdir(parents=True, exist_ok=True)
    out = []
    for f in files[:20]:
        nome = re.sub(r"[^\w.\-]+", "-", os.path.basename(f.filename or "arquivo"))[-80:].strip("-.") or "arquivo"
        dest = pasta / f"{secrets.token_hex(3)}-{nome}"
        tam = 0
        with open(dest, "wb") as w:
            while chunk := await f.read(1 << 20):
                tam += len(chunk)
                if tam > 500 * (1 << 20): w.close(); dest.unlink(); raise HTTPException(413, f"{nome} passa de 500 MB")
                w.write(chunk)
        out.append({"nome": f.filename, "path": str(dest), "tam": tam})
    return out

@app.get("/api/messages")
def messages(): return q("select * from messages order by id desc limit 200")

@app.post("/api/messages/{mid}/read")
def read_msg(mid: int): q("update messages set read=1 where id=?", mid); return {"ok": True}

# responder com print
@app.post("/api/reply")
async def reply(file: UploadFile = File(...), contexto: str = Form(""), client: str = Form("")):
    ext = Path(file.filename or "x.png").suffix.lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp"): raise HTTPException(400, "Mande uma imagem")
    f = DATA / "uploads" / f"{int(time.time())}-{secrets.token_hex(4)}{ext}"
    f.write_bytes(await file.read())
    estilo = DATA / "estilo.md"
    p = (f"Leia o print {f} (conversa de WhatsApp/Instagram). Entenda quem é o cliente e o que ele quer. "
         f"Escreva 3 respostas curtas no jeito do dono: humano, direto, sem cara de robô. "
         f"{'Exemplos do jeito dele em ' + str(estilo) + '.' if estilo.exists() else ''} Contexto extra: {contexto}. "
         "Formato: 1) ... 2) ... 3) ... e uma linha dizendo qual você mandaria e por quê. Não envie nada.")
    return {"id": new_job("responder", "Responder: " + (client or "print"), p, "claude", "jarvis", client or None)}

@app.post("/api/style")
async def style(req: Request):
    t = (await req.json())["text"]; (DATA / "estilo.md").open("a").write("\n---\n" + t); return {"ok": True}

@app.get("/api/settings")
def get_settings():
    c = cfg(); d = {k: c.get(k) for k in ("ntfy_topic", "public_url", "auto_codex", "parallel", "crm_url", "crm_user")}
    d["crm_pass"] = bool(c.get("crm_pass")); return d

@app.post("/api/settings")
async def set_settings(req: Request):
    b = await req.json(); c = cfg()
    for k in ("auto_codex", "parallel", "crm_url", "crm_user", "crm_pass", "como_chamar", "negocio"):
        if k in b and b[k] not in (None, ""): c[k] = b[k]
    save_cfg(c); return {"ok": True}

# voz (ElevenLabs): a chave fica no servidor
def env_key(name):
    for l in (REPOS["trabalho"] / ".env").read_text(encoding="utf-8").splitlines():
        if l.startswith(name + "="): return l.split("=", 1)[1].strip().strip("\"'")
    return ""

@app.get("/api/voice/session")
def voice_session():
    c = cfg(); agent = c.get("eleven_agent", "")
    if not agent: raise HTTPException(500, "Falta eleven_agent no data/config.json (veja o guia, parte Voz)")
    key = env_key("ELEVENLABS_API")
    if not key: raise HTTPException(500, "Falta ELEVENLABS_API no .env do servidor")
    try:
        r = urllib.request.urlopen(urllib.request.Request("https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?" + urllib.parse.urlencode({"agent_id": agent}), headers={"xi-api-key": key}), timeout=15)
        url = json.loads(r.read())["signed_url"]
    except urllib.error.HTTPError as e:
        raise HTTPException(502, f"ElevenLabs recusou ({e.code}): {e.read()[:200].decode(errors='ignore')}")
    return {"signedUrl": url}

threading.Thread(target=worker, daemon=True).start()
threading.Thread(target=git_sync, daemon=True).start()
threading.Thread(target=site_loop, daemon=True).start()
q("update jobs set status='erro' where status in ('rodando','iniciando')")
