'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  MailCheck,
  MapPin,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  consultarCepBrasilApi,
  consultarCnpjBrasilApi,
  formatarDataHora,
  gerarIdempotencyKey,
} from '@/lib/cliente-api';
import { criarClienteSupabaseNavegador } from '@/lib/supabase/client';
import {
  TIMEZONES_BRASIL,
  UFS_BRASIL,
  formatarCep,
  formatarDocumentoInstitucional,
  gerarSlugInstituicao,
  normalizarCep,
  normalizarDocumentoInstitucional,
  validarDocumentoInstitucional,
  validarSlugInstituicao,
} from '@/lib/dominio/instituicao';
import type { InstituicaoDetalhe } from '@/lib/dominio/tipos';

type ResultadoCadastro =
  | { tipo: 'criada'; instituicao: InstituicaoDetalhe }
  | { tipo: 'confirmar_email'; email: string; slug: string; mensagem: string };

export default function CadastrarInstituicaoPage() {
  const [verificandoSessao, setVerificandoSessao] = useState(true);
  const [sessaoSemPerfil, setSessaoSemPerfil] = useState(false);
  const [jaPossuiInstituicao, setJaPossuiInstituicao] = useState(false);

  // Passo 1: Instituição + Endereço + Timezone
  const [documento, setDocumento] = useState('');
  const [nome, setNome] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditadoManual, setSlugEditadoManual] = useState(false);
  const [cep, setCep] = useState('');
  const [logradouro, setLogradouro] = useState('');
  const [numero, setNumero] = useState('');
  const [complemento, setComplemento] = useState('');
  const [bairro, setBairro] = useState('');
  const [cidade, setCidade] = useState('');
  const [uf, setUf] = useState('');
  const [timezone, setTimezone] = useState('America/Sao_Paulo');

  // Passo 3: Primeiro Administrador
  const [nomeOperador, setNomeOperador] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');

  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoBrasilApi, setAvisoBrasilApi] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoCadastro | null>(null);

  useEffect(() => {
    let ativo = true;
    const supabase = criarClienteSupabaseNavegador();
    supabase.auth
      .getUser()
      .then(async ({ data }) => {
        if (!ativo || !data.user) return;
        if (data.user.email) setEmail(data.user.email);
        const res = await fetch('/v1/perfis/me', { cache: 'no-store' });
        if (!ativo) return;
        if (res.ok) {
          setJaPossuiInstituicao(true);
        } else if (res.status === 404) {
          setSessaoSemPerfil(true);
        }
      })
      .catch(() => null)
      .finally(() => {
        if (ativo) setVerificandoSessao(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  function atualizarNome(valor: string) {
    setNome(valor);
    if (!slugEditadoManual) {
      setSlug(gerarSlugInstituicao(valor));
    }
  }

  async function preencherPorCnpj() {
    const doc = normalizarDocumentoInstitucional(documento);
    if (doc.length !== 14) {
      setAvisoBrasilApi('Para consulta automática na BrasilAPI, informe os 14 dígitos do CNPJ.');
      return;
    }
    setBuscandoCnpj(true);
    setAvisoBrasilApi(null);
    const dados = await consultarCnpjBrasilApi(doc);
    setBuscandoCnpj(false);

    if (!dados) {
      setAvisoBrasilApi(
        'BrasilAPI indisponível ou CNPJ não localizado no momento. Continue preenchendo os campos manualmente.'
      );
      return;
    }

    if (dados.nome && !nome.trim()) {
      atualizarNome(dados.nome);
    }
    if (dados.cep) setCep(formatarCep(dados.cep));
    if (dados.logradouro) setLogradouro(dados.logradouro);
    if (dados.numero) setNumero(dados.numero);
    if (dados.complemento) setComplemento(dados.complemento);
    if (dados.bairro) setBairro(dados.bairro);
    if (dados.cidade) setCidade(dados.cidade);
    if (dados.uf) setUf(dados.uf);
  }

  async function preencherPorCep() {
    const limpo = normalizarCep(cep);
    if (limpo.length !== 8) {
      setAvisoBrasilApi('Informe os 8 dígitos do CEP para autopreencher o endereço.');
      return;
    }
    setBuscandoCep(true);
    setAvisoBrasilApi(null);
    const dados = await consultarCepBrasilApi(limpo);
    setBuscandoCep(false);

    if (!dados) {
      setAvisoBrasilApi(
        'Não foi possível consultar o CEP na BrasilAPI agora. Preencha o endereço manualmente.'
      );
      return;
    }

    setCep(formatarCep(dados.cep));
    if (dados.logradouro) setLogradouro(dados.logradouro);
    if (dados.bairro) setBairro(dados.bairro);
    if (dados.cidade) setCidade(dados.cidade);
    if (dados.uf) setUf(dados.uf);
  }

  async function submeterOnboarding(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    const checkSlug = validarSlugInstituicao(slug);
    if (!checkSlug.valido) {
      setErro(checkSlug.erro ?? 'Slug inválido.');
      return;
    }

    const checkDoc = validarDocumentoInstitucional(documento);
    if (!checkDoc.valido) {
      setErro(checkDoc.erro ?? 'CNPJ ou CPF inválido.');
      return;
    }

    if (!sessaoSemPerfil) {
      if (senha.length < 8) {
        setErro('A senha do administrador deve conter pelo menos 8 caracteres.');
        return;
      }
      if (senha !== confirmarSenha) {
        setErro('A confirmação da senha não coincide com a senha informada.');
        return;
      }
    }

    setEnviando(true);
    try {
      const resposta = await fetch('/v1/instituicoes', {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.keyflow.v1+json',
          'Content-Type': 'application/json',
          'Idempotency-Key': gerarIdempotencyKey(),
        },
        body: JSON.stringify({
          nome: nome.trim(),
          slug: slug.trim().toLowerCase(),
          documento: normalizarDocumentoInstitucional(documento),
          cep: normalizarCep(cep) || null,
          logradouro: logradouro.trim() || null,
          numero: numero.trim() || null,
          complemento: complemento.trim() || null,
          bairro: bairro.trim() || null,
          cidade: cidade.trim() || null,
          uf: uf.trim().toUpperCase() || null,
          timezone,
          tipo_plano: 'teste_gratis',
          nome_operador: nomeOperador.trim() || 'Administrador',
          ...(sessaoSemPerfil ? {} : { email: email.trim(), senha }),
        }),
      });

      const payload = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(
          payload?.detail ||
            payload?.title ||
            `Não foi possível concluir o cadastro (${resposta.status}).`
        );
        return;
      }

      if (resposta.status === 202 || payload?.requer_confirmacao_email) {
        setResultado({
          tipo: 'confirmar_email',
          email: payload?.email ?? email.trim(),
          slug: payload?.slug ?? slug.trim(),
          mensagem:
            payload?.mensagem ??
            'Instituição iniciada! Confirme o link enviado ao seu e-mail para ativar o acesso.',
        });
        return;
      }

      setResultado({ tipo: 'criada', instituicao: payload as InstituicaoDetalhe });
    } catch {
      setErro('Falha de conexão ao enviar o cadastro. Verifique sua rede e tente novamente.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/logo-keyflow.jpg"
              alt="Logo KeyFlow"
              className="h-12 w-12 rounded-xl object-cover border border-slate-200 bg-white shadow-sm"
            />
            <div>
              <div className="text-lg font-bold tracking-tight text-slate-900">KeyFlow</div>
              <div className="text-xs text-slate-500">
                Cadastro Institucional — Teste Grátis 14 dias
              </div>
            </div>
          </Link>

          <Link
            href="/login"
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Já possui conta? Entrar no Painel
          </Link>
        </div>

        {verificandoSessao ? (
          <div
            role="status"
            aria-busy="true"
            className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500 shadow-sm"
          >
            Preparando formulário de cadastro...
          </div>
        ) : jaPossuiInstituicao ? (
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-3">
            <h1 className="text-lg font-bold text-slate-900">
              Sua conta já está vinculada a uma instituição
            </h1>
            <p className="text-sm text-slate-600">
              Acesse o painel operacional para gerenciar empréstimos ou abra as configurações da sua
              instituição.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <span>Ir para o Painel</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/configuracoes"
                className="inline-flex items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Configurações da Instituição
              </Link>
            </div>
          </div>
        ) : resultado?.tipo === 'criada' ? (
          <div
            role="status"
            className="bg-white rounded-xl border border-emerald-200 p-6 sm:p-8 shadow-sm space-y-5"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Instituição criada e pronta para operar!
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  <strong>{resultado.instituicao.nome}</strong> foi ativada no período de avaliação
                  gratuita de 14 dias (até{' '}
                  {formatarDataHora(
                    resultado.instituicao.prazo_teste_expira_em,
                    resultado.instituicao.timezone
                  )}
                  ).
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
              <div>
                <strong>Portal Público (Totem / Autoatendimento):</strong>{' '}
                <span className="font-mono">/{resultado.instituicao.slug}/retirada</span>
              </div>
              <div>
                <strong>Fuso Horário:</strong> {resultado.instituicao.timezone}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <span>Acessar Painel da Instituição</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={`/${resultado.instituicao.slug}/retirada`}
                target="_blank"
                className="inline-flex items-center rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Ver Totem Público
              </Link>
            </div>
          </div>
        ) : resultado?.tipo === 'confirmar_email' ? (
          <div
            role="status"
            className="bg-white rounded-xl border border-blue-200 p-6 sm:p-8 shadow-sm space-y-4"
          >
            <div className="flex items-start gap-3">
              <MailCheck className="h-6 w-6 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Verifique seu e-mail para ativar a conta
                </h1>
                <p className="mt-1 text-sm text-slate-600">{resultado.mensagem}</p>
                <p className="mt-2 text-xs text-slate-500">
                  E-mail cadastrado: <strong>{resultado.email}</strong>
                </p>
              </div>
            </div>
            <div className="pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <span>Ir para Login</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submeterOnboarding} className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Cadastrar Nova Instituição
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Configure sua unidade de ensino ou laboratório em poucos passos e inicie o controle
                presencial de chaves e periféricos.
              </p>
            </div>

            {erro && (
              <div
                role="alert"
                className="rounded-lg bg-red-50 border border-red-200 p-4 flex items-start gap-2.5 text-sm text-red-800"
              >
                <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
                <span>{erro}</span>
              </div>
            )}

            {/* Passo 1: Dados da Instituição */}
            <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
              <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
                <Building2 className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    1. Dados Básicos e Identificação
                  </h2>
                  <p className="text-xs text-slate-500">
                    Informe o CNPJ para autopreencher via BrasilAPI ou digite manualmente (RN001 /
                    RN003).
                  </p>
                </div>
              </div>

              {avisoBrasilApi && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                  {avisoBrasilApi}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="onb-documento"
                    className="block text-xs font-medium text-slate-700"
                  >
                    CNPJ ou CPF da Instituição *
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      id="onb-documento"
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={18}
                      value={documento}
                      onChange={(e) =>
                        setDocumento(formatarDocumentoInstitucional(e.target.value))
                      }
                      placeholder="00.000.000/0001-00"
                      className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      disabled={buscandoCnpj}
                      onClick={preencherPorCnpj}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 shrink-0"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>{buscandoCnpj ? 'Consultando...' : 'CNPJ'}</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="onb-timezone"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Fuso Horário Operacional *
                  </label>
                  <select
                    id="onb-timezone"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    {TIMEZONES_BRASIL.map((tz) => (
                      <option key={tz.valor} value={tz.valor}>
                        {tz.rotulo}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="onb-nome"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Nome da Instituição / Campus *
                  </label>
                  <input
                    id="onb-nome"
                    type="text"
                    required
                    minLength={3}
                    maxLength={200}
                    value={nome}
                    onChange={(e) => atualizarNome(e.target.value)}
                    placeholder="Ex.: IFPE Campus Recife"
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="onb-slug"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Slug de Acesso Público (imutável após criação) *
                  </label>
                  <input
                    id="onb-slug"
                    type="text"
                    required
                    minLength={3}
                    maxLength={100}
                    value={slug}
                    onChange={(e) => {
                      setSlugEditadoManual(true);
                      setSlug(gerarSlugInstituicao(e.target.value));
                    }}
                    placeholder="ex.: ifpe-recife"
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    URL do totem: <span className="font-mono">/{slug || 'sua-instituicao'}/retirada</span>
                  </p>
                </div>
              </div>

              {/* Endereço */}
              <div className="border-t border-slate-200 pt-4 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <MapPin className="h-4 w-4 text-blue-600" />
                  <span>Endereço da Unidade</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
                  <div className="lg:col-span-2">
                    <label
                      htmlFor="onb-cep"
                      className="block text-xs font-medium text-slate-700"
                    >
                      CEP
                    </label>
                    <div className="mt-1 flex gap-2">
                      <input
                        id="onb-cep"
                        type="text"
                        inputMode="numeric"
                        maxLength={9}
                        value={cep}
                        onChange={(e) => setCep(formatarCep(e.target.value))}
                        placeholder="00000-000"
                        className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        disabled={buscandoCep}
                        onClick={preencherPorCep}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 shrink-0"
                      >
                        <Search className="h-3.5 w-3.5" />
                        <span>{buscandoCep ? '...' : 'CEP'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label
                      htmlFor="onb-logradouro"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Logradouro
                    </label>
                    <input
                      id="onb-logradouro"
                      type="text"
                      value={logradouro}
                      onChange={(e) => setLogradouro(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="onb-numero"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Número
                    </label>
                    <input
                      id="onb-numero"
                      type="text"
                      value={numero}
                      onChange={(e) => setNumero(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label
                      htmlFor="onb-complemento"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Complemento
                    </label>
                    <input
                      id="onb-complemento"
                      type="text"
                      value={complemento}
                      onChange={(e) => setComplemento(e.target.value)}
                      placeholder="Bloco, Prédio..."
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label
                      htmlFor="onb-bairro"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Bairro
                    </label>
                    <input
                      id="onb-bairro"
                      type="text"
                      value={bairro}
                      onChange={(e) => setBairro(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="onb-cidade"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Cidade
                    </label>
                    <input
                      id="onb-cidade"
                      type="text"
                      value={cidade}
                      onChange={(e) => setCidade(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="onb-uf"
                      className="block text-xs font-medium text-slate-700"
                    >
                      UF
                    </label>
                    <select
                      id="onb-uf"
                      value={uf}
                      onChange={(e) => setUf(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    >
                      <option value="">—</option>
                      {UFS_BRASIL.map((sigla) => (
                        <option key={sigla} value={sigla}>
                          {sigla}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </section>

            {/* Passo 2: Plano Inicial (Doc 05 §3.2 — sem cupons conforme PEND001) */}
            <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    2. Plano Inicial — Teste Grátis (14 dias)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Acesso operacional completo a empréstimos, totem público, inventário e trilha
                    de auditoria. Sem cobrança automática.
                  </p>
                </div>
              </div>
            </section>

            {/* Passo 3: Primeiro Administrador */}
            <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
              <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
                <UserCheck className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    3. Primeiro Administrador da Instituição
                  </h2>
                  <p className="text-xs text-slate-500">
                    {sessaoSemPerfil
                      ? `Você já está autenticado como ${email || 'usuário atual'}. Informe seu nome para vincular o perfil de Administrador.`
                      : 'Credenciais do responsável inicial pela gestão institucional no KeyFlow.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className={sessaoSemPerfil ? 'sm:col-span-2' : ''}>
                  <label
                    htmlFor="onb-nome-operador"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Nome Completo do Administrador *
                  </label>
                  <input
                    id="onb-nome-operador"
                    type="text"
                    required
                    minLength={3}
                    maxLength={200}
                    value={nomeOperador}
                    onChange={(e) => setNomeOperador(e.target.value)}
                    placeholder="Ex.: Profa. Ana Beatriz Lima"
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                {!sessaoSemPerfil && (
                  <>
                    <div>
                      <label
                        htmlFor="onb-email"
                        className="block text-xs font-medium text-slate-700"
                      >
                        E-mail Institucional *
                      </label>
                      <input
                        id="onb-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="coord.labs@instituicao.edu.br"
                        className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="onb-senha"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Senha de Acesso (mín. 8 caracteres) *
                      </label>
                      <input
                        id="onb-senha"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={senha}
                        onChange={(e) => setSenha(e.target.value)}
                        className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="onb-confirmar-senha"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Confirmar Senha *
                      </label>
                      <input
                        id="onb-confirmar-senha"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmarSenha}
                        onChange={(e) => setConfirmarSenha(e.target.value)}
                        className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>
                  </>
                )}
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <Link
                href="/login"
                className="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </Link>
              <button
                type="submit"
                disabled={enviando}
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                <span>{enviando ? 'Criando instituição...' : 'Concluir Cadastro (14 dias grátis)'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
