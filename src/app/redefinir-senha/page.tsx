'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { toast } from 'sonner';
import { Radio, Lock } from 'lucide-react';

export default function RedefinirSenhaPage() {
  const router = useRouter();
  const supabase = createClient();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password.length < 6) {
      toast.error('A senha deve conter no mínimo 6 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      toast.error('As senhas não coincidem.');
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: password,
      });

      if (error) {
        toast.error(error.message || 'Erro ao redefinir senha.');
      } else {
        toast.success('Senha atualizada com sucesso!');
        router.push('/login');
      }
    } catch {
      toast.error('Erro de conexão ao atualizar senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#E2231A] text-white mb-4 shadow-sm">
          <Radio className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-[#101828]">PORTAL COP REDE</h2>
        <p className="text-xs text-[#667085] uppercase tracking-wider font-semibold">
          Atualização de Senha
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="p-8 border-[#D0D5DD] shadow-md">
          <CardHeader className="pb-4 mb-4">
            <div>
              <CardTitle className="text-lg">Criar nova senha</CardTitle>
              <CardDescription>
                Informe sua nova senha corporativa segura para prosseguir.
              </CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Nova Senha"
              type="password"
              required
              placeholder="Mínimo 6 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftAddon={<Lock className="w-4 h-4 text-gray-400" />}
            />

            <Input
              label="Confirmação da Nova Senha"
              type="password"
              required
              placeholder="Repita a nova senha"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              leftAddon={<Lock className="w-4 h-4 text-gray-400" />}
            />

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              isLoading={loading}
            >
              Salvar Nova Senha
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
