'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ShieldAlert, ArrowLeft, LogOut, Radio } from 'lucide-react';

export default function AcessoNegadoPage() {
  const router = useRouter();
  const supabase = createClient();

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
          <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-red-200">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <h3 className="text-lg font-bold text-gray-900 mb-2">
            Acesso Restrito ou Não Autorizado
          </h3>

          <p className="text-sm text-gray-600 mb-6 leading-relaxed">
            Seu perfil de usuário não possui as permissões necessárias para acessar este recurso ou seu acesso corporativo encontra-se bloqueado/inativado. Caso acredite que isto seja um engano, entre em contato com a equipe de administração da COP Rede.
          </p>

          <div className="space-y-3">
            <Button
              onClick={() => router.push('/portal/dashboard')}
              variant="primary"
              className="w-full"
              leftIcon={<ArrowLeft className="w-4 h-4" />}
            >
              Voltar ao Início
            </Button>

            <Button
              onClick={handleLogout}
              variant="secondary"
              className="w-full"
              leftIcon={<LogOut className="w-4 h-4" />}
            >
              Encerrar Sessão
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
