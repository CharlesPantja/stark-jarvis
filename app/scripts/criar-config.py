"""Cria o data/config.json do Stark Jarvis: senha do painel, código de 6 dígitos (autenticador) e seus dados.
Rode no servidor, como o usuário jarvis:  cd ~/jarvis && ~/venv/bin/python scripts/criar-config.py
A senha é digitada por você no terminal e nunca aparece na tela nem fica salva em texto.
"""
import getpass, hashlib, json, os, secrets, sys
from pathlib import Path
import pyotp

DATA = Path(__file__).resolve().parent.parent / "data"; DATA.mkdir(exist_ok=True)
CFG = DATA / "config.json"
c = json.loads(CFG.read_text()) if CFG.exists() else {}

def pergunta(txt, padrao=""):
    r = input(f"{txt}{f' [{padrao}]' if padrao else ''}: ").strip()
    return r or padrao

print("\n== Stark Jarvis: configuração inicial ==\n")
while True:
    s1 = getpass.getpass("Crie a senha do painel (mín. 10 caracteres): ")
    if len(s1) < 10: print("Muito curta."); continue
    if s1 != getpass.getpass("Repita a senha: "): print("Não bateu. De novo."); continue
    break
salt = os.urandom(16)
c["password_hash"] = salt.hex() + "$" + hashlib.scrypt(s1.encode(), salt=salt, n=2**14, r=8, p=1).hex()
c.setdefault("totp_secret", pyotp.random_base32())
c.setdefault("session_secret", secrets.token_hex(32))
c.setdefault("internal_token", secrets.token_hex(24))
c.setdefault("ntfy_topic", "jarvis-" + secrets.token_hex(10))
c["public_url"] = pergunta("Endereço do painel (ex.: https://jarvis.seudominio.com.br)", c.get("public_url", ""))
c["como_chamar"] = pergunta("Como o Jarvis deve te chamar", c.get("como_chamar", "Senhor"))
c["negocio"] = pergunta("Em uma linha, o que você faz (ex.: advogado em Goiânia, gestor de tráfego)", c.get("negocio", ""))
c.setdefault("auto_codex", True); c.setdefault("parallel", 1)
CFG.write_text(json.dumps(c, indent=2, ensure_ascii=False)); os.chmod(CFG, 0o600)

print("\nPronto. Agora cadastre o código de 6 dígitos no Google Authenticator (ou Authy):")
print("  Toque em + > Inserir chave de configuração e digite esta chave:\n")
print("  ", c["totp_secret"], "\n")
print("Tópico de avisos no celular (app ntfy):", c["ntfy_topic"])
