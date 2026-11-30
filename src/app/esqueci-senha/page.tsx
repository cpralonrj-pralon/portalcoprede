'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { toast } from 'sonner';
import { Radio, ArrowLeft, Mail, CheckCircle2 } from 'lucide-react';

export default function EsqueciSenhaPage() {
  const supabase = createClient();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/redefinir-senha`,
      });

      if (error) {
        toast.error(error.message || 'Erro ao enviar instruções de recuperação.');
      } else {
        setSuccess(true);
        toast.success('Instruções de redefinição enviadas para seu e-mail.');
      }
    } catch {
      toast.error('Erro de conexão ao solicitar recuperação.');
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
          Recuperação de Acesso
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="p-8 border-[#D0D5DD] shadow-md">
          {success ? (
            <div className="text-center">
              <div className="w-12 h-12 bg-green-50 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-green-200">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">E-mail Enviado!</h3>
              <p className="text-xs text-gray-600 mb-6">
                Caso o e-mail informado ({email}) esteja cadastrado, enviamos um link seguro para você redefinir sua senha.
              </p>
              <Link href="/login">
                <Button variant="secondary" className="w-full">
                  Voltar para o Login
                </Button>
              </Link>
            </div>
          ) : (
            <>
              <CardHeader className="pb-4 mb-4">
                <div>
                  <CardTitle className="text-lg">Esqueci minha senha</CardTitle>
                  <CardDescription>
                    Digite seu e-mail corporativo cadastrado para receber o link de redefinição de acesso.
                  </CardDescription>
                </div>
              </CardHeader>

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="E-mail corporativo"
                  type="email"
                  required
                  placeholder="nome@empresa.com.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  leftAddon={<Mail className="w-4 h-4 text-gray-400" />}
                />

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  isLoading={loading}
                >
                  Enviar Link de Recuperação
                </Button>
              </form>

              <div className="mt-6 pt-4 border-t border-gray-100 text-center">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-900 font-medium"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar para o login
                </Link>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
