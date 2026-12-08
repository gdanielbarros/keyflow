'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  KeyRound,
  RefreshCw,
  UserX,
  Wrench,
} from 'lucide-react';
import { PainelShell } from '@/components/PainelShell';
import { BadgeEstado } from '@/components/BadgesEstado';
import { formatarDataHora, requisicaoApi } from '@/lib/cliente-api';
import type { ResumoDashboard } from '@/lib/dominio/tipos';

interface EmprestimoLista {
  id: string;
  situacao: string;
  solicitado_em: string;
  retirado_em: string | null;
  atraso_marcado_em: string | null;
  pessoa: { id: string; nome: string; cpf_mascarado: string } | null;
  emprestimo_itens: Array<{
    id: string;
    situacao: string;
    item: { nome: string; identificador: string; tipo: string } | null;
  }>;
}

export default function DashboardPage() {
  const [resumo, setResumo] = useState<ResumoDashboard | null>(null);
  const [filaAtencao, setFilaAtencao] = useState<EmprestimoLista[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [acaoId, setAcaoId] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [dadosResumo, empResp] = await Promise.all([
        requisicaoApi<ResumoDashboard>('/v1/dashboard/resumo'),
        requisicaoApi<{ data: EmprestimoLista[] }>('/v1/emprestimos?per_page=15'),
      ]);
      setResumo(dadosResumo);
      setFilaAtencao(
        (empResp.data ?? []).filter((e) =>
          ['aguardando_confirmacao', 'atraso_marcado', 'ativo'].includes(e.situacao)
        )
      );
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao carregar indicadores.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function confirmarRapido(id: string) {
    setAcaoId(id);
    setErro(null);
    try {
      await requisicaoApi(`/v1/emprestimos/${id}/confirmar`, {
        metodo: 'POST',
        body: {},
      });
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao confirmar retirada.');
    } finally {
      setAcaoId(null);
    }
  }

  return (
    <PainelShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Painel Operacional
            </h1>
            <p className="text-sm text-slate-600">
              Visão em tempo real de disponibilidade de chaves, retiradas no balcão e alertas.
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
          <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-800">
            {erro}
          </div>
        )}

        {/* Cards KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Disponíveis</span>
              <KeyRound className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {resumo?.itens_disponiveis ?? '—'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Emprestados</span>
              <KeyRound className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {resumo?.itens_emprestados ?? '—'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-amber-200 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-amber-700">
              <span>Aguardando Balcão</span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-amber-900">
              {resumo?.operacoes_aguardando_confirmacao ?? '—'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-red-200 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-red-700">
              <span>Em Atraso</span>
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-red-900">
              {resumo?.operacoes_atraso_marcado ?? '—'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pessoas Bloqueadas</span>
              <UserX className="h-4 w-4 text-red-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {resumo?.pessoas_bloqueadas ?? '—'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Em Manutenção</span>
              <Wrench className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {resumo?.itens_manutencao ?? '—'}
            </div>
          </div>
        </div>

        {/* Fila de operacoes em andamento */}
        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Operações Aguardando Confirmação, Ativas e em Atraso
              </h2>
              <p className="text-xs text-slate-500">
                Confirme solicitações do totem ou gerencie devoluções parciais e atrasos.
              </p>
            </div>
            <Link
              href="/emprestimos"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              <span>Ver todas</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {carregando ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Carregando operações ativas...
            </div>
          ) : filaAtencao.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhuma operação pendente ou em andamento no momento.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-6 py-3 text-left font-medium">Pessoa (CPF LGPD)</th>
                    <th className="px-6 py-3 text-left font-medium">Itens Vinculados</th>
                    <th className="px-6 py-3 text-left font-medium">Situação</th>
                    <th className="px-6 py-3 text-left font-medium">Solicitado em</th>
                    <th className="px-6 py-3 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filaAtencao.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <div className="font-medium text-slate-900">
                          {emp.pessoa?.nome ?? '—'}
                        </div>
                        <div className="text-xs font-mono text-slate-500">
                          {emp.pessoa?.cpf_mascarado}
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {(emp.emprestimo_itens ?? []).map((ei) => (
                            <span
                              key={ei.id}
                              className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                            >
                              {ei.item?.nome} ({ei.item?.identificador})
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        <BadgeEstado valor={emp.situacao} />
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-600">
                        {formatarDataHora(emp.solicitado_em)}
                      </td>
                      <td className="px-6 py-3.5 text-right space-x-2 whitespace-nowrap">
                        {emp.situacao === 'aguardando_confirmacao' && (
                          <button
                            type="button"
                            disabled={acaoId === emp.id}
                            onClick={() => confirmarRapido(emp.id)}
                            className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {acaoId === emp.id ? 'Confirmando...' : 'Confirmar Retirada'}
                          </button>
                        )}
                        <Link
                          href={`/emprestimos/${emp.id}`}
                          className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Gerenciar
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </PainelShell>
  );
}
