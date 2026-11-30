'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { toast } from 'sonner';
import { Radio, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Cidade } from '@/types/database';

export default function CadastroPage() {
  const router = useRouter();
  const supabase = createClient();

  const [cidades, setCidades] = useState<Cidade[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [formData, setFormData] = useState({
    nome_completo: '',
    email: '',
    matricula: '',
    area: '',
    regional: 'Sudeste',
    cidade_id: '',
    telefone: '',
    senha: '',
    confirmar_senha: '',
    termos_aceitos: false,
  });

  useEffect(() => {
    async function loadCidades() {
      const { data, error } = await supabase
        .from('cidades')
        .select('*')
        .eq('ativo', true)
        .order('nome');

      if (!error && data) {
        setCidades(data);
        if (data.length > 0) {
          setFormData((prev) => ({ ...prev, cidade_id: data[0].id }));
        }
      }
    }
    loadCidades();
  }, [supabase]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    // Validações
    if (formData.senha.length < 6) {
      setErrorMessage('A senha deve conter no mínimo 6 caracteres.');
      return;
    }

    if (formData.senha !== formData.confirmar_senha) {
      setErrorMessage('As senhas digitadas não coincidem.');
      return;
    }

    if (!formData.termos_aceitos) {
      setErrorMessage('Você deve aceitar os termos de uso corporativos para prosseguir.');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.senha,
        options: {
          data: {
            nome_completo: formData.nome_completo,
            matricula: formData.matricula,
            area: formData.area,
            regional: formData.regional,
            cidade_id: formData.cidade_id,
            telefone: formData.telefone,
          },
        },
      });

      if (error) {
        if (error.message.includes('User already registered')) {
          setErrorMessage('Este e-mail já possui cadastro no sistema.');
        } else {
          setErrorMessage(error.message || 'Erro ao realizar cadastro.');
        }
        setLoading(false);
        return;
      }

      if (data.user) {
        // Assegurar a criação do profile com status 'pendente'
        await supabase.from('profiles').upsert({
          id: data.user.id,
          nome_completo: formData.nome_completo,
          email: formData.email,
          matricula: formData.matricula,
          area: formData.area,
          regional: formData.regional,
          cidade_id: formData.cidade_id || null,
          telefone: formData.telefone,
          perfil: 'solicitante',
          status: 'pendente',
        });

        toast.success('Cadastro enviado com sucesso! Aguarde aprovação.');
        router.push('/aguardando-aprovacao');
      }
    } catch (err: unknown) {
      console.error(err);
      setErrorMessage('Ocorreu um erro inesperado ao conectar ao banco de dados.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        {/* Cabeçalho */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#E2231A] text-white mb-2 shadow-sm">
            <Radio className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-[#101828]">PORTAL COP REDE</h2>
          <p className="text-xs text-[#667085] uppercase tracking-wider font-semibold">
            Solicitação de Novo Cadastro
          </p>
        </div>

        <Card className="border-[#D0D5DD] shadow-md p-6 sm:p-8">
          <CardHeader className="pb-4 mb-4">
            <div>
              <CardTitle className="text-lg">Dados do Colaborador</CardTitle>
              <CardDescription>
                Preencha os campos abaixo com suas credenciais corporativas. Seu acesso será submetido à triagem e aprovação do administrador.
              </CardDescription>
            </div>
          </CardHeader>

          {errorMessage && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md font-medium">
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Input
                  label="Nome completo"
                  name="nome_completo"
                  required
                  placeholder="Ex: João da Silva"
                  value={formData.nome_completo}
                  onChange={handleChange}
                />
              </div>

              <Input
                label="E-mail corporativo"
                name="email"
                type="email"
                required
                placeholder="nome@empresa.com.br"
                value={formData.email}
                onChange={handleChange}
              />

              <Input
                label="Matrícula"
                name="matricula"
                required
                placeholder="Ex: 123456"
                value={formData.matricula}
                onChange={handleChange}
              />

              <Input
                label="Área"
                name="area"
                required
                placeholder="Ex: Operações de Campo / NOC"
                value={formData.area}
                onChange={handleChange}
              />

              <Select
                label="Regional"
                name="regional"
                required
                value={formData.regional}
                onChange={handleChange}
                options={[
                  { value: 'Sudeste', label: 'Sudeste' },
                  { value: 'Sul', label: 'Sul' },
                  { value: 'Centro-Oeste', label: 'Centro-Oeste' },
                  { value: 'Nordeste', label: 'Nordeste' },
                  { value: 'Norte', label: 'Norte' },
                ]}
              />

              <Select
                label="Cidade"
                name="cidade_id"
                required
                value={formData.cidade_id}
                onChange={handleChange}
                options={cidades.map((c) => ({
                  value: c.id,
                  label: `${c.nome} - ${c.uf}`,
                }))}
              />

              <Input
                label="Telefone / Contato Teams"
                name="telefone"
                required
                placeholder="Ex: (11) 98765-4321"
                value={formData.telefone}
                onChange={handleChange}
              />

              <Input
                label="Senha"
                name="senha"
                type="password"
                required
                placeholder="Mínimo 6 caracteres"
                value={formData.senha}
                onChange={handleChange}
              />

              <Input
                label="Confirmação da senha"
                name="confirmar_senha"
                type="password"
                required
                placeholder="Repita a senha"
                value={formData.confirmar_senha}
                onChange={handleChange}
              />
            </div>

            <div className="pt-2">
              <label className="flex items-start gap-2 cursor-pointer text-xs text-gray-700">
                <input
                  type="checkbox"
                  name="termos_aceitos"
                  checked={formData.termos_aceitos}
                  onChange={handleChange}
                  className="mt-0.5 rounded border-gray-300 text-[#E2231A] focus:ring-[#E2231A]"
                />
                <span>
                  Declaro que as informações prestadas são verídicas e concordo com os termos de segurança e uso de informações da COP Rede.
                </span>
              </label>
            </div>

            <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-gray-100">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-900"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar para o login
              </Link>
              <Button
                type="submit"
                variant="primary"
                className="w-full sm:w-auto px-6"
                isLoading={loading}
              >
                Enviar Cadastro para Aprovação
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
