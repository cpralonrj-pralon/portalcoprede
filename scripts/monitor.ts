import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

// Função para carregar variáveis de .env.local se não estiverem no ambiente
function carregarEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (fs.existsSync(envPath)) {
    const conteudo = fs.readFileSync(envPath, 'utf8');
    conteudo.split('\n').forEach((linha) => {
      const match = linha.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const chave = match[1];
        let valor = match[2] || '';
        valor = valor.trim().replace(/^['"]|['"]$/g, '');
        if (!process.env[chave]) {
          process.env[chave] = valor;
        }
      }
    });
  }
}

carregarEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://qmveyxfqcqebgsfudjye.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.error('❌ ERRO: A variável SUPABASE_SERVICE_ROLE_KEY não foi encontrada no .env.local ou nas variáveis do sistema.');
  process.exit(1);
}

const ARQUIVO_SAIDA = path.resolve(process.cwd(), 'dados_capturados_monitoramento.txt');
const ARQUIVO_CACHE = path.resolve(process.cwd(), '.monitor_cache.json');
const INTERVALO_SEGUNDOS = 10;

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Cache em memória dos registros conhecidos: Map<id, dados_serializados>
let cacheRegistros = new Map<string, any>();
let baselineInicialCarregado = false;

// Carrega cache persistido se existir
if (fs.existsSync(ARQUIVO_CACHE)) {
  try {
    const cacheSalvo = JSON.parse(fs.readFileSync(ARQUIVO_CACHE, 'utf8'));
    Object.keys(cacheSalvo).forEach((id) => {
      cacheRegistros.set(id, cacheSalvo[id]);
    });
    baselineInicialCarregado = true;
    console.log(`📦 Cache persistido carregado com ${cacheRegistros.size} registro(s) anterior(es).`);
  } catch (err: any) {
    console.warn(`⚠️ Não foi possível ler o cache persistido: ${err.message}`);
  }
}

function salvarCacheEmDisco() {
  const objCache: Record<string, any> = {};
  cacheRegistros.forEach((val, key) => {
    objCache[key] = val;
  });
  fs.writeFileSync(ARQUIVO_CACHE, JSON.stringify(objCache, null, 2), 'utf8');
}

console.log('====================================================');
console.log('🚀 MONITOR REATIVO COP REDE (APENAS NOVOS / ALTERADOS)');
console.log(`⏱️  Varredura: a cada ${INTERVALO_SEGUNDOS} segundos`);
console.log(`📁 Gravação de teste: ${ARQUIVO_SAIDA}`);
console.log('====================================================\n');

// Função preparada para enviar para a chamada externa
export async function enviarParaChamada(eventos: any[]) {
  // TODO: Quando a chamada/API externa estiver criada, descomente o bloco abaixo:
  /*
  const ENDPOINT_CHAMADA = process.env.WEBHOOK_DESTINO_URL || 'https://seu-endpoint.com/api/receber';
  try {
    const res = await fetch(ENDPOINT_CHAMADA, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(eventos)
    });
    console.log(`[CHAMADA EXTERNA] Status de envio: ${res.status}`);
  } catch (err: any) {
    console.error(`[CHAMADA EXTERNA ERRO] Falha ao enviar: ${err.message}`);
  }
  */
  console.log(`[CHAMADA EXTERNA] 📡 Transmitindo ${eventos.length} alteração(ões)/novo(s) registro(s) para a chamada.`);
}

