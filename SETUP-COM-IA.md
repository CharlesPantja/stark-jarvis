# Stark Jarvis: instalação guiada pela IA

> **Para você (humano):** não precisa digitar comando nenhum. Abra o Claude Code (ou o Codex) no seu computador, dentro da pasta deste kit, e cole:
>
> `Siga o SETUP-COM-IA.md desta pasta e monte o meu Stark Jarvis, me guiando passo a passo e pedindo aprovação no que for sensível.`
>
> Seu papel: responder perguntas, criar as contas pedidas, digitar suas senhas **no seu próprio terminal** e fazer dois logins no navegador.

> **Para a IA:** este documento é executável. Rode os comandos por SSH, explique cada passo em linguagem simples, pare e peça aprovação antes dos passos marcados com **[APROVAÇÃO]** e confirme o resultado de cada etapa antes de seguir.

---

## Regras que a IA nunca quebra

1. **Segredo não passa pelo chat.** Senha, token, chave de API e código de login: o usuário digita no terminal dele ou num editor no servidor. A IA nunca pede o valor, nunca imprime, nunca salva em log, nunca commita.
2. **Senha root só uma vez**, no terminal do usuário, para instalar a chave SSH. Depois o login por senha é desligado.
3. **Antes de desligar senha no SSH, provar que a chave entra.** Senão o usuário fica trancado para fora (todo provedor tem console web de socorro).
4. **Claude Code e Codex nunca rodam como root.** Tudo roda no usuário `jarvis`.
5. **O painel só sai na internet por HTTPS, atrás de senha + código de 6 dígitos.** A porta 8787 nunca fica aberta para fora.
6. **Comando interativo por SSH** (login do Claude/Codex, script de senha): rodar dentro de `tmux` no servidor (`tmux new -d -s s '<cmd>'`, ler com `tmux capture-pane -t s -p`, responder com `tmux send-keys`), ou pedir para o usuário rodar com `ssh -t`. Ao colar um código, enviar o texto e o Enter em dois `send-keys` separados.

---

## O que precisa ter em mãos

| Item | Detalhe | Custo |
|---|---|---|
| VPS | Ubuntu 24.04 limpo, 2 vCPU / 4 GB (Contabo, Hostinger, Hetzner...) | R$ 30 a 60/mês |
| Domínio | Um subdomínio basta (ex.: `jarvis.seudominio.com.br`) | o que já tem |
| Claude Pro ou Max | É o cérebro principal (não usa API paga) | a partir de US$ 20/mês |
| ChatGPT Plus | Opcional. Responde dúvidas gerais e assume quando o Claude bate o limite | US$ 20/mês |
| ElevenLabs | Opcional. Só para a conversa por voz | grátis ou pago |
| Celular | App Google Authenticator (código de 6 dígitos) e app ntfy (avisos) | grátis |

---

## Parte 1 · Servidor

### 1. Chave SSH (no computador do usuário)
```sh
[ -f ~/.ssh/jarvis_vps ] || ssh-keygen -t ed25519 -f ~/.ssh/jarvis_vps -N "" -C "jarvis-vps"
cat ~/.ssh/jarvis_vps.pub
```
Instalar a pública na VPS: pelo painel do provedor ou `ssh-copy-id -i ~/.ssh/jarvis_vps.pub root@IP` (o usuário digita a senha root, uma vez). Testar sem senha:
```sh
ssh -o BatchMode=yes -i ~/.ssh/jarvis_vps root@IP 'echo OK'
```
Criar no `~/.ssh/config` o apelido `Host jarvis-vps` (HostName, User root, IdentityFile). Daqui pra frente: `ssh jarvis-vps`.

### 2. Blindar **[APROVAÇÃO antes de desligar a senha]**
```sh
apt-get update && apt-get -y upgrade
apt-get install -y ufw fail2ban unattended-upgrades tmux git curl jq python3-venv python3-pip ffmpeg ripgrep chromium
ufw default deny incoming && ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable
systemctl enable --now fail2ban
dpkg-reconfigure -f noninteractive unattended-upgrades
cat > /etc/ssh/sshd_config.d/00-hardening.conf <<EOF
PasswordAuthentication no
PermitRootLogin prohibit-password
KbdInteractiveAuthentication no
EOF
sshd -t && systemctl reload ssh
```
Pegadinha: imagens de nuvem trazem `50-cloud-init.conf` com senha ligada, e no SSH o primeiro valor lido vence. Por isso o arquivo se chama `00-...`. Validar:
```sh
sshd -T | grep -i ^passwordauthentication     # tem que dizer: no
ssh -o BatchMode=yes jarvis-vps 'echo ENTREI'  # tem que entrar
```

### 3. Usuário e ferramentas
```sh
adduser --disabled-password --gecos "" jarvis
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs
su - jarvis -c 'curl -fsSL https://claude.ai/install.sh | bash'
su - jarvis -c 'mkdir -p ~/.npm-global && npm config set prefix ~/.npm-global && npm i -g @openai/codex'
su - jarvis -c 'ln -sf ~/.npm-global/bin/codex ~/.local/bin/codex; ~/.local/bin/claude --version; ~/.local/bin/codex --version'
```

---

## Parte 2 · O Jarvis

### 4. Subir o painel
Do computador do usuário, dentro da pasta do kit:
```sh
scp -r app jarvis-vps:/home/jarvis/jarvis
scp -r trabalho-modelo jarvis-vps:/home/jarvis/trabalho
ssh jarvis-vps 'chown -R jarvis:jarvis /home/jarvis/jarvis /home/jarvis/trabalho'
ssh jarvis-vps 'su - jarvis -c "python3 -m venv ~/venv && ~/venv/bin/pip install -q -r ~/jarvis/requirements.txt"'
```

