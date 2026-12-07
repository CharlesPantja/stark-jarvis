# Ferramentas do agente de voz

Em ElevenLabs > Agents > seu agente > Tools > Add tool > **Client tool**. Crie as três abaixo exatamente com estes nomes (o painel procura por eles). Marque "Wait for response" em todas.

| Nome | Descrição | Parâmetros |
|---|---|---|
| `criar_tarefa` | Cria uma tarefa no painel Jarvis para o Claude/ChatGPT executar no computador. | `pedido` (string, obrigatório): o pedido completo em português. `cliente` (string, opcional): nome do cliente. |
| `abrir_tela` | Abre uma tela do painel. | `tela` (string, obrigatório): home, chats, prospeccao, previas, crm, clientes, trafego, sites, mensagens, responder, imagens, tarefas, aprovacoes ou ajustes. |
| `status_jarvis` | Diz quantas tarefas estão rodando, na fila, aprovações pendentes e o uso do Claude e do ChatGPT. | nenhum |

Depois, em **Security**, ative "Enable authentication" (o painel gera um link assinado a cada conversa, então ninguém de fora usa o seu agente).

Copie o **Agent ID** (começa com `agent_`) e coloque em `eleven_agent` no `~/jarvis/data/config.json`. A chave da API vai em `ELEVENLABS_API` no `~/trabalho/.env`.
