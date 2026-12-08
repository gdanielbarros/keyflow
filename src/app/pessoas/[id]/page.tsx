'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Lock, Unlock } from 'lucide-react';
import { PainelShell } from '@/components/PainelShell';
import { BadgeEstado } from '@/components/BadgesEstado';
import { formatarDataHora, requisicaoApi } from '@/lib/cliente-api';
import { formatarCpfCompleto } from '@/lib/dominio/cpf';

interface DetalhePessoa {
  id: string;
  nome: string;
  cpf: string | null;
  cpf_mascarado: string;
  situacao_cadastral: string;
  quantidade_atrasos: number;
  esta_bloqueada: boolean;
  motivo_bloqueio: string | null;
  justificativa_bloqueio: string | null;
  justificativa_desbloqueio: string | null;
  pode_retirar: boolean;
  versao: number;
  criado_em: string;
  emprestimos_recentes: Array<{
    id: string;
    situacao: string;
    solicitado_em: string;
    retirado_em: string | null;
    devolvido_em: string | null;
  }>;
}

export default function DetalhePessoaPage() {
  const params = useParams<{ id: string }>();
  const id = String(params?.id ?? '');

  const [pessoa, setPessoa] = useState<DetalhePessoa | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [justificativa, setJustificativa] = useState('');
  const [processando, setProcessando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const resp = await requisicaoApi<DetalhePessoa>(`/v1/pessoas/${id}`);
      setPessoa(resp);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao carregar pessoa.');
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) carregar();
  }, [id, carregar]);

  async function alternarBloqueioManual(e: React.FormEvent) {
    e.preventDefault();
    if (!pessoa) return;
    setProcessando(true);
    setErro(null);
    try {
      const rota = pessoa.esta_bloqueada
        ? `/v1/pessoas/${id}/desbloquear`
        : `/v1/pessoas/${id}/bloquear`;
      await requisicaoApi(rota, {
        metodo: 'POST',
        ifMatch: pessoa.versao,
        body: { justificativa, versao: pessoa.versao },
      });
      setJustificativa('');
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao atualizar bloqueio.');
    } finally {
      setProcessando(false);
    }
  }

  return (
    <PainelShell>
      <div className="space-y-6">
        <Link
          href="/pessoas"
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para lista de pessoas</span>
        </Link>

        {carregando ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Carregando cadastro...
          </div>
        ) : !pessoa ? (
          <div className="bg-red-50 rounded-xl border border-red-200 p-6 text-sm text-red-800">
            {erro ?? 'Pessoa não encontrada.'}
          </div>
        ) : (
          <>
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h1 className="text-xl font-bold text-slate-900">{pessoa.nome}</h1>
                    <BadgeEstado valor={pessoa.situacao_cadastral} />
                  </div>
                  <div className="mt-1 text-sm text-slate-600">
                    CPF Completo (acesso auditado LGPD):{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {formatarCpfCompleto(pessoa.cpf)}
                    </span>
                  </div>
                </div>

                {pessoa.situacao_cadastral === 'pendente' && (
                  <button
                    type="button"
                    disabled={processando}
                    onClick={async () => {
                      setProcessando(true);
                      try {
                        await requisicaoApi(`/v1/pessoas/${id}/confirmar`, {
                          metodo: 'POST',
                          ifMatch: pessoa.versao,
                          body: { documento_tipo: 'rg', versao: pessoa.versao },
                        });
                        await carregar();
                      } catch (err) {
                        setErro(err instanceof Error ? err.message : 'Erro ao confirmar.');
                      } finally {
                        setProcessando(false);
                      }
                    }}
                    className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Confirmar Identidade Presencial
                  </button>
                )}
              </div>

              <div className="grid sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-sm">
                <div>
                  <span className="text-xs text-slate-500 block">Status para Retirada</span>
                  <span
                    className={`font-semibold ${
                      pessoa.pode_retirar ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {pessoa.pode_retirar
                      ? 'Apta para retirar chaves'
                      : `Bloqueada / Pendente (${pessoa.motivo_bloqueio ?? pessoa.situacao_cadastral})`}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Histórico de Atrasos</span>
                  <span className="font-semibold text-slate-900">
                    {pessoa.quantidade_atrasos} ocorrência(s)
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Versão do Registro</span>
                  <span className="font-mono text-slate-700">v{pessoa.versao}</span>
                </div>
              </div>
            </div>

            {erro && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-800">
                {erro}
              </div>
            )}

            {/* Controle de bloqueio manual / desbloqueio manual */}
            {pessoa.situacao_cadastral !== 'desativado' && (
              <form
                onSubmit={alternarBloqueioManual}
                className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 shadow-sm"
              >
                <h2 className="text-base font-semibold text-slate-900">
                  {pessoa.esta_bloqueada
                    ? 'Desbloquear Pessoa Manualmente (RN040)'
                    : 'Aplicar Bloqueio Manual (RN021 — precedência sobre desbloqueio automático)'}
                </h2>
                <div className="flex flex-wrap gap-3">
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={justificativa}
                    onChange={(e) => setJustificativa(e.target.value)}
                    placeholder="Informe a justificativa obrigatória (mín. 5 caracteres)..."
                    className="flex-1 min-w-[260px] rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={processando}
                    className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white ${
                      pessoa.esta_bloqueada
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    {pessoa.esta_bloqueada ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        <span>Desbloquear</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>Bloquear Manualmente</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Historico recente de emprestimos */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Operações Recentes desta Pessoa
                </h2>
              </div>
              {pessoa.emprestimos_recentes.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">
                  Nenhuma operação registrada para esta pessoa.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-6 py-3 text-left font-medium">Operação</th>
                        <th className="px-6 py-3 text-left font-medium">Situação</th>
                        <th className="px-6 py-3 text-left font-medium">Solicitado em</th>
                        <th className="px-6 py-3 text-right font-medium">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {pessoa.emprestimos_recentes.map((e) => (
                        <tr key={e.id}>
                          <td className="px-6 py-3 font-mono text-xs">#{e.id.slice(0, 8)}</td>
                          <td className="px-6 py-3">
                            <BadgeEstado valor={e.situacao} />
                          </td>
                          <td className="px-6 py-3 text-xs text-slate-600">
                            {formatarDataHora(e.solicitado_em)}
                          </td>
                          <td className="px-6 py-3 text-right">
                            <Link
                              href={`/emprestimos/${e.id}`}
                              className="text-xs font-semibold text-blue-600 hover:underline"
                            >
                              Ver operação
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </PainelShell>
  );
}
