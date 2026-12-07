# Guia Técnico — Integração WhatsApp (Portal COP Rede ↔ n8n ↔ Evolution API)

## 1. Arquitetura Bidirecional

```text
SAÍDA (Notificações Automáticas):
PORTAL COP REDE → SUPABASE (rx_eventos_outbox) → n8n (Schedule / Webhook) → EVOLUTION API → GRUPO WHATSAPP

ENTRADA (Comandos dos Solicitantes no Grupo):
GRUPO WHATSAPP → EVOLUTION API (Webhook) → n8n → PORTAL COP REDE (/api/integracoes/whatsapp/webhook) → EVOLUTION API (Resposta)
```

---

## 2. Variáveis de Ambiente (Railway / `.env.local`)

Configure no painel **Variables** do serviço no Railway (nunca salve segredos no código):

| Variável | Descrição |
| :--- | :--- |
| `WHATSAPP_INTEGRATION_SECRET` | Segredo compartilhado enviado pelo n8n no header `x-webhook-secret` |
| `WHATSAPP_PROVIDER` | `n8n` (padrão) ou `evolution` (para despacho direto pelo servidor) |
| `N8N_WHATSAPP_OUTBOX_WEBHOOK_URL` | URL do Webhook n8n (usado se `WHATSAPP_PROVIDER=n8n` com `dispatch`) |
| `EVOLUTION_API_URL` | Base URL da Evolution API (ex.: `https://evolution.seudominio.com`) |
| `EVOLUTION_API_KEY` | API Key global/instância da Evolution API |
| `EVOLUTION_INSTANCE_NAME` | Nome da instância conectada no WhatsApp |
| `WHATSAPP_DEFAULT_GROUP_JID` | JID fallback opcional (ex.: `120363000000000000@g.us`) caso uma regional não tenha grupo específico |
| `NEXT_PUBLIC_APP_URL` | URL pública do Portal COP Rede no Railway (usada nos links das mensagens) |

> **Dica**: o grupo WhatsApp de cada regional (`CO`, `MG`, `NO`, `NE`, `RJ`, `ES`, `BA`, `SE`) e o vínculo WhatsApp de cada colaborador são configurados diretamente no portal em **Administração → Escopos RX / WhatsApp**.

---

## 3. Workflow 1 no n8n — Envio de Notificações (Outbox → Evolution API)

1. **Trigger**: `Schedule Trigger` a cada **10 ou 15 segundos**.
2. **HTTP Request (Buscar pendentes)**:
   - Método: `GET`
   - URL: `https://<SEU-PORTAL>/api/integracoes/whatsapp/outbox?limit=20`
   - Header: `x-webhook-secret: {{ $env.WHATSAPP_INTEGRATION_SECRET }}`
   - *A API já marca os eventos como `PROCESSANDO` com proteção contra envio duplicado.*
3. **Split In Batches / Item Lists**: iterar sobre `events[]` (filtrando itens onde `destino_efetivo_jid` não está vazio).
4. **HTTP Request (Evolution API — `sendText`)**:
   - Método: `POST`
   - URL: `{{ $env.EVOLUTION_API_URL }}/message/sendText/{{ $env.EVOLUTION_INSTANCE_NAME }}`
   - Header: `apikey: {{ $env.EVOLUTION_API_KEY }}`
   - Body JSON:
     ```json
     {
       "number": "{{ $json.destino_efetivo_jid }}",
       "text": "{{ $json.mensagem_formatada }}"
     }
     ```
5. **HTTP Request (Confirmar Entrega — ACK)**:
   - Método: `POST`
   - URL: `https://<SEU-PORTAL>/api/integracoes/whatsapp/outbox`
   - Header: `x-webhook-secret: {{ $env.WHATSAPP_INTEGRATION_SECRET }}`
   - Body JSON (em caso de sucesso):
     ```json
     {
       "action": "ack",
       "event_id": "{{ $json.id }}",
       "success": true,
       "provider_message_id": "{{ $json.key.id }}"
     }
     ```
   - Em caso de falha no envio, enviar `success: false` e `error: "{{ $json.error }}"` — o portal aplicará retry com backoff exponencial automaticamente.

---

## 4. Workflow 2 no n8n — Bot Interativo (Evolution API → Portal COP Rede)

*(O endpoint `/api/integracoes/whatsapp/webhook` será ativado na Fase 8.)*

1. **Evolution API**: configurar o webhook de `MESSAGES_UPSERT` apontando para o **Webhook Trigger** do n8n.
2. **n8n → Portal COP Rede**:
   - `POST https://<SEU-PORTAL>/api/integracoes/whatsapp/webhook`
   - Header: `x-webhook-secret: {{ $env.WHATSAPP_INTEGRATION_SECRET }}`
   - Encaminhar o payload original da Evolution API (ou normalizado com `message_id`, `group_jid`, `participant_jid`, `text`).
3. **Resposta no Grupo**: se o portal retornar `{ "reply": "..." }`, enviar `reply` de volta ao `group_jid` via Evolution API (`sendText`).
