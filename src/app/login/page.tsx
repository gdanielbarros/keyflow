'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { criarClienteSupabaseNavegador } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@keyflow.demo');
  const [senha, setSenha] = useState('KeyFlow@2026');
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);

  async function autenticar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEntrando(true);

    try {
      const supabase = criarClienteSupabaseNavegador();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: senha,
      });

      if (error) {
        setErro('Credenciais inválidas. Verifique o e-mail e a senha.');
        setEntrando(false);
        return;
      }

      const retornoParam =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('retorno')
          : null;
      const destinoSeguro =
        retornoParam && retornoParam.startsWith('/') && !retornoParam.startsWith('//')
          ? retornoParam
          : '/dashboard';

      router.push(destinoSeguro);
      router.refresh();
    } catch {
      setErro('Não foi possível conectar ao servidor de autenticação.');
      setEntrando(false);
    }
  }

  function preencherDemo(perfil: 'admin' | 'recepcao') {
    setErro(null);
    if (perfil === 'admin') {
      setEmail('admin@keyflow.demo');
      setSenha('KeyFlow@2026');
    } else {
      setEmail('recepcao@keyflow.demo');
      setSenha('KeyFlow@2026');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <img
            src="/logo-keyflow.jpg"
            alt="Logo KeyFlow"
            className="h-14 w-14 rounded-xl object-cover border border-slate-200 bg-white shadow-sm"
          />
        </div>
        <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-slate-900">
          Entrar no KeyFlow
        </h1>
        <p className="mt-1 text-center text-sm text-slate-600">
          Acesso restrito a administradores e recepcionistas da instituição
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-7 px-6 shadow-sm rounded-xl border border-slate-200 space-y-6">
          <form className="space-y-4" onSubmit={autenticar}>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                E-mail institucional
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="senha" className="block text-sm font-medium text-slate-700">
                Senha
              </label>
              <input
                id="senha"
                type="password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            {erro && (
              <div className="rounded-md bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-800">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{erro}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={entrando}
              className="w-full flex justify-center items-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              <KeyRound className="h-4 w-4" />
              <span>{entrando ? 'Autenticando...' : 'Entrar no Painel'}</span>
            </button>
          </form>

          <div className="border-t border-slate-200 pt-4 space-y-2">
            <div className="text-xs font-medium text-slate-500">
              Acesso rápido para demonstração (UPE Campus Caruaru):
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => preencherDemo('admin')}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Usar Administrador
              </button>
              <button
                type="button"
                onClick={() => preencherDemo('recepcao')}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Usar Recepcionista
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2 text-center text-xs text-slate-500">
          <div>
            Primeiro acesso?{' '}
            <Link
              href="/cadastrar-instituicao"
              className="font-semibold text-blue-600 hover:underline"
            >
              Cadastre sua instituição (14 dias grátis)
            </Link>
          </div>
          <div>
            Vai retirar uma chave no balcão?{' '}
            <Link
              href="/upe-caruaru/retirada"
              className="font-medium text-blue-600 hover:underline"
            >
              Abrir autoatendimento público
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
