'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, AlertTriangle } from 'lucide-react';
import { PainelShell } from '@/components/PainelShell';
import { BadgeEstado, rotuloTipoItem } from '@/components/BadgesEstado';
import { formatarDataHora, requisicaoApi } from '@/lib/cliente-api';

interface DetalheEmprestimo {
  id: string;
  situacao: string;
  solicitado_em: string;
  retirado_em: string | null;
  atraso_marcado_em: string | null;
  prazo_regularizacao_em: string | null;
  devolvido_em: string | null;
  pessoa: {
    id: string;
    nome: string;
    cpf_mascarado: string;
    esta_bloqueada: boolean;
    motivo_bloqueio: string | null;
    quantidade_atrasos: number;
  } | null;
  emprestimo_itens: Array<{
    id: string;
    situacao: string;
    versao: number;
    devolvido_em: string | null;
    regularizado_em: string | null;
    item: {
      id: string;
      nome: string;
      tipo: string;
      identificador: string;
      ambiente: string | null;
      situacao: string;
    } | null;
    ocorrencia:
      | {
          id: string;
          status: string;
          prazo_regularizacao_em: string;
          tipo_regularizacao: string | null;
          justificativa_regularizacao: string | null;
          observacao: string | null;
          versao: number;
        }
      | Array<{
          id: string;
          status: string;
          prazo_regularizacao_em: string;
          tipo_regularizacao: string | null;
          justificativa_regularizacao: string | null;
          observacao: string | null;
          versao: number;
        }>
      | null;
  }>;
}

