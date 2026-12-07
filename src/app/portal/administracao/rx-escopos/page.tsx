import React from 'react';
import { requireAdmin } from '@/lib/auth/get-profile';
import { RxEscoposManager } from '@/components/administracao/RxEscoposManager';

export const dynamic = 'force-dynamic';

export default async function RxEscoposAdminPage() {
  await requireAdmin();

  return <RxEscoposManager />;
}
