'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="p-8 text-center border-[#D0D5DD] shadow-md">
          <div className="w-14 h-14 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-red-200">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-2">Ocorreu uma falha no sistema</h3>
          <p className="text-xs text-gray-600 mb-6">
            Não foi possível processar a requisição atual. O erro técnico foi registrado para análise da equipe COP Rede.
          </p>

          <Button
            onClick={() => reset()}
            variant="primary"
            className="w-full"
            leftIcon={<RefreshCw className="w-4 h-4" />}
          >
            Tentar Novamente
          </Button>
        </Card>
      </div>
    </div>
  );
}
