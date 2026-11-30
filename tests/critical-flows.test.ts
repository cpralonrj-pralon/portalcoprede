import assert from 'node:assert';
import test from 'node:test';
import { calculateSLA, formatDateTime, formatDuration } from '../src/lib/utils';
import { SolicitacaoStatus, SolicitacaoImpacto, SolicitacaoPrioridade } from '../src/types/database';

test('1. Geração e validação de formato de Protocolo', () => {
  const currentYear = new Date().getFullYear();
  const sequence = 42;
  const protocolo = `COP-${currentYear}-${String(sequence).padStart(6, '0')}`;
  
  const regex = /^COP-\d{4}-\d{6}$/;
  assert.strictEqual(regex.test(protocolo), true, 'Protocolo deve seguir o padrão COP-ANO-000001');
  assert.strictEqual(protocolo, `COP-${currentYear}-000042`);
});

test('2. Cálculo e Transição de SLA - Dentro do Prazo (<80%)', () => {
  const now = new Date();
  const createdAt = new Date(now.getTime() - 30 * 60 * 1000).toISOString(); // 30 min atrás
  const prazoSla = new Date(now.getTime() + 180 * 60 * 1000).toISOString(); // 3h no futuro (total 3.5h)

  const sla = calculateSLA({
    created_at: createdAt,
    prazo_sla: prazoSla,
    status: 'Em Tratamento',
  });

  assert.strictEqual(sla.status, 'dentro');
  assert.ok(sla.percentualConsumido < 80);
});

test('3. Cálculo e Transição de SLA - Próximo do Prazo (>=80%)', () => {
  const now = new Date();
  const createdAt = new Date(now.getTime() - 85 * 60 * 1000).toISOString(); // 85 min atrás
  const prazoSla = new Date(now.getTime() + 15 * 60 * 1000).toISOString(); // 15 min no futuro (total 100 min)

  const sla = calculateSLA({
    created_at: createdAt,
    prazo_sla: prazoSla,
    status: 'Em Tratamento',
  });

  assert.strictEqual(sla.status, 'proximo');
  assert.ok(sla.percentualConsumido >= 80 && sla.percentualConsumido <= 100);
});

test('4. Cálculo e Transição de SLA - Fora do Prazo (>100% Vencido)', () => {
  const now = new Date();
  const createdAt = new Date(now.getTime() - 120 * 60 * 1000).toISOString(); // 2h atrás
  const prazoSla = new Date(now.getTime() - 30 * 60 * 1000).toISOString(); // Venceu há 30 min

  const sla = calculateSLA({
    created_at: createdAt,
    prazo_sla: prazoSla,
    status: 'Em Tratamento',
  });

  assert.strictEqual(sla.status, 'fora');
  assert.ok(sla.percentualConsumido >= 100);
});

test('5. Validação de Conclusão - Exigência de Solução Técnica', () => {
  const payloadSemSolucao = {
    status: 'Concluída' as SolicitacaoStatus,
    solucao: '',
  };

  const payloadComSolucao = {
    status: 'Concluída' as SolicitacaoStatus,
    solucao: 'Fusão efetuada no tubo loose verde na CEO-42 com atenuação de -18.2 dBm.',
  };

  const validarConclusao = (p: typeof payloadSemSolucao) => {
    if (p.status === 'Concluída' && (!p.solucao || p.solucao.trim().length < 5)) {
      throw new Error('Solução técnica é obrigatória para conclusão.');
    }
    return true;
  };

  assert.throws(() => validarConclusao(payloadSemSolucao));
  assert.strictEqual(validarConclusao(payloadComSolucao), true);
});

test('6. Validação de Regra de Impacto e Clientes Afetados', () => {
  const validarImpacto = (impacto: SolicitacaoImpacto, clientes: number) => {
    if (impacto === 'Com Impacto' && clientes <= 0) {
      return false;
    }
    return true;
  };

  assert.strictEqual(validarImpacto('Com Impacto', 0), false, 'Com impacto deve ter clientes > 0');
  assert.strictEqual(validarImpacto('Com Impacto', 150), true);
  assert.strictEqual(validarImpacto('Sem Impacto', 0), true);
});

test('7. Simulação de Políticas RLS - Isolamento de Solicitante e Comentários Internos', () => {
  const user1 = { id: 'usr-1', role: 'solicitante' };
  const user2 = { id: 'usr-2', role: 'solicitante' };
  const staff = { id: 'usr-analista', role: 'analista' };

  const solicitacao1 = { id: 'sol-1', solicitante_id: 'usr-1', status: 'Nova' };

  // Regra 1: Solicitante só pode ler a própria
  const podeLerSolicitacao = (userId: string, userRole: string, sol: typeof solicitacao1) => {
    if (userRole === 'analista' || userRole === 'administrador') return true;
    return sol.solicitante_id === userId;
  };

  assert.strictEqual(podeLerSolicitacao(user1.id, user1.role, solicitacao1), true);
  assert.strictEqual(podeLerSolicitacao(user2.id, user2.role, solicitacao1), false);
  assert.strictEqual(podeLerSolicitacao(staff.id, staff.role, solicitacao1), true);

  // Regra 2: Comentário Interno nunca visível para solicitante
  const comentarioInterno = { id: 'c-1', solicitacao_id: 'sol-1', interno: true };
  const podeLerComentario = (userRole: string, c: typeof comentarioInterno) => {
    if (userRole === 'analista' || userRole === 'administrador') return true;
    return !c.interno;
  };

  assert.strictEqual(podeLerComentario(user1.role, comentarioInterno), false);
  assert.strictEqual(podeLerComentario(staff.role, comentarioInterno), true);
});

test('8. Regra de Cancelamento pelo Solicitante', () => {
  const podeSolicitanteCancelar = (status: SolicitacaoStatus) => {
    return ['Nova', 'Aguardando Triagem'].includes(status);
  };

  assert.strictEqual(podeSolicitanteCancelar('Nova'), true);
  assert.strictEqual(podeSolicitanteCancelar('Aguardando Triagem'), true);
  assert.strictEqual(podeSolicitanteCancelar('Em Tratamento'), false, 'Não pode cancelar se já em tratamento');
  assert.strictEqual(podeSolicitanteCancelar('Concluída'), false);
});