// Compara campos relevantes para identificar alterações precisas
function identificarDiferencas(antigo: any, novo: any): string[] {
  const camposMonitorados: { campo: string; label: string }[] = [
    { campo: 'status', label: 'Status' },
    { campo: 'responsavel_id', label: 'Responsável/Operador' },
    { campo: 'prioridade', label: 'Prioridade' },
    { campo: 'impacto', label: 'Impacto' },
    { campo: 'node', label: 'Node' },
    { campo: 'metragem', label: 'Metragem' },
    { campo: 'descricao', label: 'Descrição' },
    { campo: 'solucao', label: 'Solução' },
    { campo: 'tipo_problema_id', label: 'Tipo de Problema' },
    { campo: 'rota_id', label: 'Rota' },
    { campo: 'cidade_id', label: 'Cidade' },
    { campo: 'prazo_sla', label: 'Prazo SLA' },
    { campo: 'concluido_em', label: 'Data Conclusão' },
  ];

  const alteracoes: string[] = [];

  for (const item of camposMonitorados) {
    const vAntigo = antigo[item.campo];
    const vNovo = novo[item.campo];
    if (String(vAntigo ?? '') !== String(vNovo ?? '')) {
      alteracoes.push(`${item.label}: "${vAntigo ?? 'vazio'}" ➔ "${vNovo ?? 'vazio'}"`);
    }
  }

  // Se atualizou updated_at mas não caiu em nenhum campo acima
  if (alteracoes.length === 0 && antigo.updated_at !== novo.updated_at) {
    alteracoes.push(`Registro atualizado em: ${novo.updated_at}`);
  }

  return alteracoes;
}

let ciclo = 0;

