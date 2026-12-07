'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Profile } from '@/types/database';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  PlusCircle,
  FileText,
  Radio,
  Inbox,
  ClipboardCheck,
  BarChart3,
  Bell,
  Settings,
  User,
  LogOut,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

interface SidebarProps {
  profile: Profile;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ profile, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      toast.success('Sessão encerrada.');
      router.push('/login');
      router.refresh();
    } catch {
      toast.error('Erro ao sair.');
    }
  };

  const navItems = [
    {
      label: 'Visão Geral',
      href: '/portal/dashboard',
      icon: LayoutDashboard,
      roles: ['solicitante', 'analista', 'administrador'],
    },
    {
      label: 'Nova Solicitação',
      href: '/portal/solicitacoes/nova',
      icon: PlusCircle,
      roles: ['solicitante', 'analista', 'administrador'],
    },
    {
      label: 'Solicitações',
      href: '/portal/solicitacoes',
      icon: FileText,
      roles: ['solicitante', 'analista', 'administrador'],
    },
    {
      label: 'Monitor RX Alarmado',
      href: '/portal/monitor-rx',
      icon: Radio,
      roles: ['solicitante', 'analista', 'administrador'],
    },
    {
      label: 'Fila RX (Solicitante)',
      href: '/portal/solicitante/fila',
      icon: Inbox,
      roles: ['solicitante', 'analista', 'administrador'],
    },
    {
      label: 'Tratativas RX (COP)',
      href: '/portal/tratativas-rx',
      icon: ClipboardCheck,
      roles: ['analista', 'administrador'],
    },
    {
      label: 'Relatórios',
      href: '/portal/relatorios',
      icon: BarChart3,
      roles: ['analista', 'administrador'],
    },
    {
      label: 'Notificações',
      href: '/portal/notificacoes',
      icon: Bell,
      roles: ['solicitante', 'analista', 'administrador'],
    },
    {
      label: 'Administração',
      href: '/portal/administracao',
      icon: Settings,
      roles: ['administrador'],
    },
    {
      label: 'Meu Perfil',
      href: '/portal/perfil',
      icon: User,
      roles: ['solicitante', 'analista', 'administrador'],
    },
  ];

  const filteredItems = navItems.filter((item) =>
    item.roles.includes(profile.perfil)
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#D0D5DD] w-64 select-none">
      <div className="p-4 border-b border-gray-100 flex items-center justify-between md:hidden">
        <span className="font-bold text-sm text-gray-900">Navegação</span>
        <button
          onClick={onCloseMobile}
          className="p-1 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navegação principal */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-3 py-1">
          Menu Principal
        </div>
        {filteredItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href !== '/portal/dashboard' && pathname.startsWith(item.href));

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseMobile}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors',
                isActive
                  ? 'bg-red-50 text-[#E2231A] font-semibold border-l-4 border-[#E2231A]'
                  : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
              )}
            >
              <Icon
                className={cn(
                  'w-4 h-4',
                  isActive ? 'text-[#E2231A]' : 'text-gray-500'
                )}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Rodapé da Sidebar */}
      <div className="p-3 border-t border-gray-200">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2.5 rounded-md text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sair</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar fixa */}
      <aside className="hidden md:block w-64 shrink-0 shadow-xs h-[calc(100vh-4rem)] sticky top-16 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative flex-1 max-w-xs w-full bg-white shadow-2xl z-10 animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
