'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Notificacao } from '@/types/database';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { formatDateTime } from '@/lib/utils';
import { toast } from 'sonner';
import { Bell, CheckCheck, Clock, ArrowRight } from 'lucide-react';

export default function NotificacoesPage() {
  const supabase = createClient();
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchNotificacoes() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data } = await supabase
          .from('notificacoes')
          .select('*')
          .eq('usuario_id', user.id)
          .order('created_at', { ascending: false });

        if (data) setNotificacoes(data);
      }
      setLoading(false);
    }
    fetchNotificacoes();
  }, [supabase]);

  const markAsRead = async (id: string) => {
    try {
      await supabase.from('notificacoes').update({ lida: true }).eq('id', id);
      setNotificacoes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, lida: true } : n))
      );
    } catch (err) {
      console.error(err);
    }
  };

  const markAllAsRead = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    try {
      await supabase
        .from('notificacoes')
        .update({ lida: true })
        .eq('usuario_id', user.id)
        .eq('lida', false);

      setNotificacoes((prev) => prev.map((n) => ({ ...n, lida: true })));
      toast.success('Todas as notificações foram marcadas como lidas.');
    } catch {
      toast.error('Erro ao marcar notificações.');
    }
  };

  const unreadCount = notificacoes.filter((n) => !n.lida).length;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between pb-2 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-[#101828]">Central de Notificações</h1>
          <p className="text-xs text-[#667085]">
            Histórico de alertas sobre suas solicitações, atualizações de status e SLA
          </p>
        </div>

        {unreadCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={markAllAsRead}
            leftIcon={<CheckCheck className="w-4 h-4 text-[#E2231A]" />}
          >
            Marcar todas como lidas
          </Button>
        )}
      </div>

      <Card className="border-[#D0D5DD] p-0 overflow-hidden divide-y divide-gray-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-gray-500">
            Carregando notificações...
          </div>
        ) : notificacoes.length === 0 ? (
          <div className="p-12 text-center text-gray-500 text-sm">
            <Bell className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            Você não possui notificações no momento.
          </div>
        ) : (
          notificacoes.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 transition-colors ${
                !n.lida ? 'bg-red-50/40' : 'bg-white hover:bg-gray-50'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-gray-900">{n.titulo}</span>
                  {!n.lida && (
                    <span className="w-2 h-2 rounded-full bg-[#E2231A] inline-block" />
                  )}
                </div>
                <p className="text-xs text-gray-700 leading-relaxed">{n.mensagem}</p>
                <span className="text-[10px] text-gray-400 block pt-1">
                  <Clock className="w-3 h-3 inline mr-1" />
                  {formatDateTime(n.created_at)}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {n.link && (
                  <Link href={n.link} onClick={() => markAsRead(n.id)}>
                    <Button variant="ghost" size="sm" className="h-8 text-xs text-[#E2231A]">
                      Acessar <ArrowRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </Link>
                )}
                {!n.lida && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-gray-400 hover:text-gray-700"
                    onClick={() => markAsRead(n.id)}
                    title="Marcar como lida"
                  >
                    <CheckCheck className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
