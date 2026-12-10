'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Settings,
  UserCircle,
} from 'lucide-react';
import { PainelShell } from '@/components/PainelShell';
import { BadgeEstado } from '@/components/BadgesEstado';
import { formatarDataHora, requisicaoApi } from '@/lib/cliente-api';
import { criarClienteSupabaseNavegador } from '@/lib/supabase/client';
import type { PerfilAutenticado } from '@/lib/dominio/tipos';

export default function PerfilPage() {
  const [perfil, setPerfil] = useState<PerfilAutenticado | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const [nome, setNome] = useState('');
  const [salvandoNome, setSalvandoNome] = useState(false);

  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [alterandoSenha, setAlterandoSenha] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const dados = await requisicaoApi<PerfilAutenticado>('/v1/perfis/me');
      const inst = Array.isArray(dados.instituicao)
        ? dados.instituicao[0]
        : dados.instituicao;
      const normalizado = { ...dados, instituicao: inst };
      setPerfil(normalizado);
      setNome(normalizado.nome ?? '');
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao carregar dados do perfil.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function salvarPerfil(e: React.FormEvent) {
    e.preventDefault();
    setSalvandoNome(true);
    setErro(null);
    setSucesso(null);

    try {
      await requisicaoApi('/v1/perfis/me', {
        metodo: 'PATCH',
        body: { nome: nome.trim() },
      });
      await carregar();
      setSucesso('Nome de exibição atualizado com sucesso.');
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível atualizar seu nome.');
    } finally {
      setSalvandoNome(false);
    }
  }

  async function atualizarSenha(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSucesso(null);

    if (novaSenha.length < 8) {
      setErro('A nova senha deve conter pelo menos 8 caracteres.');
      return;
    }

    if (novaSenha !== confirmarSenha) {
      setErro('A confirmação da senha não coincide com a nova senha.');
      return;
    }

    setAlterandoSenha(true);
    try {
      const supabase = criarClienteSupabaseNavegador();
      const { error } = await supabase.auth.updateUser({ password: novaSenha });
      if (error) {
        setErro(error.message || 'Falha ao atualizar a senha.');
        return;
      }
      setNovaSenha('');
      setConfirmarSenha('');
      setSucesso('Senha alterada com sucesso.');
    } catch {
      setErro('Falha de comunicação com o serviço de autenticação.');
    } finally {
      setAlterandoSenha(false);
    }
  }

  const somenteLeitura = Boolean(perfil && !perfil.instituicao?.acesso_operacional);

  return (
    <PainelShell>
      <div className="space-y-6 max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Meu Perfil
            </h1>
            <p className="text-sm text-slate-600">
              Seus dados operacionais, vínculo institucional e segurança da conta.
            </p>
          </div>

          {perfil?.funcao === 'administrador' && (
            <Link
              href="/configuracoes"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Configurações da Instituição</span>
            </Link>
          )}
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

        {carregando || !perfil ? (
          <div
            role="status"
            aria-busy="true"
            className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500"
          >
            Carregando seu perfil...
          </div>
        ) : (
          <div className="space-y-6">
            {/* Dados do Operador */}
            <form
              onSubmit={salvarPerfil}
              className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5"
            >
              <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
                <UserCircle className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Identificação do Operador
                  </h2>
                  <p className="text-xs text-slate-500">
                    Este nome é exibido nos registros de atendimento e auditoria institucional.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="perfil-nome"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Nome de Exibição *
                  </label>
                  <input
                    id="perfil-nome"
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
                    htmlFor="perfil-email"
                    className="block text-xs font-medium text-slate-700"
                  >
                    E-mail de Acesso
                  </label>
                  <input
                    id="perfil-email"
                    type="email"
                    readOnly
                    value={perfil.email ?? '—'}
                    className="mt-1 block w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600 cursor-not-allowed"
                  />
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-700">Função na Instituição</div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-900 capitalize">
                    {perfil.funcao}
                  </div>
                </div>

                {perfil.criado_em && (
                  <div>
                    <div className="text-xs font-medium text-slate-700">Operador desde</div>
                    <div className="mt-1.5 text-sm text-slate-700">
                      {formatarDataHora(perfil.criado_em, perfil.instituicao?.timezone)}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end border-t border-slate-200 pt-4">
                <button
                  type="submit"
                  disabled={salvandoNome || somenteLeitura}
                  className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {salvandoNome ? 'Salvando...' : 'Salvar Nome'}
                </button>
              </div>
            </form>

            {/* Vínculo Institucional (Doc 05 §13) */}
            <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
                <Building2 className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Vínculo Institucional
                  </h2>
                  <p className="text-xs text-slate-500">
                    Resumo da instituição e situação operacional atual (`GET /v1/perfis/me`).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <div className="text-xs font-medium text-slate-500">Instituição e Slug</div>
                  <div className="mt-1 font-semibold text-slate-900">
                    {perfil.instituicao?.nome}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    /{perfil.instituicao?.slug}/retirada
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-500">Assinatura e Estado</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <BadgeEstado valor={perfil.instituicao?.situacao_assinatura} />
                    <BadgeEstado valor={perfil.instituicao?.estado_instituicao} />
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-500">
                    Acesso Operacional / Fuso
                  </div>
                  <div className="mt-1 font-medium text-slate-900">
                    {perfil.instituicao?.acesso_operacional
                      ? 'Escrita e atendimento liberados'
                      : 'Modo somente leitura'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {perfil.instituicao?.timezone} • Idioma pt-BR
                  </div>
                </div>
              </div>
            </section>

            {/* Segurança: Alterar Senha (Doc 05 §13) */}
            <form
              onSubmit={atualizarSenha}
              className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5"
            >
              <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
                <KeyRound className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Segurança — Alterar Senha
                  </h2>
                  <p className="text-xs text-slate-500">
                    Defina uma nova senha de acesso com no mínimo 8 caracteres.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="nova-senha"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Nova Senha *
                  </label>
                  <input
                    id="nova-senha"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={novaSenha}
                    onChange={(e) => setNovaSenha(e.target.value)}
                    placeholder="Mínimo de 8 caracteres"
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="confirmar-senha"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Confirmar Nova Senha *
                  </label>
                  <input
                    id="confirmar-senha"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmarSenha}
                    onChange={(e) => setConfirmarSenha(e.target.value)}
                    placeholder="Repita a nova senha"
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-200 pt-4">
                <button
                  type="submit"
                  disabled={alterandoSenha}
                  className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
                >
                  {alterandoSenha ? 'Atualizando senha...' : 'Atualizar Senha'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </PainelShell>
  );
}
