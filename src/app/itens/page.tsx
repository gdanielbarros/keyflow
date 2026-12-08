'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { PainelShell } from '@/components/PainelShell';
import { BadgeEstado, rotuloTipoItem } from '@/components/BadgesEstado';
import { requisicaoApi } from '@/lib/cliente-api';

interface ItemLinha {
  id: string;
  nome: string;
  tipo: string;
  identificador: string;
  ambiente: string | null;
  descricao: string | null;
  situacao: string;
  versao: number;
}

export default function ItensPage() {
  const [lista, setLista] = useState<ItemLinha[]>([]);
  const [filtroTipo, setFiltroTipo] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [abrirNovo, setAbrirNovo] = useState(false);
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<'chave' | 'cabo_hdmi' | 'controle_tv' | 'outro'>('chave');
  const [identificador, setIdentificador] = useState('');
  const [ambiente, setAmbiente] = useState('');
  const [descricao, setDescricao] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const qs = filtroTipo
        ? `?per_page=100&filter[tipo]=${encodeURIComponent(filtroTipo)}`
        : '?per_page=100';
      const resp = await requisicaoApi<{ data: ItemLinha[] }>(`/v1/itens${qs}`);
      setLista(resp.data ?? []);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao listar inventário.');
    } finally {
      setCarregando(false);
    }
  }, [filtroTipo]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function cadastrarItem(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      await requisicaoApi('/v1/itens', {
        metodo: 'POST',
        body: { nome, tipo, identificador, ambiente, descricao },
      });
      setAbrirNovo(false);
      setNome('');
      setIdentificador('');
      setAmbiente('');
      setDescricao('');
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Falha ao cadastrar item.');
    } finally {
      setSalvando(false);
    }
  }

  async function alterarEstado(item: ItemLinha, acao: 'manutencao' | 'reativar') {
    setErro(null);
    try {
      await requisicaoApi(`/v1/itens/${item.id}/${acao}`, {
        metodo: 'POST',
        ifMatch: item.versao,
        body: { motivo: 'Manutenção operacional', versao: item.versao },
      });
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Operação não permitida para o seu perfil ou estado do item.');
    }
  }

  return (
    <PainelShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Inventário de Chaves e Periféricos
            </h1>
            <p className="text-sm text-slate-600">
              Cada item possui identificador único por instituição (RN026). Chaves exigem ambiente
              vinculado.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAbrirNovo((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Item (Admin)</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { v: '', l: 'Todos' },
            { v: 'chave', l: 'Chaves' },
            { v: 'cabo_hdmi', l: 'Cabos HDMI' },
            { v: 'controle_tv', l: 'Controles' },
            { v: 'outro', l: 'Outros' },
          ].map((t) => (
            <button
              key={t.v}
              type="button"
              onClick={() => setFiltroTipo(t.v)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium border ${
                filtroTipo === t.v
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>

        {erro && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-800">
            {erro}
          </div>
        )}

        {abrirNovo && (
          <form
            onSubmit={cadastrarItem}
            className="bg-white rounded-xl border border-blue-200 p-6 space-y-4 shadow-sm"
          >
            <h2 className="text-base font-semibold text-slate-900">Cadastrar Novo Item</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Tipo</label>
                <select
                  value={tipo}
                  onChange={(e) =>
                    setTipo(
                      e.target.value as 'chave' | 'cabo_hdmi' | 'controle_tv' | 'outro'
                    )
                  }
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="chave">Chave de Laboratório</option>
                  <option value="cabo_hdmi">Cabo HDMI</option>
                  <option value="controle_tv">Controle TV / Projetor</option>
                  <option value="outro">Outro Periférico</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Nome</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Chave Lab Física 01"
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Identificador (Etiqueta)
                </label>
                <input
                  type="text"
                  required
                  value={identificador}
                  onChange={(e) => setIdentificador(e.target.value)}
                  placeholder="Ex.: CH-LAB-FIS-01"
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Ambiente {tipo === 'chave' ? '(Obrigatório)' : '(Opcional)'}
                </label>
                <input
                  type="text"
                  required={tipo === 'chave'}
                  value={ambiente}
                  onChange={(e) => setAmbiente(e.target.value)}
                  placeholder="Ex.: Bloco B - Sala 12"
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
                {salvando ? 'Salvando...' : 'Cadastrar Item'}
              </button>
            </div>
          </form>
        )}

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          {carregando ? (
            <div className="p-8 text-center text-sm text-slate-500">Carregando itens...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-6 py-3 text-left font-medium">Item</th>
                    <th className="px-6 py-3 text-left font-medium">Identificador</th>
                    <th className="px-6 py-3 text-left font-medium">Tipo / Ambiente</th>
                    <th className="px-6 py-3 text-left font-medium">Situação</th>
                    <th className="px-6 py-3 text-right font-medium">Manutenção</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {lista.map((it) => (
                    <tr key={it.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <div className="font-medium text-slate-900">{it.nome}</div>
                        {it.descricao && (
                          <div className="text-xs text-slate-500">{it.descricao}</div>
                        )}
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-700">
                        {it.identificador}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-600">
                        {rotuloTipoItem(it.tipo)} {it.ambiente ? `• ${it.ambiente}` : ''}
                      </td>
                      <td className="px-6 py-3.5">
                        <BadgeEstado valor={it.situacao} />
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        {it.situacao === 'disponivel' && (
                          <button
                            type="button"
                            onClick={() => alterarEstado(it, 'manutencao')}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Enviar p/ Manutenção
                          </button>
                        )}
                        {it.situacao === 'manutencao' && (
                          <button
                            type="button"
                            onClick={() => alterarEstado(it, 'reativar')}
                            className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Reativar Item
                          </button>
                        )}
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
