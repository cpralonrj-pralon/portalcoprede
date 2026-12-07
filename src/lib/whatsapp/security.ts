import crypto from 'crypto';

/**
 * Comparação em tempo constante para impedir timing attacks na validação do segredo de webhook.
 */
export function safeCompareSecret(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const bufA = Buffer.from(provided, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Extrai e valida o segredo de integração enviado pelo n8n / Evolution API.
 * Aceita headers `x-webhook-secret`, `x-api-key` ou `Authorization: Bearer <secret>`.
 */
export function verifyIntegrationSecret(request: Request): {
  valid: boolean;
  configured: boolean;
} {
  const expected = (process.env.WHATSAPP_INTEGRATION_SECRET || '').trim();
  if (!expected) {
    return { valid: false, configured: false };
  }

  const headerSecret =
    request.headers.get('x-webhook-secret') ||
    request.headers.get('x-api-key') ||
    '';

  const authHeader = request.headers.get('authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  const provided = headerSecret.trim() || bearerToken;
  return {
    valid: safeCompareSecret(provided, expected),
    configured: true,
  };
}
