'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Profile, Notificacao } from '@/types/database';
import {
  Bell,
  LogOut,
  User,
  Menu,
  CheckCircle,
  Clock,
  Shield,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';

interface HeaderProps {
  profile: Profile;
  onToggleMobileMenu: () => void;
}

export function Header({ profile, onToggleMobileMenu }: HeaderProps) {
  const router = useRouter();
  const supabase = createClient();
  const [notifications, setNotifications] = useState<Notificacao[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    async function loadNotifications() {
      try {
        const { data, error } = await supabase
          .from('notificacoes')
          .select('*')
          .eq('usuario_id', profile.id)
          .order('created_at', { ascending: false })
          .limit(8);

        if (!error && data) {
          setNotifications(data);
          setUnreadCount(data.filter((n) => !n.lida).length);
        }
      } catch (err) {
        console.error('Erro ao carregar notificações:', err);
      }
    }

    loadNotifications();

    // Inscrição em realtime para novas notificações
    const channel = supabase
      .channel('header_notificacoes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notificacoes',
          filter: `usuario_id=eq.${profile.id}`,
        },
        (payload) => {
          const newNotif = payload.new as Notificacao;
          setNotifications((prev) => [newNotif, ...prev]);
          setUnreadCount((prev) => prev + 1);
          toast.info(newNotif.titulo, {
            description: newNotif.mensagem,
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id, supabase]);

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      toast.success('Sessão encerrada com sucesso.');
      router.push('/login');
      router.refresh();
    } catch {
      toast.error('Erro ao encerrar sessão.');
    }
  };

  const markAllAsRead = async () => {
    try {
      const { error } = await supabase
        .from('notificacoes')
        .update({ lida: true })
        .eq('usuario_id', profile.id)
        .eq('lida', false);

      if (!error) {
        setNotifications((prev) => prev.map((n) => ({ ...n, lida: true })));
        setUnreadCount(0);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'administrador':
        return (
          <span className="inline-flex items-center gap-1 bg-red-800 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider">
            <Shield className="w-3 h-3" /> Admin
          </span>
        );
      case 'analista':
        return (
          <span className="inline-flex items-center gap-1 bg-red-700 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider">
            <Layers className="w-3 h-3" /> Analista COP
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 bg-red-600/80 text-white text-[10px] font-medium px-2 py-0.5 rounded-full uppercase tracking-wider">
            Solicitante
          </span>
        );
    }
  };

  return (
    <header className="bg-[#E2231A] text-white shadow-md sticky top-0 z-40 select-none">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo / Título */}
          <div className="flex items-center gap-3">
            <button
              onClick={onToggleMobileMenu}
              className="md:hidden p-2 rounded-md hover:bg-[#B91C1C] text-white focus:outline-none focus:ring-2 focus:ring-white"
              aria-label="Abrir menu"
            >
              <Menu className="w-6 h-6" />
            </button>
            <Link href="/portal/dashboard" className="flex flex-col">
              <span className="text-lg sm:text-xl font-bold tracking-tight text-white flex items-center gap-2">
                PORTAL COP REDE
              </span>
              <span className="text-[10px] sm:text-xs text-red-100 font-medium tracking-wider uppercase">
                Central de Solicitações Operacionais
              </span>
            </Link>
          </div>

          {/* Área do Usuário e Ações */}
          <div className="flex items-center gap-2 sm:gap-4">
            {/* Notificações */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 rounded-full hover:bg-[#B91C1C] text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white"
                title="Notificações"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[#E2231A] text-[10px] font-bold shadow-sm animate-pulse">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Dropdown Notificações */}
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-lg bg-white text-gray-800 shadow-xl border border-gray-200 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
                    <span className="text-sm font-semibold text-gray-900">
                      Notificações {unreadCount > 0 && `(${unreadCount})`}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllAsRead}
                        className="text-xs text-[#E2231A] hover:underline font-medium"
                      >
                        Marcar todas como lidas
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-gray-500">
                        Nenhuma notificação no momento.
                      </div>
                    ) : (
                      notifications.map((notif) => (
                        <div
                          key={notif.id}
                          className={`p-3 text-xs hover:bg-gray-50 transition-colors ${
                            !notif.lida ? 'bg-red-50/50 font-medium' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-gray-900 font-semibold">{notif.titulo}</span>
                            <span className="text-[10px] text-gray-400 whitespace-nowrap">
                              <Clock className="w-3 h-3 inline mr-0.5" />
                              {new Date(notif.created_at).toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-gray-600 mt-1 line-clamp-2">{notif.mensagem}</p>
                          {notif.link && (
                            <Link
                              href={notif.link}
                              onClick={() => setShowNotifications(false)}
                              className="inline-block mt-1 text-[#E2231A] hover:underline font-semibold"
                            >
                              Ver solicitação &rarr;
                            </Link>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  <div className="border-t border-gray-100 px-4 py-2 text-center">
                    <Link
                      href="/portal/notificacoes"
                      onClick={() => setShowNotifications(false)}
                      className="text-xs text-gray-600 hover:text-[#E2231A] font-medium"
                    >
                      Ver todas as notificações
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Perfil do Usuário */}
            <div className="flex items-center gap-3 pl-2 sm:pl-3 border-l border-red-400/50">
              <Link
                href="/portal/perfil"
                className="flex items-center gap-2 hover:opacity-90 transition-opacity"
              >
                <div className="w-8 h-8 rounded-full bg-white/20 border border-white/40 flex items-center justify-center text-white font-bold text-xs">
                  {profile.nome_completo ? profile.nome_completo.charAt(0).toUpperCase() : 'U'}
                </div>
                <div className="hidden sm:flex flex-col text-left">
                  <span className="text-xs font-semibold leading-tight text-white line-clamp-1 max-w-[140px]">
                    {profile.nome_completo}
                  </span>
                  <div className="mt-0.5">{getRoleBadge(profile.perfil)}</div>
                </div>
              </Link>

              {/* Botão Sair */}
              <button
                onClick={handleLogout}
                className="p-2 rounded-md hover:bg-[#B91C1C] text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white"
                title="Sair do sistema"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
