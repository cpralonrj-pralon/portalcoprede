import { getCurrentProfile } from '@/lib/auth/get-profile';
import { PortalLayout } from '@/components/layout/PortalLayout';

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentProfile();

  return <PortalLayout profile={profile}>{children}</PortalLayout>;
}
