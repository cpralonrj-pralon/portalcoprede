'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { toast } from 'sonner';
import { Lock, Mail, Radio } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          setErrorMessage('E-mail corporativo ou senha incorretos.');
        } else if (error.message.includes('Email not confirmed')) {
          setErrorMessage('Por favor, confirme seu e-mail antes de efetuar o login.');
        } else {
          setErrorMessage(error.message || 'Erro ao realizar login.');
        }
        setLoading(false);
        return;
      }

      if (data.user) {
        // Checar perfil e status
        const { data: profile } = await supabase
          .from('profiles')
          .select('status, perfil')
          .eq('id', data.user.id)
          .single();

        if (profile?.status === 'pendente') {
          toast.warning('Seu cadastro está aguardando aprovação.');
          router.push('/aguardando-aprovacao');
          return;
        }

        if (profile?.status === 'bloqueado' || profile?.status === 'rejeitado') {
          toast.error('Seu acesso ao portal foi bloqueado.');
          router.push('/acesso-negado');
          return;
        }

        // Atualizar data de último acesso
        await supabase
          .from('profiles')
          .update({ ultimo_acesso: new Date().toISOString() })
          .eq('id', data.user.id);

        toast.success('Login realizado com sucesso!');
        router.push('/portal/dashboard');
        router.refresh();
      }
    } catch (err: unknown) {
      console.error(err);
      setErrorMessage('Ocorreu um erro inesperado ao conectar ao servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      {/* Cabeçalho de Identidade */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#E2231A] text-white mb-4 shadow-sm">
          <Radio className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-extrabold text-[#101828] tracking-tight">
          PORTAL COP REDE
        </h2>
        <p className="mt-1 text-xs text-[#667085] uppercase tracking-wider font-semibold">
          Central de Solicitações Operacionais
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="px-6 py-8 sm:px-10 border-[#D0D5DD] shadow-md">
          <CardHeader className="pb-4 mb-4 border-b border-gray-100">
            <div>
              <CardTitle className="text-lg">Entrar na sua conta</CardTitle>
              <CardDescription>
                Informe seu e-mail corporativo e senha cadastrada
              </CardDescription>
            </div>
          </CardHeader>

          {errorMessage && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md font-medium">
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="E-mail corporativo"
              type="email"
              required
              placeholder="seu.nome@empresa.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftAddon={<Mail className="w-4 h-4 text-gray-400" />}
            />

            <Input
              label="Senha"
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftAddon={<Lock className="w-4 h-4 text-gray-400" />}
            />

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-gray-500">Esqueceu sua senha?</span>
              <Link
                href="/esqueci-senha"
                className="font-semibold text-[#E2231A] hover:underline"
              >
                Recuperar senha
              </Link>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full mt-2"
              isLoading={loading}
            >
              Acessar Portal
            </Button>
          </form>

          <div className="mt-6 pt-6 border-t border-gray-200 text-center">
            <p className="text-xs text-gray-600">
              Ainda não possui acesso cadastrado?{' '}
              <Link
                href="/cadastro"
                className="font-semibold text-[#E2231A] hover:underline"
              >
                Solicitar cadastro
              </Link>
            </p>
          </div>
        </Card>

        {/* Nota de rodapé da arquitetura corporativa */}
        <p className="mt-6 text-center text-xs text-gray-400">
          Acesso restrito e monitorado para colaboradores autorizados da COP Rede.
        </p>
      </div>
    </div>
  );
}