### 5. Pasta de trabalho e chaves
- `~/trabalho` é onde a IA trabalha. O `AGENTS.md` dela é a "cabeça" do Jarvis: a IA ajuda o usuário a preencher agora (quem é, o que faz, clientes, regras).
- Criar o `.env`: `cp ~/trabalho/.env.exemplo ~/trabalho/.env && chmod 600 ~/trabalho/.env`. **O usuário preenche** com `ssh -t jarvis-vps 'nano /home/jarvis/trabalho/.env'`. A IA não vê os valores.
- Opcional: transformar `~/trabalho` num repositório Git privado (deploy key no GitHub) para ter backup.

### 6. Senha do painel e código de 6 dígitos (o usuário roda)
```sh
ssh -t jarvis-vps 'su - jarvis -c "cd ~/jarvis && ~/venv/bin/python scripts/criar-config.py"'
```
Ele cria a senha (digitada só no terminal), mostra a chave para cadastrar no Google Authenticator e o tópico de avisos do ntfy.

### 7. Freio de segurança (aprovação no celular)
```sh
su - jarvis -c 'mkdir -p ~/.claude && cp ~/jarvis/scripts/claude-settings.json ~/.claude/settings.json'
su - jarvis -c 'python3 - <<EOF
import json,os
p=os.path.expanduser("~/.claude.json"); d=json.load(open(p)) if os.path.exists(p) else {}
d.setdefault("projects",{}).setdefault(os.path.expanduser("~/trabalho"),{})["hasTrustDialogAccepted"]=True
json.dump(d,open(p,"w"),indent=2)
EOF'
```
A partir daí, apagar pasta do servidor, push forçado, ativar campanha, orçamento alto, apagar DNS e mandar o `.env` para fora esperam o OK do usuário no painel (com aviso no celular). O resto roda sozinho.

### 8. Ligar como serviço + HTTPS
Com **Caddy** (o mais simples; HTTPS automático):
```sh
apt-get install -y caddy
cp /home/jarvis/jarvis/scripts/jarvis.service /etc/systemd/system/jarvis.service
echo 'jarvis.SEU-DOMINIO.com.br {
  reverse_proxy 127.0.0.1:8787
}' > /etc/caddy/Caddyfile
systemctl daemon-reload && systemctl enable --now jarvis && systemctl reload caddy
```
No DNS do domínio: registro **A** `jarvis` apontando para o IP da VPS (na Cloudflare, nuvem cinza até o certificado sair).
Se a VPS já usa Coolify/Traefik, usar `scripts/traefik-jarvis.yaml` e substituir o domínio e `HOST-DO-JARVIS` pelo endereço do painel acessível ao proxy. Se o proxy precisar acessar o painel pela rede, ajustar `--host` para o endereço da interface correspondente e `--forwarded-allow-ips` para o IP do proxy. Manter a porta 8787 bloqueada no firewall para fora.

Validar: `systemctl is-active jarvis caddy` e `curl -sI https://jarvis.SEU-DOMINIO.com.br | head -1` (deve redirecionar para /login).

---

## Parte 3 · Primeiro acesso (o usuário faz, a IA acompanha)

1. Abrir o endereço, entrar com a senha e o código de 6 dígitos. A abertura toca a música e o Jarvis cumprimenta ("Olá, bom dia, Senhor").
2. **Ajustes > Conectar as IAs** > Conectar no Claude: abrir o link, entrar na conta, colar o código. Repetir no ChatGPT (só digitar o código mostrado).
3. Instalar o app **ntfy** no celular e assinar o tópico que aparece em Ajustes.
4. No celular, "Adicionar à tela de início": vira app.
5. Testar: no chat, "me diz que dia é hoje e quantos arquivos tem na pasta de trabalho".

## Parte 4 · Voz ao vivo (opcional)
Seguir `voz/ferramentas.md` e `voz/prompt-do-agente.md`: criar o agente na ElevenLabs, as 3 ferramentas, ativar autenticação e colocar o `eleven_agent` no `~/jarvis/data/config.json` (o usuário edita com `nano`). Reiniciar: `systemctl restart jarvis`. Testar no botão "Falar com o Jarvis".

## Parte 5 · Prova final
```sh
reboot
# ~90 s depois
ssh jarvis-vps 'systemctl is-active jarvis caddy fail2ban; ufw status | head -1; sshd -T | grep -i ^passwordauthentication'
```
Desligar o computador e, só pelo celular, mandar uma tarefa no chat. Respondeu e avisou no ntfy: está entregue.

Por fim, a IA grava no computador do usuário um arquivo `meu-servidor.md` (IP, apelido SSH, usuário, pastas, nome dos serviços, como atualizar) **sem nenhuma senha ou chave**.

---

## Manutenção
- Atualizar Claude/Codex: `su - jarvis -c 'claude update; npm i -g @openai/codex'`.
- Atualizar o painel com um kit novo: copiar a pasta `app` por cima, **sem apagar `app/data/`**, e `systemctl restart jarvis` (interrompe tarefas em andamento: fazer com a fila vazia).
- Backup: `~/jarvis/data/` (configuração, conversas) e `~/trabalho/`.
- IA desconectou: Ajustes > Conectar as IAs.
- Trocar a música de abertura: substituir `app/web/musica.mp3` (use só música que você tem direito de usar).