export default function DetalheEmprestimoPage() {
  const params = useParams<{ id: string }>();
  const id = String(params?.id ?? '');

  const [dados, setDados] = useState<DetalheEmprestimo | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [avisoSucesso, setAvisoSucesso] = useState<string | null>(null);

  const [itemRegularizando, setItemRegularizando] = useState<{
    eiId: string;
    versaoOc: number;
  } | null>(null);
  const [tipoReg, setTipoReg] = useState<'devolvido' | 'explicacao_aceita' | 'ressarcido'>(
    'devolvido'
  );
  const [justificativaReg, setJustificativaReg] = useState('');
  const [explicacaoPessoa, setExplicacaoPessoa] = useState('');

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const resp = await requisicaoApi<DetalheEmprestimo>(`/v1/emprestimos/${id}`);
      setDados(resp);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao carregar operação.');
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) carregar();
  }, [id, carregar]);

  async function executarTransicao(fn: () => Promise<void>, msgSucesso: string) {
    setProcessando(true);
    setErro(null);
    setAvisoSucesso(null);
    try {
      await fn();
      setAvisoSucesso(msgSucesso);
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao executar ação.');
    } finally {
      setProcessando(false);
    }
  }

  async function devolverItens(itensParaDevolver: Array<{ id: string; versao: number }>) {
    await executarTransicao(async () => {
      const resp = await requisicaoApi<{
        operacao_encerrada?: boolean;
        pessoa_desbloqueada_automaticamente?: boolean;
      }>(`/v1/emprestimos/${id}/devolver`, {
        metodo: 'POST',
        body: {
          itens: itensParaDevolver.map((i) => ({
            emprestimo_item_id: i.id,
            versao: i.versao,
          })),
        },
      });
      if (resp.pessoa_desbloqueada_automaticamente) {
        setAvisoSucesso(
          'Devolução concluída! Empréstimo encerrado e pessoa desbloqueada automaticamente (RN039).'
        );
      }
    }, 'Devolução registrada com sucesso!');
  }

  async function marcarItemFaltando(eiId: string, versao: number) {
    await executarTransicao(async () => {
      await requisicaoApi(`/v1/emprestimos/${id}/itens/${eiId}/marcar-faltando`, {
        metodo: 'POST',
        ifMatch: versao,
        body: {
          observacao: 'Item não apresentado na devolução presencial no balcão',
          versao,
        },
      });
    }, 'Ocorrência de item faltando aberta com prazo de 24h corridas.');
  }

  async function submeterRegularizacao(e: React.FormEvent) {
    e.preventDefault();
    if (!itemRegularizando) return;
    await executarTransicao(async () => {
      await requisicaoApi(
        `/v1/emprestimos/${id}/itens/${itemRegularizando.eiId}/regularizar`,
        {
          metodo: 'POST',
          ifMatch: itemRegularizando.versaoOc,
          body: {
            tipo: tipoReg,
            justificativa: justificativaReg,
            explicacao_pessoa: tipoReg === 'explicacao_aceita' ? explicacaoPessoa : null,
            versao: itemRegularizando.versaoOc,
          },
        }
      );
      setItemRegularizando(null);
      setJustificativaReg('');
      setExplicacaoPessoa('');
    }, 'Ocorrência regularizada com sucesso!');
  }

  const itensRetirados = (dados?.emprestimo_itens ?? []).filter(
    (ei) => ei.situacao === 'retirado'
  );

  return (
    <PainelShell>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/emprestimos"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar para operações</span>
          </Link>
        </div>

        {carregando ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Carregando detalhes da operação...
          </div>
        ) : !dados ? (
          <div className="bg-red-50 rounded-xl border border-red-200 p-6 text-sm text-red-800">
            {erro ?? 'Operação não encontrada.'}
          </div>
        ) : (
          <>
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h1 className="text-xl font-bold text-slate-900">
                      Operação #{dados.id.slice(0, 8)}
                    </h1>
                    <BadgeEstado valor={dados.situacao} />
                  </div>
                  <p className="text-sm text-slate-600 mt-1">
                    Responsável:{' '}
                    <Link
                      href={`/pessoas/${dados.pessoa?.id}`}
                      className="font-semibold text-blue-600 hover:underline"
                    >
                      {dados.pessoa?.nome}
                    </Link>{' '}
                    ({dados.pessoa?.cpf_mascarado})
                    {dados.pessoa?.esta_bloqueada && (
                      <span className="ml-2 inline-flex items-center rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                        Bloqueada ({dados.pessoa.motivo_bloqueio})
                      </span>
                    )}
                  </p>
                </div>

                {/* Botoes de transicao da operacao principal */}
                <div className="flex flex-wrap gap-2">
                  {dados.situacao === 'aguardando_confirmacao' && (
                    <>
                      <button
                        type="button"
                        disabled={processando}
                        onClick={() =>
                          executarTransicao(
                            () =>
                              requisicaoApi(`/v1/emprestimos/${id}/confirmar`, {
                                metodo: 'POST',
                                body: {},
                              }),
                            'Retirada confirmada! Itens marcados como emprestados.'
                          )
                        }
                        className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Confirmar Retirada Presencial
                      </button>
                      <button
                        type="button"
                        disabled={processando}
                        onClick={() =>
                          executarTransicao(
                            () =>
                              requisicaoApi(`/v1/emprestimos/${id}/cancelar`, {
                                metodo: 'POST',
                                body: { justificativa: 'Cancelado pela recepção no balcão' },
                              }),
                            'Solicitação cancelada e reserva liberada imediatamente.'
                          )
                        }
                        className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancelar Reserva
                      </button>
                    </>
                  )}

                  {dados.situacao === 'ativo' && itensRetirados.length > 0 && (
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() =>
                        executarTransicao(
                          () =>
                            requisicaoApi(`/v1/emprestimos/${id}/marcar-atraso`, {
                              metodo: 'POST',
                              body: {},
                            }),
                          'Atraso registrado! Pessoa bloqueada automaticamente até regularização.'
                        )
                      }
                      className="rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Marcar Atraso
                    </button>
                  )}

                  {['ativo', 'atraso_marcado'].includes(dados.situacao) &&
                    itensRetirados.length > 0 && (
                      <button
                        type="button"
                        disabled={processando}
                        onClick={() =>
                          devolverItens(
                            itensRetirados.map((i) => ({ id: i.id, versao: i.versao }))
                          )
                        }
                        className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        Devolver Todos os Itens Retirados ({itensRetirados.length})
                      </button>
                    )}
                </div>
              </div>

              <div className="grid sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
                <div>
                  <span className="text-slate-400 block">Solicitado em</span>
                  <span className="font-medium text-slate-800">
                    {formatarDataHora(dados.solicitado_em)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Retirado em</span>
                  <span className="font-medium text-slate-800">
                    {formatarDataHora(dados.retirado_em)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Atraso marcado em</span>
                  <span className="font-medium text-slate-800">
                    {formatarDataHora(dados.atraso_marcado_em)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Encerrado em</span>
                  <span className="font-medium text-slate-800">
                    {formatarDataHora(dados.devolvido_em)}
                  </span>
                </div>
              </div>
            </div>

            {erro && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-4 flex items-center gap-2 text-sm text-red-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{erro}</span>
              </div>
            )}

            {avisoSucesso && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-2 text-sm text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{avisoSucesso}</span>
              </div>
            )}

            {/* Modal inline de regularizacao de item faltando */}
            {itemRegularizando && (
              <form
                onSubmit={submeterRegularizacao}
                className="bg-white rounded-xl border border-orange-300 p-6 space-y-4 shadow-sm"
              >
                <h2 className="text-base font-semibold text-slate-900">
                  Regularizar Ocorrência de Item Faltando (PEND003 / PEND004)
                </h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Tipo de Regularização
                    </label>
                    <select
                      value={tipoReg}
                      onChange={(e) =>
                        setTipoReg(
                          e.target.value as 'devolvido' | 'explicacao_aceita' | 'ressarcido'
                        )
                      }
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="devolvido">
                        Item devolvido fisicamente (volta para Disponível)
                      </option>
                      <option value="explicacao_aceita">
                        Explicação aceita (move item para Perdido)
                      </option>
                      <option value="ressarcido">
                        Item ressarcido (move item para Perdido)
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Justificativa da Recepção / Administração
                    </label>
                    <input
                      type="text"
                      required
                      minLength={5}
                      value={justificativaReg}
                      onChange={(e) => setJustificativaReg(e.target.value)}
                      placeholder="Ex.: Item entregue na recepção na manhã seguinte"
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {tipoReg === 'explicacao_aceita' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Explicação apresentada pela pessoa (Obrigatória)
                    </label>
                    <textarea
                      required
                      minLength={5}
                      rows={2}
                      value={explicacaoPessoa}
                      onChange={(e) => setExplicacaoPessoa(e.target.value)}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setItemRegularizando(null)}
                    className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={processando}
                    className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Confirmar Regularização
                  </button>
                </div>
              </form>
            )}

            {/* Tabela individual de itens */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Itens da Operação (Controle Individual — RN034)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-6 py-3 text-left font-medium">Objeto</th>
                      <th className="px-6 py-3 text-left font-medium">Tipo</th>
                      <th className="px-6 py-3 text-left font-medium">Situação na Operação</th>
                      <th className="px-6 py-3 text-left font-medium">Ocorrência</th>
                      <th className="px-6 py-3 text-right font-medium">Ações por Item</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(dados.emprestimo_itens ?? []).map((ei) => {
                      const oc = Array.isArray(ei.ocorrencia)
                        ? ei.ocorrencia[0]
                        : ei.ocorrencia;
                      return (
                        <tr key={ei.id}>
                          <td className="px-6 py-3.5">
                            <div className="font-medium text-slate-900">{ei.item?.nome}</div>
                            <div className="text-xs font-mono text-slate-500">
                              {ei.item?.identificador}{' '}
                              {ei.item?.ambiente ? `• ${ei.item.ambiente}` : ''}
                            </div>
                          </td>
                          <td className="px-6 py-3.5 text-xs text-slate-600">
                            {rotuloTipoItem(ei.item?.tipo ?? '')}
                          </td>
                          <td className="px-6 py-3.5">
                            <BadgeEstado valor={ei.situacao} />
                          </td>
                          <td className="px-6 py-3.5 text-xs text-slate-600">
                            {oc ? (
                              <div className="space-y-1">
                                <BadgeEstado valor={oc.status} />
                                <div>Prazo: {formatarDataHora(oc.prazo_regularizacao_em)}</div>
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-6 py-3.5 text-right space-x-2 whitespace-nowrap">
                            {ei.situacao === 'retirado' && (
                              <>
                                <button
                                  type="button"
                                  disabled={processando}
                                  onClick={() =>
                                    devolverItens([{ id: ei.id, versao: ei.versao }])
                                  }
                                  className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                                >
                                  Devolver Item
                                </button>
                                <button
                                  type="button"
                                  disabled={processando}
                                  onClick={() => marcarItemFaltando(ei.id, ei.versao)}
                                  className="rounded-md border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800 hover:bg-orange-100"
                                >
                                  Marcar Faltando
                                </button>
                              </>
                            )}
                            {ei.situacao === 'faltando' && oc && (
                              <button
                                type="button"
                                onClick={() =>
                                  setItemRegularizando({ eiId: ei.id, versaoOc: oc.versao })
                                }
                                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Regularizar Ocorrência
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </PainelShell>
  );
}
