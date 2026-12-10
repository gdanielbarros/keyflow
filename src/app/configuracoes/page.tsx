'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Globe,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { PainelShell } from '@/components/PainelShell';
import { BadgeEstado } from '@/components/BadgesEstado';
import {
  consultarCepBrasilApi,
  formatarDataHora,
  requisicaoApi,
} from '@/lib/cliente-api';
import {
  TIMEZONES_BRASIL,
  UFS_BRASIL,
  formatarCep,
  formatarDocumentoInstitucional,
  normalizarCep,
  podeAtivarPlanoInstituicao,
} from '@/lib/dominio/instituicao';
import type { InstituicaoDetalhe, PerfilAutenticado } from '@/lib/dominio/tipos';

export default function ConfiguracoesPage() {
  const [perfil, setPerfil] = useState<PerfilAutenticado | null>(null);
  const [instituicao, setInstituicao] = useState<InstituicaoDetalhe | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  // Campos editáveis (Doc 05 §11.1 e §11.3)
  const [nome, setNome] = useState('');
  const [cep, setCep] = useState('');
  const [logradouro, setLogradouro] = useState('');
  const [numero, setNumero] = useState('');
  const [complemento, setComplemento] = useState('');
  const [bairro, setBairro] = useState('');
  const [cidade, setCidade] = useState('');
  const [uf, setUf] = useState('');
  const [timezone, setTimezone] = useState('America/Sao_Paulo');

  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmandoPlano, setConfirmandoPlano] = useState(false);
  const [ativandoPlano, setAtivandoPlano] = useState(false);

  const sincronizarFormulario = useCallback((inst: InstituicaoDetalhe) => {
    setInstituicao(inst);
    setNome(inst.nome ?? '');
    setCep(formatarCep(inst.cep));
    setLogradouro(inst.logradouro ?? '');
    setNumero(inst.numero ?? '');
    setComplemento(inst.complemento ?? '');
    setBairro(inst.bairro ?? '');
    setCidade(inst.cidade ?? '');
    setUf(inst.uf ?? '');
    setTimezone(inst.timezone || 'America/Sao_Paulo');
  }, []);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const dadosPerfil = await requisicaoApi<PerfilAutenticado>('/v1/perfis/me');
      const instResumo = Array.isArray(dadosPerfil.instituicao)
        ? dadosPerfil.instituicao[0]
        : dadosPerfil.instituicao;
      const perfilNormalizado = { ...dadosPerfil, instituicao: instResumo };
      setPerfil(perfilNormalizado);

      if (perfilNormalizado.funcao !== 'administrador') {
        setCarregando(false);
        return;
      }

      const inst = await requisicaoApi<InstituicaoDetalhe>(
        `/v1/instituicoes/${perfilNormalizado.tenant_id}`
      );
      sincronizarFormulario(inst);
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : 'Erro ao carregar configurações da instituição.'
      );
    } finally {
      setCarregando(false);
    }
  }, [sincronizarFormulario]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function preencherPorCep(valorCep = cep) {
    const limpo = normalizarCep(valorCep);
    if (limpo.length !== 8) {
      setAvisoCep('Informe os 8 dígitos do CEP para buscar automaticamente.');
      return;
    }
    setBuscandoCep(true);
    setAvisoCep(null);
    const endereco = await consultarCepBrasilApi(limpo);
    setBuscandoCep(false);

    if (!endereco) {
      setAvisoCep(
        'Não foi possível consultar o CEP na BrasilAPI no momento. Você pode preencher o endereço manualmente.'
      );
      return;
    }

    setCep(formatarCep(endereco.cep));
    if (endereco.logradouro) setLogradouro(endereco.logradouro);
    if (endereco.bairro) setBairro(endereco.bairro);
    if (endereco.cidade) setCidade(endereco.cidade);
    if (endereco.uf) setUf(endereco.uf);
  }

  async function salvarDadosCadastrais(e: React.FormEvent) {
    e.preventDefault();
    if (!instituicao) return;
    setSalvando(true);
    setErro(null);
    setSucesso(null);

    try {
      const atualizada = await requisicaoApi<InstituicaoDetalhe>(
        `/v1/instituicoes/${instituicao.id}`,
        {
          metodo: 'PATCH',
          body: {
            nome: nome.trim(),
            cep: normalizarCep(cep) || null,
            logradouro: logradouro.trim() || null,
            numero: numero.trim() || null,
            complemento: complemento.trim() || null,
            bairro: bairro.trim() || null,
            cidade: cidade.trim() || null,
            uf: uf.trim().toUpperCase() || null,
            timezone,
          },
        }
      );
      sincronizarFormulario(atualizada);
      setSucesso('Configurações institucionais salvas com sucesso.');
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao salvar alterações.');
    } finally {
      setSalvando(false);
    }
  }

  async function ativarPlanoProfissional() {
    if (!instituicao) return;
    setAtivandoPlano(true);
    setErro(null);
    setSucesso(null);

    try {
      const atualizada = await requisicaoApi<InstituicaoDetalhe>(
        `/v1/instituicoes/${instituicao.id}/ativar`,
        {
          metodo: 'POST',
          body: { tipo_plano: 'profissional' },
        }
      );
      sincronizarFormulario(atualizada);
      setConfirmandoPlano(false);
      setSucesso('Plano Profissional ativado! O limite do período de teste foi removido.');
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao ativar o Plano Profissional.');
    } finally {
      setAtivandoPlano(false);
    }
  }

  if (!carregando && perfil && perfil.funcao !== 'administrador') {
    return (
      <PainelShell>
        <div
          role="alert"
          className="bg-white rounded-xl border border-amber-200 p-6 max-w-xl space-y-3 shadow-sm"
        >
          <div className="flex items-center gap-2 text-amber-800 font-semibold text-base">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <span>Acesso restrito a Administradores</span>
          </div>
          <p className="text-sm text-slate-600">
            As configurações cadastrais, o fuso horário e a gestão de assinatura da instituição só
            podem ser alterados por operadores com perfil de Administrador (RN012 / RN014).
          </p>
          <div className="pt-1 flex gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Voltar ao Painel
            </Link>
            <Link
              href="/perfil"
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Ir para Meu Perfil
            </Link>
          </div>
        </div>
      </PainelShell>
    );
  }

  const somenteLeitura = Boolean(instituicao && !instituicao.acesso_operacional);
  const elegibilidadePlano = instituicao
    ? podeAtivarPlanoInstituicao(
        instituicao.situacao_assinatura,
        instituicao.estado_instituicao
      )
    : { valido: false };

  return (
    <PainelShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Configurações da Instituição
            </h1>
            <p className="text-sm text-slate-600">
              Gerencie dados cadastrais, endereço, fuso horário operacional e situação do plano.
            </p>
          </div>
          <button
            type="button"
            onClick={carregar}
            disabled={carregando}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${carregando ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>

        {erro && (
          <div
            role="alert"
            className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-800"
          >
            {erro}
          </div>
        )}

        {sucesso && (
          <div
            role="status"
            className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{sucesso}</span>
          </div>
        )}

        {carregando || !instituicao ? (
          <div
            role="status"
            aria-busy="true"
            className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500"
          >
            Carregando dados da instituição...
          </div>
        ) : (
          <>
            {/* Seção 1: Plano e Assinatura (Doc 05 §11.2 — sem ações de super_admin) */}
            <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="h-5 w-5 text-blue-600" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Plano e Assinatura
                    </h2>
                    <p className="text-xs text-slate-500">
                      Status comercial e operacional atual desta instituição no KeyFlow.
                    </p>
                  </div>
                </div>

                {elegibilidadePlano.valido && !confirmandoPlano && (
                  <button
                    type="button"
                    onClick={() => setConfirmandoPlano(true)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Ativar Plano Profissional</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-xs font-medium text-slate-500">Plano Atual</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <BadgeEstado valor={instituicao.tipo_plano} />
                    {instituicao.isento && (
                      <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                        Isento
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-xs font-medium text-slate-500">Situação da Assinatura</div>
                  <div className="mt-1.5">
                    <BadgeEstado valor={instituicao.situacao_assinatura} />
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-xs font-medium text-slate-500">Estado e Acesso</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <BadgeEstado valor={instituicao.estado_instituicao} />
                    <span className="text-xs text-slate-600">
                      ({instituicao.acesso_operacional ? 'Escrita ativa' : 'Somente leitura'})
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-xs font-medium text-slate-500">
                    {instituicao.isento
                      ? 'Vigência da Isenção'
                      : 'Expiração do Período de Teste'}
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-900">
                    {instituicao.isento
                      ? instituicao.isento_ate
                        ? formatarDataHora(instituicao.isento_ate, instituicao.timezone)
                        : 'Isenção permanente'
                      : instituicao.prazo_teste_expira_em
                        ? formatarDataHora(
                            instituicao.prazo_teste_expira_em,
                            instituicao.timezone
                          )
                        : 'Sem expiração (Plano ativo)'}
                  </div>
                </div>
              </div>

              {confirmandoPlano && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                  <div className="text-sm font-semibold text-emerald-950">
                    Confirmar ativação do Plano Profissional?
                  </div>
                  <p className="text-xs text-emerald-900">
                    A instituição passará imediatamente para a situação <strong>Ativa</strong> no{' '}
                    <strong>Plano Profissional</strong>, removendo a data de expiração do período de
                    teste gratuito e registrando o evento na trilha de auditoria.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={ativandoPlano}
                      onClick={ativarPlanoProfissional}
                      className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {ativandoPlano ? 'Ativando plano...' : 'Confirmar Ativação'}
                    </button>
                    <button
                      type="button"
                      disabled={ativandoPlano}
                      onClick={() => setConfirmandoPlano(false)}
                      className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Seção 2: Dados Cadastrais, Endereço e Fuso Horário (Doc 05 §11.1 e §11.3) */}
            <form
              onSubmit={salvarDadosCadastrais}
              className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6"
            >
              <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
                <Building2 className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Identificação Institucional e Fuso Horário
                  </h2>
                  <p className="text-xs text-slate-500">
                    O documento e o slug são permanentes após o cadastro inicial (RN001 / RN002).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="cfg-nome"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Nome da Instituição *
                  </label>
                  <input
                    id="cfg-nome"
                    type="text"
                    required
                    minLength={3}
                    maxLength={200}
                    disabled={somenteLeitura}
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-documento"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Documento (CNPJ / CPF — imutável)
                  </label>
                  <input
                    id="cfg-documento"
                    type="text"
                    readOnly
                    value={formatarDocumentoInstitucional(instituicao.documento)}
                    className="mt-1 block w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-mono text-slate-600 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-slug"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Slug do Portal Público (imutável)
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id="cfg-slug"
                      type="text"
                      readOnly
                      value={instituicao.slug}
                      className="block w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-mono text-slate-600 cursor-not-allowed"
                    />
                    <Link
                      href={`/${instituicao.slug}/retirada`}
                      target="_blank"
                      title="Abrir portal público de retirada"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="cfg-timezone"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
                  >
                    <Globe className="h-3.5 w-3.5 text-slate-500" />
                    <span>Fuso Horário Operacional (RN075) *</span>
                  </label>
                  <select
                    id="cfg-timezone"
                    disabled={somenteLeitura}
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
                  >
                    {TIMEZONES_BRASIL.map((tz) => (
                      <option key={tz.valor} value={tz.valor}>
                        {tz.rotulo} — {tz.valor}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5 space-y-4">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-blue-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Endereço Institucional (Autopreenchimento BrasilAPI — RN003)
                  </h3>
                </div>

                {avisoCep && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                    {avisoCep}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
                  <div className="lg:col-span-2">
                    <label
                      htmlFor="cfg-cep"
                      className="block text-xs font-medium text-slate-700"
                    >
                      CEP
                    </label>
                    <div className="mt-1 flex gap-2">
                      <input
                        id="cfg-cep"
                        type="text"
                        inputMode="numeric"
                        maxLength={9}
                        disabled={somenteLeitura}
                        value={cep}
                        onChange={(e) => setCep(formatarCep(e.target.value))}
                        placeholder="00000-000"
                        className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
                      />
                      <button
                        type="button"
                        disabled={somenteLeitura || buscandoCep}
                        onClick={() => preencherPorCep(cep)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 shrink-0"
                      >
                        <Search className="h-3.5 w-3.5" />
                        <span>{buscandoCep ? 'Buscando...' : 'Buscar'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label
                      htmlFor="cfg-logradouro"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Logradouro
                    </label>
                    <input
                      id="cfg-logradouro"
                      type="text"
                      disabled={somenteLeitura}
                      value={logradouro}
                      onChange={(e) => setLogradouro(e.target.value)}
                      placeholder="Rua, Avenida, Rodovia..."
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-numero"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Número
                    </label>
                    <input
                      id="cfg-numero"
                      type="text"
                      disabled={somenteLeitura}
                      value={numero}
                      onChange={(e) => setNumero(e.target.value)}
                      placeholder="S/N"
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label
                      htmlFor="cfg-complemento"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Complemento
                    </label>
                    <input
                      id="cfg-complemento"
                      type="text"
                      disabled={somenteLeitura}
                      value={complemento}
                      onChange={(e) => setComplemento(e.target.value)}
                      placeholder="Bloco, Prédio, Sala..."
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label
                      htmlFor="cfg-bairro"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Bairro
                    </label>
                    <input
                      id="cfg-bairro"
                      type="text"
                      disabled={somenteLeitura}
                      value={bairro}
                      onChange={(e) => setBairro(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-cidade"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Cidade
                    </label>
                    <input
                      id="cfg-cidade"
                      type="text"
                      disabled={somenteLeitura}
                      value={cidade}
                      onChange={(e) => setCidade(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-uf"
                      className="block text-xs font-medium text-slate-700"
                    >
                      UF
                    </label>
                    <select
                      id="cfg-uf"
                      disabled={somenteLeitura}
                      value={uf}
                      onChange={(e) => setUf(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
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

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <div className="text-xs text-slate-500">
                  Última atualização:{' '}
                  {formatarDataHora(instituicao.atualizado_em, instituicao.timezone)}
                </div>
                <button
                  type="submit"
                  disabled={salvando || somenteLeitura}
                  className="inline-flex items-center rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {salvando ? 'Salvando alterações...' : 'Salvar Configurações'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </PainelShell>
  );
}
