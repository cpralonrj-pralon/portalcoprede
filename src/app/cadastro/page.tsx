'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { toast } from 'sonner';
import { Radio, ArrowLeft, Building2, MapPin } from 'lucide-react';
import { Cidade } from '@/types/database';

export default function CadastroPage() {
  const router = useRouter();

  const [cidades, setCidades] = useState<Cidade[]>([]);
  const [loadingCidades, setLoadingCidades] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [digitarCidadeManual, setDigitarCidadeManual] = useState(false);

  const [formData, setFormData] = useState({
    nome_completo: '',
    email: '',
    matricula: '',
    area: '',
    regional: 'Sudeste',
    cidade_id: '',
    nova_cidade_nome: '',
    nova_cidade_uf: 'SP',
    telefone: '',
    senha: '',
    confirmar_senha: '',
    termos_aceitos: false,
  });

  useEffect(() => {
    async function loadCidades() {
      try {
        const res = await fetch('/api/cidades');
        const json = await res.json();
        if (json.cidades && json.cidades.length > 0) {
          setCidades(json.cidades);
          setFormData((prev) => ({ ...prev, cidade_id: json.cidades[0].id }));
        }
      } catch (err) {
        console.error('Erro ao carregar cidades:', err);
      } finally {
        setLoadingCidades(false);
      }
    }
    loadCidades();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleCidadeSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === 'OUTRA') {
      setDigitarCidadeManual(true);
      setFormData((prev) => ({ ...prev, cidade_id: '' }));
    } else {
      setDigitarCidadeManual(false);
      setFormData((prev) => ({ ...prev, cidade_id: val }));
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (digitarCidadeManual && !formData.nova_cidade_nome.trim()) {
      setErrorMessage('Por favor, digite o nome da cidade.');
      return;
    }

    if (!digitarCidadeManual && !formData.cidade_id) {
      setErrorMessage('Selecione ou digite sua cidade.');
      return;
    }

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
      const res = await fetch('/api/auth/cadastro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome_completo: formData.nome_completo,
          email: formData.email,
          matricula: formData.matricula,
          area: formData.area,
          regional: formData.regional,
          cidade_id: digitarCidadeManual ? null : formData.cidade_id,
          nova_cidade_nome: digitarCidadeManual ? formData.nova_cidade_nome : null,
          nova_cidade_uf: digitarCidadeManual ? formData.nova_cidade_uf : null,
          telefone: formData.telefone,
          senha: formData.senha,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMessage(data.error || 'Erro ao realizar cadastro.');
        setLoading(false);
        return;
      }

      toast.success('Cadastro enviado com sucesso! Aguarde aprovação.');
      router.push('/aguardando-aprovacao');
    } catch (err: unknown) {
      console.error(err);
      setErrorMessage('Ocorreu um erro inesperado ao conectar ao banco de dados.');
    } finally {
      setLoading(false);
    }
  };

  const selectOptions = [
    ...cidades.map((c) => ({
      value: c.id,
      label: `${c.nome} - ${c.uf}`,
    })),
    { value: 'OUTRA', label: '+ Digitar outra cidade...' },
  ];

  return (
    <div className="min-h-screen bg-[#F4F6F9] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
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
                Preencha os campos abaixo com suas credenciais corporativas. Seu acesso será submetido à aprovação do administrador.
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

              {/* Campo Cidade - Dropdown com opção de digitar cidade */}
              <div className="sm:col-span-2 space-y-2">
                {!digitarCidadeManual ? (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-sm font-medium text-gray-700">
                        Cidade <span className="text-[#E2231A]">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setDigitarCidadeManual(true)}
                        className="text-xs text-[#E2231A] hover:underline font-semibold"
                      >
                        Digitar nome da cidade
                      </button>
                    </div>
                    <Select
                      name="cidade_id"
                      required
                      value={formData.cidade_id}
                      onChange={handleCidadeSelectChange}
                      options={selectOptions}
                      placeholder={loadingCidades ? 'Carregando cidades...' : 'Selecione uma cidade'}
                    />
                  </div>
                ) : (
                  <div className="p-3 bg-gray-50 rounded-md border border-gray-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#E2231A]" />
                        Digitar Cidade Manualmente
                      </span>
                      <button
                        type="button"
                        onClick={() => setDigitarCidadeManual(false)}
                        className="text-xs text-[#E2231A] hover:underline font-semibold"
                      >
                        Voltar para lista
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      <div className="col-span-3">
                        <Input
                          label="Nome da Cidade"
                          name="nova_cidade_nome"
                          required
                          placeholder="Ex: Campinas ou São Carlos"
                          value={formData.nova_cidade_nome}
                          onChange={handleChange}
                        />
                      </div>
                      <div>
                        <Input
                          label="UF"
                          name="nova_cidade_uf"
                          required
                          maxLength={2}
                          placeholder="SP"
                          value={formData.nova_cidade_uf}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              nova_cidade_uf: e.target.value.toUpperCase(),
                            }))
                          }
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <Input
                label="Telefone / Contato Teams"
                name="telefone"
                required
                placeholder="Ex: (11) 98765-4321"
                value={formData.telefone}
                onChange={handleChange}
              />

              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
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
