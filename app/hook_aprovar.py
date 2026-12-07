#!/usr/bin/env python3
"""Hook PreToolUse do Claude Code no servidor: libera tudo, menos casos extremos,
que esperam a aprovação do dono no Jarvis (com notificação no celular)."""
import json, os, re, sys, time, urllib.request

EXTREMOS = [
    (r"rm\s+-[a-z]*r[a-z]*f?\s+(/|~|\$HOME|/home|/srv|/root)(\s|$)", "apagar pasta inteira do servidor"),
    (r"git\s+push\s+.*(--force|-f\b)", "push forçado no git"),
    (r"git\s+(reset\s+--hard\s+origin|clean\s+-[a-z]*f)", "descartar trabalho no git"),
    (r"(mkfs|dd\s+if=|shutdown|reboot|systemctl\s+(stop|disable)\s+(docker|ssh))", "comando que derruba o servidor"),
    (r"(drop\s+(table|database)|truncate\s+table)", "apagar banco de dados"),
    (r"docker\s+(rm|volume\s+rm|system\s+prune)", "apagar containers/volumes (CRMs)"),
    (r"(-X\s*DELETE|method\s*=\s*['\"]DELETE|requests\.delete|\.delete\(\)).*(graph\.facebook|googleads|cloudflare|api\.github)", "apagar algo numa conta (Meta, Google, Cloudflare, GitHub)"),
    (r"(daily_budget|lifetime_budget|amount_micros|budget)\D{0,40}\d{5,}", "orçamento alto em campanha"),
    (r"status['\"]?\s*[:=]\s*['\"]?(ACTIVE|ENABLED)", "ativar campanha (começa a gastar)"),
    (r"(wrangler\s+delete|zones/[^ ]+/dns_records/[^ ]+.*DELETE)", "apagar site ou DNS"),
    (r"(scp|rsync|curl[^|;]*(-d|-F|--data|-T|--upload-file)\s*@?)[^|;]*\.env\b|cat\s+[^|;]*\.env\b[^;]*\|\s*(curl|nc|ssh)|\.env\b[^;]*\|\s*(curl|nc)\b", "enviar o .env para fora"),
    (r"gh\s+repo\s+(delete|edit\s+.*--visibility\s+public)", "apagar ou tornar público um repositório"),
]

def main():
    data = json.load(sys.stdin)
    job = os.environ.get("JARVIS_JOB")
    if not job: return  # fora do Jarvis, não interfere
    txt = json.dumps(data.get("tool_input", {}), ensure_ascii=False)
    hit = next((motivo for pat, motivo in EXTREMOS if re.search(pat, txt, re.I | re.S)), None)
    if not hit: return
    base, tok = os.environ.get("JARVIS_URL", "http://127.0.0.1:8787"), os.environ.get("JARVIS_INTERNAL", "")
    def call(path, body=None):
        req = urllib.request.Request(base + path, json.dumps(body).encode() if body else None, {"x-internal": tok, "content-type": "application/json"})
        return json.loads(urllib.request.urlopen(req, timeout=15).read())
    aid = call("/internal/approval", {"job": int(job), "tool": data.get("tool_name"), "detail": txt[:3000], "reason": hit})["id"]
    fim = time.time() + 30 * 60
    while time.time() < fim:
        st = call(f"/internal/approval/{aid}")["status"]
        if st != "pendente":
            dec = "allow" if st == "aprovado" else "deny"
            print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": dec,
                  "permissionDecisionReason": f"Dono {st} no Jarvis: {hit}"}}))
            return
        time.sleep(4)
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
          "permissionDecisionReason": f"Sem aprovação em 30 min: {hit}. Pule essa ação e siga com o resto."}}))

if __name__ == "__main__":
    main()
