import React from 'react';
import { getCurrentProfile } from '@/lib/auth/get-profile';
import { MonitorRxView } from '@/components/monitor-rx/MonitorRxView';

export const dynamic = 'force-dynamic';

export default async function MonitorRxPage() {
  const profile = await getCurrentProfile();

  return <MonitorRxView profile={profile} />;
}
