'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ClipboardList,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { criarClienteSupabaseNavegador } from '@/lib/supabase/client';
import type { PerfilAutenticado } from '@/lib/dominio/tipos';

export function PainelShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [perfil, setPerfil] = useState<PerfilAutenticado | null>(null);
  const [carregandoPerfil, setCarregandoPerfil] = useState(true);

  useEffect(() => {
    let ativo = true;
    fetch('/v1/perfis/me', { cache: 'no-store' })
      .then(async (res) => {
        if (res.status === 401) {
          router.push('/login');
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((dados) => {
        if (ativo && dados) {
          const inst = Array.isArray(dados.instituicao)
            ? dados.instituicao[0]
            : dados.instituicao;
          setPerfil({ ...dados, instituicao: inst });
        }
      })
      .finally(() => {
        if (ativo) setCarregandoPerfil(false);
      });
    return () => {
      ativo = false;
    };
  }, [router]);

  async function encerrarSessao() {
    const supabase = criarClienteSupabaseNavegador();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const itensMenu = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, adminOnly: false },
    { href: '/emprestimos', label: 'Empréstimos', icon: ClipboardList, adminOnly: false },
    { href: '/pessoas', label: 'Pessoas', icon: Users, adminOnly: false },
    { href: '/itens', label: 'Inventário de Itens', icon: KeyRound, adminOnly: false },
    { href: '/auditoria', label: 'Auditoria', icon: ShieldCheck, adminOnly: true },
  ].filter((item) => !item.adminOnly || perfil?.funcao === 'administrador');

  const slugInstituicao = perfil?.instituicao?.slug ?? 'upe-caruaru';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
      <aside className="w-full lg:w-64 bg-slate-900 text-slate-100 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800">
        <div className="p-4 border-b border-slate-800 flex items-center gap-3">
          <img
            src="/logo-keyflow.jpg"
            alt="Logo KeyFlow"
            className="h-10 w-10 rounded-lg object-cover border border-slate-700 bg-white"
          />
          <div className="min-w-0">
            <div className="font-semibold text-base tracking-tight text-white">KeyFlow</div>
            <div className="text-xs text-slate-400 truncate">
              {carregandoPerfil
                ? 'Carregando...'
                : perfil?.instituicao?.nome ?? 'Gestão Institucional'}
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 flex lg:flex-col gap-1 overflow-x-auto" aria-label="Menu principal">
          {itensMenu.map((item) => {
            const Icone = item.icon;
            const ativo =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
                  ativo
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icone className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <Link
            href={`/${slugInstituicao}/retirada`}
            target="_blank"
            className="flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
          >
            <span>Totem Público (/{slugInstituicao})</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          {perfil && (
            <div className="px-3 py-2 rounded-md bg-slate-950/60 border border-slate-800">
              <div className="text-xs font-medium text-white truncate">{perfil.nome}</div>
              <div className="text-[11px] text-slate-400 capitalize">{perfil.funcao}</div>
            </div>
          )}

          <button
            type="button"
            onClick={encerrarSessao}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-slate-300 hover:bg-red-950/50 hover:text-red-200 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sair da conta</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        {perfil && !perfil.instituicao?.acesso_operacional && (
          <div className="bg-red-600 text-white px-6 py-2 text-xs font-medium">
            Modo somente leitura: a instituição está com acesso operacional suspenso.
          </div>
        )}
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}
