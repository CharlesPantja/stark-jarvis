# Stark Jarvis

Seu assistente de IA rodando 24 horas num servidor seu, com painel no celular e no computador.

## Por onde começar
1. Abra o **GUIA.html** (duplo clique) e veja o que vai precisar.
2. Abra o **Claude Code** dentro desta pasta e cole:

   > Siga o SETUP-COM-IA.md desta pasta e monte o meu Stark Jarvis, me guiando passo a passo e pedindo aprovação no que for sensível.

3. Responda o que ele perguntar. Senhas e chaves você digita no seu terminal, nunca no chat.

## O que tem aqui
- `GUIA.html`: o guia visual.
- `SETUP-COM-IA.md`: o roteiro que a sua IA segue.
- `app/`: o painel.
- `trabalho-modelo/`: a pasta onde a IA trabalha (preencha o AGENTS.md com o seu jeito).
- `voz/`: como criar o agente de voz na ElevenLabs.

A música de abertura (`app/web/musica.mp3`) e as saudações ("Olá, bom dia, Senhor") já vêm prontas. Pode trocar a música por outra que você tenha direito de usar.

## Baixar

```sh
git clone https://github.com/CharlesPantja/stark-jarvis.git
```

Ou use **Code > Download ZIP** nesta página.

## Segurança
Este repositório não tem nenhuma chave. As suas ficam só no seu servidor (`~/trabalho/.env` e `app/data/config.json`, que nunca vão pro Git).
