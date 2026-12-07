import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { dispatchPendingOutboxEvents } from '../src/lib/whatsapp/outbox';

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env.local'));
loadEnvFile(path.resolve(process.cwd(), '.env.production'));

// Garante provedor direto Evolution API no worker local
if (process.env.EVOLUTION_API_URL && process.env.EVOLUTION_API_KEY) {
  process.env.WHATSAPP_PROVIDER = 'evolution';
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const EVOLUTION_URL = process.env.EVOLUTION_API_URL || '';
const EVOLUTION_INSTANCE = process.env.EVOLUTION_INSTANCE_NAME || '';
const INTERVAL_MS = Math.max(
  2000,
  Number(process.env.WHATSAPP_BRIDGE_INTERVAL_MS || 5000)
);

function nowBr(): string {
  return new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    '[ERRO] NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausente em .env.local'
  );
  process.exit(1);
}

if (!EVOLUTION_URL || !EVOLUTION_INSTANCE || !process.env.EVOLUTION_API_KEY) {
  console.error(
    '[ERRO] EVOLUTION_API_URL, EVOLUTION_API_KEY ou EVOLUTION_INSTANCE_NAME ausente em .env.local'
  );
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let running = false;
let stopping = false;

async function tick() {
  if (running || stopping) return;
  running = true;
  try {
    const res = await dispatchPendingOutboxEvents(admin, 20);
    if (res.processed > 0) {
      console.log(
        `[${nowBr()}] Outbox processada: ${res.sent} enviada(s), ${res.failed} falha(s)`
      );
      for (const item of res.results) {
        if (item.ok) {
          console.log(`   ✓ ${item.protocolo} (${item.id})`);
        } else {
          console.error(`   ✗ ${item.protocolo} (${item.id}): ${item.error}`);
        }
      }
    }
  } catch (err: any) {
    console.error(`[${nowBr()}] Erro ao consultar/despachar outbox:`, err?.message || err);
  } finally {
    running = false;
    if (!stopping) {
      setTimeout(tick, INTERVAL_MS);
    }
  }
}

console.log(`[${nowBr()}] Ponte WhatsApp Outbox iniciada!`);
console.log(`  • Supabase Principal : ${SUPABASE_URL}`);
console.log(`  • Evolution API      : ${EVOLUTION_URL} (instância: ${EVOLUTION_INSTANCE})`);
console.log(`  • Intervalo polling  : ${INTERVAL_MS / 1000}s`);
console.log('  • Aguardando novos eventos do Portal (Railway ou Local)...');

process.on('SIGINT', () => {
  stopping = true;
  console.log(`\n[${nowBr()}] Encerrando ponte WhatsApp Outbox...`);
  process.exit(0);
});

process.on('SIGTERM', () => {
  stopping = true;
  process.exit(0);
});

tick();
