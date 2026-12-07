import React from 'react';
import { getCurrentProfile } from '@/lib/auth/get-profile';
import { FilaSolicitanteView } from '@/components/rx-demandas/FilaSolicitanteView';

export const dynamic = 'force-dynamic';

interface FilaSolicitantePageProps {
  searchParams?: {
    protocolo?: string;
  };
}

export default async function FilaSolicitantePage({
  searchParams,
}: FilaSolicitantePageProps) {
  const profile = await getCurrentProfile();

  return (
    <FilaSolicitanteView
      profile={profile}
      initialProtocolo={searchParams?.protocolo}
    />
  );
}
