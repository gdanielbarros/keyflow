'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, RefreshCw } from 'lucide-react';
import { PainelShell } from '@/components/PainelShell';
import { BadgeEstado } from '@/components/BadgesEstado';
import { formatarDataHora, requisicaoApi } from '@/lib/cliente-api';

interface ItemInventario {
  id: string;
  nome: string;
  tipo: string;
  identificador: string;
  ambiente: string | null;
  situacao: string;
}

interface EmprestimoLinha {
  id: string;
  situacao: string;
  solicitado_em: string;
  retirado_em: string | null;
  devolvido_em: string | null;
  pessoa: { id: string; nome: string; cpf_mascarado: string } | null;
  emprestimo_itens: Array<{
    id: string;
    situacao: string;
    item: { nome: string; identificador: string; tipo: string } | null;
  }>;
}

const FILTROS = [
  { valor: '', label: 'Todas' },
  { valor: 'aguardando_confirmacao', label: 'Aguardando confirmação' },
  { valor: 'ativo', label: 'Ativos' },
  { valor: 'atraso_marcado', label: 'Com atraso' },
  { valor: 'devolvido', label: 'Devolvidos' },
  { valor: 'cancelado', label: 'Cancelados' },
];

export default function EmprestimosPage() {
  const [filtroSituacao, setFiltroSituacao] = useState('');
  const [lista, setLista] = useState<EmprestimoLinha[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [abrirModalNovo, setAbrirModalNovo] = useState(false);
  const [itensDisp, setItensDisp] = useState<ItemInventario[]>([]);
  const [cpfSolicitante, setCpfSolicitante] = useState('');
  const [chaveId, setChaveId] = useState('');
  const [perifIds, setPerifIds] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const qs = filtroSituacao
        ? `?per_page=50&filter[situacao]=${encodeURIComponent(filtroSituacao)}`
        : '?per_page=50';
      const resp = await requisicaoApi<{ data: EmprestimoLinha[] }>(`/v1/emprestimos${qs}`);
      setLista(resp.data ?? []);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao listar operações.');
    } finally {
      setCarregando(false);
    }
  }, [filtroSituacao]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function iniciarNovaRetiradaBalcao() {
    setAbrirModalNovo(true);
    setErro(null);
    try {
      const resp = await requisicaoApi<{ data: ItemInventario[] }>(
        '/v1/itens?per_page=100&filter[situacao]=disponivel'
      );
      setItensDisp(resp.data ?? []);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao carregar itens disponíveis.');
    }
  }

  async function criarOperacaoBalcao(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      const itens = [chaveId, ...perifIds].filter(Boolean).map((item_id) => ({ item_id }));
      await requisicaoApi('/v1/emprestimos', {
        metodo: 'POST',
        body: { pessoa_cpf: cpfSolicitante, itens },
      });
      setAbrirModalNovo(false);
      setCpfSolicitante('');
      setChaveId('');
      setPerifIds([]);
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao registrar solicitação.');
    } finally {
      setSalvando(false);
    }
  }

  const chavesDisp = itensDisp.filter((i) => i.tipo === 'chave');
  const perifsDisp = itensDisp.filter((i) => i.tipo !== 'chave');

  return (
    <PainelShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Operações de Retirada e Devolução
            </h1>
            <p className="text-sm text-slate-600">
              Controle completo do ciclo de vida das chaves e periféricos por operação.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={carregar}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={iniciarNovaRetiradaBalcao}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              <span>Nova Solicitação no Balcão</span>
            </button>
          </div>
        </div>

        {/* Abas de filtro */}
        <div className="flex flex-wrap gap-1.5">
          {FILTROS.map((f) => (
            <button
              key={f.valor}
              type="button"
              onClick={() => setFiltroSituacao(f.valor)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium border transition-colors ${
                filtroSituacao === f.valor
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {erro && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-800">
            {erro}
          </div>
        )}

        {abrirModalNovo && (
          <form
            onSubmit={criarOperacaoBalcao}
            className="bg-white rounded-xl border border-blue-200 p-6 space-y-4 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Registrar Solicitação Assistida no Balcão
              </h2>
              <button
                type="button"
                onClick={() => setAbrirModalNovo(false)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Fechar
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  CPF da pessoa ativa (ex: 52998224725)
                </label>
                <input
                  type="text"
                  required
                  value={cpfSolicitante}
                  onChange={(e) => setCpfSolicitante(e.target.value)}
                  placeholder="Somente números ou formatado"
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Chave de Laboratório (Exatamente 1 — RN030)
                </label>
                <select
                  required
                  value={chaveId}
                  onChange={(e) => setChaveId(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">Selecione uma chave disponível...</option>
                  {chavesDisp.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome} ({c.identificador})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {perifsDisp.length > 0 && (
              <div>
                <div className="text-xs font-medium text-slate-700 mb-2">
                  Periféricos adicionais (opcional)
                </div>
                <div className="flex flex-wrap gap-2">
                  {perifsDisp.map((p) => {
                    const checked = perifIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs cursor-pointer ${
                          checked ? 'border-blue-600 bg-blue-50' : 'border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setPerifIds((prev) =>
                              prev.includes(p.id)
                                ? prev.filter((x) => x !== p.id)
                                : [...prev, p.id]
                            )
                          }
                        />
                        <span>
                          {p.nome} ({p.identificador})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAbrirModalNovo(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {salvando ? 'Registrando...' : 'Criar Operação'}
              </button>
            </div>
          </form>
        )}

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          {carregando ? (
            <div className="p-8 text-center text-sm text-slate-500">Carregando...</div>
          ) : lista.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhuma operação encontrada para este filtro.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-6 py-3 text-left font-medium">Pessoa</th>
                    <th className="px-6 py-3 text-left font-medium">Itens</th>
                    <th className="px-6 py-3 text-left font-medium">Situação</th>
                    <th className="px-6 py-3 text-left font-medium">Solicitado / Retirado</th>
                    <th className="px-6 py-3 text-right font-medium">Detalhe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {lista.map((emp) => (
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
                              className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                            >
                              <span>{ei.item?.nome}</span>
                              <span className="text-[11px] text-slate-500">
                                [{ei.situacao}]
                              </span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        <BadgeEstado valor={emp.situacao} />
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-600">
                        <div>Sol.: {formatarDataHora(emp.solicitado_em)}</div>
                        {emp.retirado_em && (
                          <div>Ret.: {formatarDataHora(emp.retirado_em)}</div>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <Link
                          href={`/emprestimos/${emp.id}`}
                          className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Abrir Operação
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PainelShell>
  );
}
