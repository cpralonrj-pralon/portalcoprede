'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Clock, RefreshCw, LogOut, Radio } from 'lucide-react';
import { toast } from 'sonner';

export default function AguardandoAprovacaoPage() {
  const router = useRouter();
  const supabase = createClient();
  const [checking, setChecking] = useState(false);

  const checkStatus = async () => {
    setChecking(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push('/login');
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('status')
        .eq('id', user.id)
        .single();

      if (profile?.status === 'ativo') {
        toast.success('Seu cadastro foi aprovado! Bem-vindo ao portal.');
        router.push('/portal/dashboard');
        router.refresh();
      } else if (profile?.status === 'bloqueado' || profile?.status === 'rejeitado') {
        toast.error('Seu cadastro foi recusado ou bloqueado.');
        router.push('/acesso-negado');
      } else {
        toast.info('Seu cadastro ainda está em análise pelo administrador.');
      }
    } catch {
      toast.error('Erro ao verificar status.');
    } finally {
      setChecking(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#E2231A] text-white mb-4 shadow-sm">
          <Radio className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-[#101828]">PORTAL COP REDE</h2>
        <p className="text-xs text-[#667085] uppercase tracking-wider font-semibold">
          Central de Solicitações Operacionais
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="p-8 text-center border-[#D0D5DD] shadow-md">
          <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-amber-200">
            <Clock className="w-8 h-8 animate-pulse" />
          </div>

          <h3 className="text-lg font-bold text-gray-900 mb-2">
            Cadastro Aguardando Aprovação
          </h3>

          <p className="text-sm text-gray-600 mb-6 leading-relaxed">
            Seus dados corporativos foram recebidos com sucesso e estão sob triagem da equipe administradora da COP Rede. Assim que seu cadastro for validado e ativado, você terá acesso imediato aos módulos do portal.
          </p>

          <div className="space-y-3">
            <Button
              onClick={checkStatus}
              variant="primary"
              className="w-full"
              isLoading={checking}
              leftIcon={<RefreshCw className="w-4 h-4" />}
            >
              Verificar se já fui aprovado
            </Button>

            <Button
              onClick={handleLogout}
              variant="secondary"
              className="w-full"
              leftIcon={<LogOut className="w-4 h-4" />}
            >
              Sair da conta
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