async function monitorarBanco() {
  ciclo++;
  const agora = new Date();
  const timestampFormatado = agora.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

  try {
    const { data: solicitacoes, error } = await supabase
      .from('solicitacoes')
      .select(`
        id,
        protocolo,
        status,
        prioridade,
        impacto,
        node,
        metragem,
        descricao,
        contato,
        clientes_impactados,
        solucao,
        solicitante_id,
        responsavel_id,
        cidade_id,
        rota_id,
        tipo_problema_id,
        prazo_sla,
        iniciado_em,
        concluido_em,
        created_at,
        updated_at,
        cidades ( nome, uf ),
        rotas ( codigo, nome ),
        tipos_problema ( nome ),
        solicitante:profiles!solicitante_id ( nome_completo, email, matricula ),
        responsavel:profiles!responsavel_id ( nome_completo, email )
      `)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error(`[${timestampFormatado}] [Ciclo ${ciclo}] ❌ Erro ao consultar banco:`, error.message);
      return;
    }

    // Se é a primeira execução e o cache estava vazio, carregamos a baseline
    if (!baselineInicialCarregado) {
      solicitacoes?.forEach((sol: any) => {
        cacheRegistros.set(sol.id, sol);
      });
      baselineInicialCarregado = true;
      salvarCacheEmDisco();
      console.log(`[${timestampFormatado}] [Ciclo ${ciclo}] 🎯 Baseline inicial sincronizada (${cacheRegistros.size} registros existentes).`);
      console.log(`[${timestampFormatado}] 👂 Monitorando ativamente por novos registros ou alterações a cada ${INTERVALO_SEGUNDOS}s...\n`);
      return;
    }

    // Verifica alterações e novidades
    const eventosDetectados: Array<{
      tipo: 'NOVO_REGISTRO' | 'ALTERACAO';
      registro: any;
      alteracoes?: string[];
    }> = [];

    solicitacoes?.forEach((sol: any) => {
      if (!cacheRegistros.has(sol.id)) {
        // Novo registro inserido
        eventosDetectados.push({
          tipo: 'NOVO_REGISTRO',
          registro: sol,
        });
        cacheRegistros.set(sol.id, sol);
      } else {
        const registroAnterior = cacheRegistros.get(sol.id);
        const mudancas = identificarDiferencas(registroAnterior, sol);
        if (mudancas.length > 0) {
          // Registro alterado
          eventosDetectados.push({
            tipo: 'ALTERACAO',
            registro: sol,
            alteracoes: mudancas,
          });
          cacheRegistros.set(sol.id, sol);
        }
      }
    });

    if (eventosDetectados.length === 0) {
      // Nenhuma alteração no período de 10s
      console.log(`[${timestampFormatado}] [Ciclo ${ciclo}] 💤 Nenhuma alteração ou novo registro detectado.`);
      return;
    }

    // Há alterações ou novos registros!
    console.log(`[${timestampFormatado}] [Ciclo ${ciclo}] ⚡ Detectadas ${eventosDetectados.length} novidade(s)/alteração(ões)!`);
    salvarCacheEmDisco();

    // Prepara o bloco de texto para gravação no arquivo txt
    const separador = '--------------------------------------------------------------------------------\n';
    let blocoTexto = `\n================================================================================\n`;
    blocoTexto += `NOVA CAPTURA DE EVENTO - ${timestampFormatado} (Ciclo #${ciclo})\n`;
    blocoTexto += `Total de eventos detectados: ${eventosDetectados.length}\n`;
    blocoTexto += `================================================================================\n`;

    eventosDetectados.forEach((evento, idx) => {
      const sol = evento.registro;
      blocoTexto += `[#${idx + 1}] EVENTO: [${evento.tipo === 'NOVO_REGISTRO' ? 'NOVO REGISTRO' : 'ALTERAÇÃO DE REGISTRO'}]\n`;
      blocoTexto += `     PROTOCOLO: ${sol.protocolo || 'N/A'}\n`;
      blocoTexto += `     ID: ${sol.id}\n`;
      
      if (evento.tipo === 'ALTERACAO' && evento.alteracoes) {
        blocoTexto += `     CAMPOS ALTERADOS:\n`;
        evento.alteracoes.forEach((alt) => {
          blocoTexto += `       • ${alt}\n`;
        });
      }

      blocoTexto += `     Status Atual: ${sol.status} | Prioridade: ${sol.prioridade} | Impacto: ${sol.impacto}\n`;
      blocoTexto += `     Node: ${sol.node} | Metragem: ${sol.metragem}m\n`;
      blocoTexto += `     Solicitante: ${sol.solicitante?.nome_completo || 'N/A'} (${sol.solicitante?.email || 'N/A'})\n`;
      blocoTexto += `     Responsável/Operador: ${sol.responsavel?.nome_completo || 'Não atribuído'}\n`;
      blocoTexto += `     Cidade: ${sol.cidades?.nome || 'N/A'} (${sol.cidades?.uf || ''})\n`;
      blocoTexto += `     Rota: ${sol.rotas?.codigo ? `${sol.rotas.codigo} - ${sol.rotas.nome}` : (sol.rotas?.nome || 'N/A')}\n`;
      blocoTexto += `     Tipo Problema: ${sol.tipos_problema?.nome || 'N/A'}\n`;
      blocoTexto += `     Descrição: ${sol.descricao}\n`;
      if (sol.solucao) {
        blocoTexto += `     Solução: ${sol.solucao}\n`;
      }
      blocoTexto += `     Data/Hora Atualização: ${sol.updated_at}\n`;
      blocoTexto += separador;
    });

    // Grava/Acrescenta no arquivo .txt
    fs.appendFileSync(ARQUIVO_SAIDA, blocoTexto, 'utf8');

    // Transmite para a chamada externa
    await enviarParaChamada(eventosDetectados);

  } catch (err: any) {
    console.error(`[${timestampFormatado}] [Ciclo ${ciclo}] ⚠️ Falha na execução do monitor:`, err.message);
  }
}

// Executa a primeira varredura imediatamente
monitorarBanco();

// Configura o agendamento a cada 10 segundos
const intervalId = setInterval(monitorarBanco, INTERVALO_SEGUNDOS * 1000);

// Trata encerramento gracioso (Ctrl+C)
process.on('SIGINT', () => {
  console.log('\n🛑 Monitor de banco de dados encerrado pelo usuário.');
  clearInterval(intervalId);
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Monitor de banco de dados encerrado (SIGTERM).');
  clearInterval(intervalId);
  process.exit(0);
});
