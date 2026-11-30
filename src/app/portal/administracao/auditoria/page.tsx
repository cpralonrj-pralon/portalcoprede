import React from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth/get-profile';
import { AuditoriaViewer } from '@/components/administracao/AuditoriaViewer';
import { LogAuditoria } from '@/types/database';

export default async function AuditoriaPage() {
  await requireAdmin();
  const supabase = createClient();

  const { data: logs } = await supabase
    .from('logs_auditoria')
    .select('*, usuario:profiles(*)')
    .order('created_at', { ascending: false })
    .limit(100);

  return <AuditoriaViewer initialLogs={(logs as LogAuditoria[]) || []} />;
}
