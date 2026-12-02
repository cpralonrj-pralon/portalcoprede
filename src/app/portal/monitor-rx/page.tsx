import React from 'react';
import { getCurrentProfile } from '@/lib/auth/get-profile';
import { MonitorRxView } from '@/components/monitor-rx/MonitorRxView';

export const dynamic = 'force-dynamic';

export default async function MonitorRxPage() {
  // Garante autenticação e perfil ativo
  await getCurrentProfile();

  return <MonitorRxView />;
}
