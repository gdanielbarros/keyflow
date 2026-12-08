'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { PainelShell } from '@/components/PainelShell';
import { BadgeEstado } from '@/components/BadgesEstado';
import { requisicaoApi } from '@/lib/cliente-api';

interface PessoaLinha {
  id: string;
  nome: string;
  cpf_mascarado: string;
  situacao_cadastral: string;
  quantidade_atrasos: number;
  esta_bloqueada: boolean;
  motivo_bloqueio: string | null;
  versao: number;
}

export default function PessoasPage() {
  const [lista, setLista] = useState<PessoaLinha[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [cpfBusca, setCpfBusca] = useState('');
  const [abrirNovo, setAbrirNovo] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novoCpf, setNovoCpf] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const resp = await requisicaoApi<{ data: PessoaLinha[] }>('/v1/pessoas?per_page=50');
      setLista(resp.data ?? []);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao listar pessoas.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function buscarPorCpfSegura(e: React.FormEvent) {
    e.preventDefault();
    if (!cpfBusca.trim()) {
      carregar();
      return;
    }
    setCarregando(true);
    setErro(null);
    try {
      const encontrada = await requisicaoApi<PessoaLinha>('/v1/pessoas/buscar', {
        metodo: 'POST',
        body: { cpf: cpfBusca },
      });
      setLista([encontrada]);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Pessoa não localizada.');
    } finally {
      setCarregando(false);
    }
  }

  async function cadastrarPessoa(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      await requisicaoApi('/v1/pessoas', {
        metodo: 'POST',
        body: { nome: novoNome, cpf: novoCpf },
      });
      setAbrirNovo(false);
      setNovoNome('');
      setNovoCpf('');
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao cadastrar pessoa.');
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarPresencial(p: PessoaLinha) {
    setErro(null);
    try {
      await requisicaoApi(`/v1/pessoas/${p.id}/confirmar`, {
        metodo: 'POST',
        ifMatch: p.versao,
        body: { documento_tipo: 'rg', versao: p.versao },
      });
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao confirmar cadastro.');
    }
  }

  return (
    <PainelShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Pessoas Autorizadas
            </h1>
            <p className="text-sm text-slate-600">
              CPF mascarado em listagens conforme LGPD (RN076). Acesse o detalhe para consulta
              auditada.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAbrirNovo((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            <span>Cadastrar Pessoa</span>
          </button>
        </div>

        {/* Busca segura por CPF via POST body (sem query string - Doc 04 §2.7) */}
        <form onSubmit={buscarPorCpfSegura} className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={cpfBusca}
              onChange={(e) => setCpfBusca(e.target.value)}
              placeholder="Busca segura por CPF (POST /v1/pessoas/buscar)..."
              className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Buscar CPF
          </button>
          {cpfBusca && (
            <button
              type="button"
              onClick={() => {
                setCpfBusca('');
                carregar();
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              Limpar
            </button>
          )}
        </form>

        {erro && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-800">
            {erro}
          </div>
        )}

        {abrirNovo && (
          <form
            onSubmit={cadastrarPessoa}
            className="bg-white rounded-xl border border-blue-200 p-6 space-y-4 shadow-sm"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Novo Cadastro Presencial (Ativação Imediata)
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Nome completo</label>
                <input
                  type="text"
                  required
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">CPF válido</label>
                <input
                  type="text"
                  required
                  value={novoCpf}
                  onChange={(e) => setNovoCpf(e.target.value)}
                  placeholder="000.000.000-00"
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAbrirNovo(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {salvando ? 'Salvando...' : 'Salvar Cadastro'}
              </button>
            </div>
          </form>
        )}

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          {carregando ? (
            <div className="p-8 text-center text-sm text-slate-500">Carregando pessoas...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-6 py-3 text-left font-medium">Nome</th>
                    <th className="px-6 py-3 text-left font-medium">CPF (Mascarado LGPD)</th>
                    <th className="px-6 py-3 text-left font-medium">Situação Cadastral</th>
                    <th className="px-6 py-3 text-left font-medium">Bloqueio / Atrasos</th>
                    <th className="px-6 py-3 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {lista.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-medium text-slate-900">{p.nome}</td>
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-600">
                        {p.cpf_mascarado}
                      </td>
                      <td className="px-6 py-3.5">
                        <BadgeEstado valor={p.situacao_cadastral} />
                      </td>
                      <td className="px-6 py-3.5 text-xs">
                        {p.esta_bloqueada ? (
                          <span className="inline-flex items-center rounded bg-red-100 px-2 py-0.5 font-medium text-red-800">
                            Bloqueada ({p.motivo_bloqueio})
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-medium">Liberada</span>
                        )}
                        <span className="ml-2 text-slate-500">
                          • {p.quantidade_atrasos} atraso(s)
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right space-x-2 whitespace-nowrap">
                        {p.situacao_cadastral === 'pendente' && (
                          <button
                            type="button"
                            onClick={() => confirmarPresencial(p)}
                            className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Confirmar Presencialmente
                          </button>
                        )}
                        <Link
                          href={`/pessoas/${p.id}`}
                          className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Detalhe (CPF)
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
