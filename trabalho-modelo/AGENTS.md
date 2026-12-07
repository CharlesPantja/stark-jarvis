# Instruções do meu Jarvis

> Este é o arquivo que a IA lê antes de qualquer tarefa. Preencha com o seu jeito. Quanto mais claro, melhor ela trabalha.
> O CLAUDE.md só aponta pra cá. Nunca escreva instrução no CLAUDE.md.

## Quem sou eu
- Nome / como me chamar: <preencha>
- O que eu faço: <ex.: gestor de tráfego para clínicas em Goiânia>
- Meus clientes: cada um tem uma pasta em `clientes/<nome-do-cliente>/` com um `contexto.md`.

## Como eu gosto
- Responder em português do Brasil, curto, direto e com o resultado.
- <ex.: nunca usar emoji> <ex.: preço sempre com parcelamento>
- Antes de gastar dinheiro (ativar campanha, aumentar orçamento), perguntar.

## Onde fica cada coisa
```
clientes/    uma pasta por cliente (contexto.md, criativos, relatórios)
imagens/     toda imagem gerada por IA
relatorios/  relatórios prontos
.claude/skills/  skills (uma pasta por skill, com SKILL.md)
```
- Chaves e tokens: só no `.env` desta pasta. Nunca imprimir, nunca commitar.
- Nomes de arquivo e pasta: minúsculo, com hífen, sem acento.

## Regras fixas
- <adicione aqui o que você repete toda hora. Ex.: "toda campanha nova nasce pausada">
