---
name: exemplo-relatorio
description: Modelo de skill. Gera um relatório simples de um cliente em HTML. Use quando pedirem "relatório do cliente X". Copie esta pasta para criar as suas.
---

# Relatório de cliente (modelo)

1. Leia `clientes/<cliente>/contexto.md` pra saber o que o cliente vende e quais contas ele tem.
2. Puxe os números do período pedido (Meta Ads, Google Ads, site) com as chaves do `.env`.
3. Monte um HTML em `relatorios/<cliente>-AAAA-MM.html` com: resumo em 3 linhas, números principais, o que melhorou, o que piorou e próximos passos.
4. Responda com o caminho do arquivo.

Dica: peça ao Jarvis "transforma o que a gente acabou de fazer numa skill" sempre que repetir uma tarefa.
