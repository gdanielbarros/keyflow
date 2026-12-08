'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, Clock, KeyRound, Monitor, ShieldAlert } from 'lucide-react';
import { formatarDataHora, requisicaoApi } from '@/lib/cliente-api';
import { rotuloTipoItem } from '@/components/BadgesEstado';

interface ItemPublico {
  id: string;
  nome: string;
  tipo: 'chave' | 'cabo_hdmi' | 'controle_tv' | 'outro';
  identificador: string;
  ambiente: string | null;
  descricao: string | null;
}

interface CatalogoPublico {
  instituicao: {
    id: string;
    nome: string;
    slug: string;
    timezone: string;
    acesso_operacional: boolean;
  };
  itens_disponiveis: ItemPublico[];
}

interface PessoaIdentificada {
  id: string;
  cpf_mascarado: string;
  nome_exibicao: string;
  situacao_cadastral: string;
  pode_retirar: boolean;
  mensagem: string;
}

interface ComprovanteReserva {
  id: string;
  situacao: string;
  solicitado_em: string;
  expira_em: string;
  itens: Array<{ id: string; nome: string; identificador: string; tipo: string }>;
  pessoa: { nome: string; cpf_mascarado: string };
}

export default function AutoatendimentoRetiradaPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug ?? 'upe-caruaru');

  const [catalogo, setCatalogo] = useState<CatalogoPublico | null>(null);
  const [carregandoCatalogo, setCarregandoCatalogo] = useState(true);
  const [erroCatalogo, setErroCatalogo] = useState<string | null>(null);

  const [cpf, setCpf] = useState('');
  const [primeiroCadastro, setPrimeiroCadastro] = useState(false);
  const [nomeNovo, setNomeNovo] = useState('');
  const [termoAceito, setTermoAceito] = useState(false);

  const [pessoa, setPessoa] = useState<PessoaIdentificada | null>(null);
  const [chaveSelecionada, setChaveSelecionada] = useState<string>('');
  const [perifericosSelecionados, setPerifericosSelecionados] = useState<string[]>([]);
  const [comprovante, setComprovante] = useState<ComprovanteReserva | null>(null);

  const [processando, setProcessando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  const carregarCatalogo = useCallback(async () => {
    setCarregandoCatalogo(true);
    setErroCatalogo(null);
    try {
      const dados = await requisicaoApi<CatalogoPublico>(`/v1/publico/${slug}/catalogo`);
      setCatalogo(dados);
    } catch (err) {
      setErroCatalogo(err instanceof Error ? err.message : 'Instituição não encontrada.');
    } finally {
      setCarregandoCatalogo(false);
    }
  }, [slug]);

  useEffect(() => {
    carregarCatalogo();
  }, [carregarCatalogo]);

  async function identificarPessoa(e: React.FormEvent) {
    e.preventDefault();
    setErroAcao(null);
    setProcessando(true);
    try {
      const resp = await requisicaoApi<PessoaIdentificada>('/v1/pessoas', {
        metodo: 'POST',
        slugPublico: slug,
        body: {
          cpf,
          ...(primeiroCadastro
            ? { nome: nomeNovo, termo_aceito: termoAceito, termo_versao: '1.0' }
            : {}),
        },
      });
      setPessoa(resp);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao consultar CPF.';
      if (msg.toLowerCase().includes('primeiro cadastro')) {
        setPrimeiroCadastro(true);
      }
      setErroAcao(msg);
    } finally {
      setProcessando(false);
    }
  }

  function alternarPeriferico(id: string) {
    setPerifericosSelecionados((atual) =>
      atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]
    );
  }

  async function enviarSolicitacaoRetirada(e: React.FormEvent) {
    e.preventDefault();
    if (!chaveSelecionada) {
      setErroAcao('Selecione exatamente 1 chave de laboratório.');
      return;
    }
    setErroAcao(null);
    setProcessando(true);
    try {
      const itens = [chaveSelecionada, ...perifericosSelecionados].map((item_id) => ({
        item_id,
      }));
      const resp = await requisicaoApi<ComprovanteReserva>('/v1/emprestimos', {
        metodo: 'POST',
        slugPublico: slug,
        body: {
          pessoa_cpf: cpf,
          itens,
        },
      });
      setComprovante(resp);
      await carregarCatalogo();
    } catch (err) {
      setErroAcao(err instanceof Error ? err.message : 'Erro ao solicitar retirada.');
    } finally {
      setProcessando(false);
    }
  }

  function novaSolicitacao() {
    setCpf('');
    setPrimeiroCadastro(false);
    setNomeNovo('');
    setTermoAceito(false);
    setPessoa(null);
    setChaveSelecionada('');
    setPerifericosSelecionados([]);
    setComprovante(null);
    setErroAcao(null);
    carregarCatalogo();
  }

  const chaves = (catalogo?.itens_disponiveis ?? []).filter((i) => i.tipo === 'chave');
  const perifericos = (catalogo?.itens_disponiveis ?? []).filter((i) => i.tipo !== 'chave');

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/logo-keyflow.jpg"
              alt="Logo KeyFlow"
              className="h-10 w-10 rounded-lg object-cover bg-white"
            />
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider">
                Autoatendimento de Chaves e Periféricos
              </div>
              <h1 className="text-lg font-semibold">
                {catalogo?.instituicao.nome ?? slug}
              </h1>
            </div>
          </div>
          <Link
            href="/login"
            className="text-xs font-medium text-slate-300 hover:text-white border border-slate-700 rounded-md px-3 py-1.5"
          >
            Área da Recepção
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {carregandoCatalogo ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
            Carregando disponibilidade de chaves da instituição...
          </div>
        ) : erroCatalogo ? (
          <div className="bg-red-50 rounded-xl border border-red-200 p-6 text-sm text-red-800">
            {erroCatalogo}
          </div>
        ) : comprovante ? (
          <div className="bg-white rounded-xl border border-emerald-200 p-6 sm:p-8 space-y-5 shadow-sm">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-7 w-7 text-emerald-600 shrink-0" />
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Solicitação enviada para a recepção!
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Dirija-se ao balcão para retirar os itens reservados. A reserva expira em 30
                  minutos caso não seja confirmada presencialmente.
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 grid sm:grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-xs text-slate-500 block">Solicitante</span>
                <span className="font-semibold text-slate-900">
                  {comprovante.pessoa.nome} ({comprovante.pessoa.cpf_mascarado})
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Reserva válida até</span>
                <span className="font-semibold text-amber-700 inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatarDataHora(comprovante.expira_em)}
                </span>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Itens reservados ({comprovante.itens.length})
              </div>
              <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {comprovante.itens.map((item) => (
                  <li key={item.id} className="px-4 py-2.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-900">{item.nome}</span>
                    <span className="text-xs font-mono text-slate-500">{item.identificador}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={novaSolicitacao}
              className="rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Realizar nova solicitação
            </button>
          </div>
        ) : (
          <>
            {/* Etapa 1: Identificacao por CPF */}
            <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  1. Identificação por CPF
                </h2>
                <button
                  type="button"
                  onClick={() => setCpf('52998224725')}
                  className="text-xs text-blue-600 hover:underline"
                >
                  Preencher CPF Demo Ativo (Lucas)
                </button>
              </div>

              <form onSubmit={identificarPessoa} className="space-y-4">
                <div className="grid sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-8">
                    <label htmlFor="cpf" className="block text-xs font-medium text-slate-700">
                      CPF (somente números ou formatado)
                    </label>
                    <input
                      id="cpf"
                      type="text"
                      required
                      placeholder="000.000.000-00"
                      value={cpf}
                      onChange={(e) => {
                        setCpf(e.target.value);
                        setPessoa(null);
                      }}
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                  <div className="sm:col-span-4 flex items-end">
                    <button
                      type="submit"
                      disabled={processando}
                      className="w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      {processando
                        ? 'Verificando...'
                        : primeiroCadastro
                        ? 'Concluir Cadastro'
                        : 'Continuar'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="chkPrimeiro"
                    type="checkbox"
                    checked={primeiroCadastro}
                    onChange={(e) => setPrimeiroCadastro(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <label htmlFor="chkPrimeiro" className="text-xs text-slate-600">
                    É meu primeiro acesso nesta instituição (realizar auto-cadastro)
                  </label>
                </div>

                {primeiroCadastro && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-3">
                    <div>
                      <label htmlFor="nomeNovo" className="block text-xs font-medium text-slate-700">
                        Nome completo
                      </label>
                      <input
                        id="nomeNovo"
                        type="text"
                        required
                        value={nomeNovo}
                        onChange={(e) => setNomeNovo(e.target.value)}
                        placeholder="Digite seu nome completo conforme documento oficial"
                        className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex items-start gap-2">
                      <input
                        id="termoLgpd"
                        type="checkbox"
                        required
                        checked={termoAceito}
                        onChange={(e) => setTermoAceito(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-blue-600"
                      />
                      <label htmlFor="termoLgpd" className="text-xs text-slate-600 leading-relaxed">
                        Autorizo o tratamento do meu nome e CPF exclusivamente para controle
                        operacional e patrimonial de empréstimo de chaves e equipamentos desta
                        instituição, nos termos da LGPD (Versão 1.0).
                      </label>
                    </div>
                  </div>
                )}
              </form>

              {erroAcao && (
                <div className="rounded-md bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-800">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{erroAcao}</span>
                </div>
              )}

              {pessoa && (
                <div
                  className={`rounded-lg border p-4 text-sm ${
                    pessoa.pode_retirar
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="font-semibold">
                    Olá, {pessoa.nome_exibicao} ({pessoa.cpf_mascarado})
                  </div>
                  <div className="text-xs mt-1">{pessoa.mensagem}</div>
                </div>
              )}
            </section>

            {/* Etapa 2: Selecao de 1 Chave + 0..N Perifericos */}
            {pessoa?.pode_retirar && (
              <form
                onSubmit={enviarSolicitacaoRetirada}
                className="bg-white rounded-xl border border-slate-200 p-6 space-y-6 shadow-sm"
              >
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    2. Escolha 1 Chave de Laboratório (Obrigatório — RN030)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Apenas chaves livres (sem empréstimo ou reserva ativa) são exibidas abaixo.
                  </p>

                  {chaves.length === 0 ? (
                    <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-4 text-sm text-slate-600">
                      Nenhuma chave disponível para retirada neste momento.
                    </div>
                  ) : (
                    <div className="mt-3 grid sm:grid-cols-2 gap-3">
                      {chaves.map((chave) => {
                        const marcada = chaveSelecionada === chave.id;
                        return (
                          <label
                            key={chave.id}
                            className={`cursor-pointer rounded-lg border p-3.5 flex items-start gap-3 transition-colors ${
                              marcada
                                ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600'
                                : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <input
                              type="radio"
                              name="chave"
                              value={chave.id}
                              checked={marcada}
                              onChange={() => setChaveSelecionada(chave.id)}
                              className="mt-1 text-blue-600"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                                <KeyRound className="h-4 w-4 text-blue-600 shrink-0" />
                                <span>{chave.nome}</span>
                              </div>
                              <div className="text-xs text-slate-600 mt-0.5">
                                {chave.ambiente} •{' '}
                                <span className="font-mono">{chave.identificador}</span>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {perifericos.length > 0 && (
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      3. Periféricos Adicionais (Opcional — 0 ou mais)
                    </h3>
                    <div className="mt-3 grid sm:grid-cols-2 gap-3">
                      {perifericos.map((perif) => {
                        const marcado = perifericosSelecionados.includes(perif.id);
                        return (
                          <label
                            key={perif.id}
                            className={`cursor-pointer rounded-lg border p-3.5 flex items-start gap-3 transition-colors ${
                              marcado
                                ? 'border-blue-600 bg-blue-50/60'
                                : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() => alternarPeriferico(perif.id)}
                              className="mt-1 rounded text-blue-600"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                                <Monitor className="h-4 w-4 text-slate-500 shrink-0" />
                                <span>{perif.nome}</span>
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {rotuloTipoItem(perif.tipo)} •{' '}
                                <span className="font-mono">{perif.identificador}</span>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2 flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={processando || !chaveSelecionada}
                    className="rounded-md bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {processando ? 'Reservando itens...' : 'Solicitar Retirada na Recepção'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}
