import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Radio, ArrowLeft } from 'lucide-react';

export default function NotFoundPage() {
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
          <span className="text-5xl font-extrabold text-[#E2231A] font-mono block mb-2">
            404
          </span>
          <h3 className="text-lg font-bold text-gray-900 mb-2">Página Não Encontrada</h3>
          <p className="text-xs text-gray-600 mb-6">
            O endereço que você tentou acessar não existe ou foi movido no Portal COP Rede.
          </p>

          <Link href="/portal/dashboard">
            <Button variant="primary" className="w-full" leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Retornar ao Painel
            </Button>
          </Link>
        </Card>
      </div>
    </div>
  );
}
