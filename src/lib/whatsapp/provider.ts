export interface WhatsAppSendResult {
  ok: boolean;
  provider: string;
  providerMessageId?: string | null;
  error?: string;
}

export interface WhatsAppSendMessageInput {
  toJid: string;
  text: string;
  metadata?: Record<string, unknown>;
}

/**
 * Interface modular de provedor WhatsApp.
 * Permite trocar Evolution API por Meta Cloud API, Z-API ou outro provedor sem alterar regras de negócio.
 */
export interface WhatsAppProvider {
  readonly name: string;
  sendMessage(input: WhatsAppSendMessageInput): Promise<WhatsAppSendResult>;
}

/**
 * Adaptador direto para Evolution API v1/v2 (`POST /message/sendText/{instance}`).
 */
export class EvolutionApiProvider implements WhatsAppProvider {
  readonly name = 'evolution';

  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly instanceName: string;

  constructor(config?: {
    baseUrl?: string;
    apiKey?: string;
    instanceName?: string;
  }) {
    this.baseUrl = (config?.baseUrl || process.env.EVOLUTION_API_URL || '').replace(
      /\/$/,
      ''
    );
    this.apiKey = config?.apiKey || process.env.EVOLUTION_API_KEY || '';
    this.instanceName =
      config?.instanceName || process.env.EVOLUTION_INSTANCE_NAME || '';
  }

  isConfigured(): boolean {
    return Boolean(this.baseUrl && this.apiKey && this.instanceName);
  }

  async sendMessage(
    input: WhatsAppSendMessageInput
  ): Promise<WhatsAppSendResult> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        provider: this.name,
        error:
          'Variáveis EVOLUTION_API_URL, EVOLUTION_API_KEY ou EVOLUTION_INSTANCE_NAME não configuradas.',
      };
    }

    try {
      const endpoint = `${this.baseUrl}/message/sendText/${encodeURIComponent(
        this.instanceName
      )}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: this.apiKey,
        },
        body: JSON.stringify({
          number: input.toJid,
          text: input.text,
          options: { delay: 400, presence: 'composing' },
        }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          provider: this.name,
          error: `Evolution API HTTP ${res.status}: ${
            body?.message || body?.error || 'falha no envio'
          }`,
        };
      }

      const msgId =
        body?.key?.id || body?.messageId || body?.id || null;

      return {
        ok: true,
        provider: this.name,
        providerMessageId: msgId ? String(msgId) : null,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: this.name,
        error: err?.message || 'Erro de rede ao conectar na Evolution API.',
      };
    }
  }

  /**
   * Consulta na Evolution API os JIDs e LIDs (@lid) reais correspondentes a uma lista de telefones.
   */
  async lookupNumbers(
    numbers: string[]
  ): Promise<Array<{ number: string; jid?: string; lid?: string; exists?: boolean }>> {
    if (!this.isConfigured() || numbers.length === 0) return [];
    try {
      const endpoint = `${this.baseUrl}/chat/whatsappNumbers/${encodeURIComponent(
        this.instanceName
      )}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: this.apiKey,
        },
        body: JSON.stringify({ numbers }),
      });
      if (!res.ok) return [];
      const data = await res.json().catch(() => []);
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }
}

/**
 * Adaptador que delega o envio ao workflow do n8n via Webhook autenticado.
 */
export class N8nWebhookProvider implements WhatsAppProvider {
  readonly name = 'n8n';

  private readonly webhookUrl: string;
  private readonly secret: string;

  constructor(config?: { webhookUrl?: string; secret?: string }) {
    this.webhookUrl =
      config?.webhookUrl || process.env.N8N_WHATSAPP_OUTBOX_WEBHOOK_URL || '';
    this.secret =
      config?.secret || process.env.WHATSAPP_INTEGRATION_SECRET || '';
  }

  isConfigured(): boolean {
    return Boolean(this.webhookUrl);
  }

  async sendMessage(
    input: WhatsAppSendMessageInput
  ): Promise<WhatsAppSendResult> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        provider: this.name,
        error: 'Variável N8N_WHATSAPP_OUTBOX_WEBHOOK_URL não configurada.',
      };
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (this.secret) {
        headers['x-webhook-secret'] = this.secret;
      }

      const res = await fetch(this.webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to: input.toJid,
          text: input.text,
          metadata: input.metadata || {},
        }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          provider: this.name,
          error: `n8n webhook HTTP ${res.status}: ${body?.message || 'erro'}`,
        };
      }

      return {
        ok: true,
        provider: this.name,
        providerMessageId: body?.provider_message_id || body?.id || null,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: this.name,
        error: err?.message || 'Erro de rede ao acionar webhook n8n.',
      };
    }
  }
}

/**
 * Factory do provedor ativo conforme variável de ambiente WHATSAPP_PROVIDER.
 */
export function createWhatsAppProvider(): WhatsAppProvider {
  const mode = (process.env.WHATSAPP_PROVIDER || 'n8n').trim().toLowerCase();
  if (mode === 'evolution') {
    return new EvolutionApiProvider();
  }
  return new N8nWebhookProvider();
}
