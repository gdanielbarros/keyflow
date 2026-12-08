'use client';

import React, { useEffect, useState } from 'react';
import { PainelShell } from '@/components/PainelShell';
import { formatarDataHora, requisicaoApi } from '@/lib/cliente-api';

interface RegistroAuditoria {
  id: string;
  perfil_funcao: string;
  entidade: string;
  entidade_id: string | null;
  acao: string;
  estado_anterior: string | null;
  estado_novo: string | null;
  detalhes: Record<string, unknown> | null;
  registrado_em: string;
  perfil: { nome: string; funcao: string } | Array<{ nome: string; funcao: string }> | null;
}

export default function AuditoriaPage() {
  const [registros, setRegistros] = useState<RegistroAuditoria[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    requisicaoApi<{ data: RegistroAuditoria[] }>('/v1/auditoria?per_page=50')
      .then((resp) => setRegistros(resp.data ?? []))
      .catch((err) =>
        setErro(err instanceof Error ? err.message : 'Acesso restrito a administradores.')
      )
      .finally(() => setCarregando(false));
  }, []);

  return (
    <PainelShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Trilha de Auditoria Imutável
          </h1>
          <p className="text-sm text-slate-600">
            Registros append-only protegidos por RLS (somente leitura para administradores, sem
            exposição de CPF completo — RN073 / RN076).
          </p>
        </div>

        {erro && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-800">
            {erro}
          </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          {carregando ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Carregando eventos auditados...
            </div>
          ) : registros.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhum registro de auditoria visível para o perfil atual.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-6 py-3 text-left font-medium">Data / Hora</th>
                    <th className="px-6 py-3 text-left font-medium">Ação</th>
                    <th className="px-6 py-3 text-left font-medium">Entidade</th>
                    <th className="px-6 py-3 text-left font-medium">Transição</th>
                    <th className="px-6 py-3 text-left font-medium">Executor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {registros.map((r) => {
                    const p = Array.isArray(r.perfil) ? r.perfil[0] : r.perfil;
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {formatarDataHora(r.registrado_em)}
                        </td>
                        <td className="px-6 py-3 font-mono text-xs font-semibold text-slate-900">
                          {r.acao}
                        </td>
                        <td className="px-6 py-3 text-xs text-slate-700">
                          {r.entidade}
                          {r.entidade_id ? ` (#${r.entidade_id.slice(0, 8)})` : ''}
                        </td>
                        <td className="px-6 py-3 text-xs text-slate-600">
                          {r.estado_anterior || r.estado_novo
                            ? `${r.estado_anterior ?? '∅'} → ${r.estado_novo ?? '∅'}`
                            : '—'}
                        </td>
                        <td className="px-6 py-3 text-xs text-slate-700">
                          {p?.nome ?? r.perfil_funcao}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PainelShell>
  );
}
