import React from 'react';
import { requireAnalistaOrAdmin } from '@/lib/auth/get-profile';
import { AcompanhamentoCopRxView } from '@/components/rx-demandas/AcompanhamentoCopRxView';

export const dynamic = 'force-dynamic';

interface TratativasRxCopPageProps {
  searchParams?: {
    protocolo?: string;
  };
}

export default async function TratativasRxCopPage({
  searchParams,
}: TratativasRxCopPageProps) {
  await requireAnalistaOrAdmin();

  return <AcompanhamentoCopRxView initialProtocolo={searchParams?.protocolo} />;
}
