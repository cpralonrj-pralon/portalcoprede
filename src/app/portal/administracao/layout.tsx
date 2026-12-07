import React from 'react';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/get-profile';
import {
  Users,
  Building2,
  GitBranch,
  AlertOctagon,
  Clock,
  ShieldCheck,
  MapPin,
} from 'lucide-react';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();

  const tabs = [
    { label: 'Usuários', href: '/portal/administracao/usuarios', icon: Users },
    { label: 'Cidades', href: '/portal/administracao/cidades', icon: Building2 },
    { label: 'Rotas', href: '/portal/administracao/rotas', icon: GitBranch },
    { label: 'Problemas', href: '/portal/administracao/problemas', icon: AlertOctagon },
    { label: 'SLA', href: '/portal/administracao/sla', icon: Clock },
    { label: 'Escopos RX / WhatsApp', href: '/portal/administracao/rx-escopos', icon: MapPin },
    { label: 'Auditoria', href: '/portal/administracao/auditoria', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      <div className="pb-2 border-b border-gray-200">
        <h1 className="text-2xl font-bold text-[#101828]">Módulo de Administração</h1>
        <p className="text-xs text-[#667085]">
          Controle de usuários, aprovação de acessos, cadastro de cidades, rotas, problemas, escopos RX e SLA
        </p>

        {/* Tab links */}
        <div className="flex items-center gap-2 mt-4 overflow-x-auto pb-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className="flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold bg-white border border-[#D0D5DD] text-gray-700 hover:bg-gray-50 hover:text-[#E2231A] transition-colors whitespace-nowrap shadow-2xs"
              >
                <Icon className="w-4 h-4 text-[#E2231A]" />
                {tab.label}
              </Link>
            );
          })}
        </div>
      </div>

      <div>{children}</div>
    </div>
  );
}
