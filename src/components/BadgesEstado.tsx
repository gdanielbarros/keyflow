import React from 'react';

const ESTILOS: Record<string, { label: string; classe: string }> = {
  // Emprestimos
  aguardando_confirmacao: {
    label: 'Aguardando confirmação',
    classe: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  ativo: {
    label: 'Ativo',
    classe: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  atraso_marcado: {
    label: 'Atraso marcado',
    classe: 'bg-red-50 text-red-800 border-red-200',
  },
  devolvido: {
    label: 'Devolvido',
    classe: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  cancelado: {
    label: 'Cancelado',
    classe: 'bg-slate-100 text-slate-600 border-slate-200',
  },

  // Emprestimo Itens
  reservado: {
    label: 'Reservado (30 min)',
    classe: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  retirado: {
    label: 'Retirado',
    classe: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  faltando: {
    label: 'Item faltando',
    classe: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  regularizado: {
    label: 'Regularizado',
    classe: 'bg-teal-50 text-teal-800 border-teal-200',
  },

  // Inventario
  disponivel: {
    label: 'Disponível',
    classe: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  emprestado: {
    label: 'Emprestado',
    classe: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  manutencao: {
    label: 'Em manutenção',
    classe: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  perdido: {
    label: 'Perdido',
    classe: 'bg-red-50 text-red-800 border-red-200',
  },
  inativo: {
    label: 'Inativo',
    classe: 'bg-slate-100 text-slate-600 border-slate-200',
  },

  // Pessoas
  pendente: {
    label: 'Pendente confirmação',
    classe: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  desativado: {
    label: 'Desativado',
    classe: 'bg-slate-100 text-slate-600 border-slate-200',
  },

  // Ocorrencias
  aberta: {
    label: 'Prazo 24h aberto',
    classe: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  vencida_bloqueio: {
    label: 'Prazo vencido (Bloqueio)',
    classe: 'bg-red-50 text-red-800 border-red-200',
  },
  regularizada: {
    label: 'Regularizada',
    classe: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },

  // Instituicoes e Planos (Doc 05 §14.1)
  em_teste: {
    label: 'Em Teste (14 dias)',
    classe: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  ativa: {
    label: 'Ativa',
    classe: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  suspensa: {
    label: 'Suspensa',
    classe: 'bg-red-50 text-red-800 border-red-200',
  },
  cancelada: {
    label: 'Cancelada',
    classe: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  teste_gratis: {
    label: 'Teste Grátis',
    classe: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  profissional: {
    label: 'Plano Profissional',
    classe: 'bg-blue-50 text-blue-800 border-blue-200',
  },
};

export function BadgeEstado({ valor }: { valor: string }) {
  const info = ESTILOS[valor] ?? {
    label: valor,
    classe: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${info.classe}`}
    >
      {info.label}
    </span>
  );
}

const LABELS_TIPO_ITEM: Record<string, string> = {
  chave: 'Chave',
  cabo_hdmi: 'Cabo HDMI',
  controle_tv: 'Controle TV/Proj.',
  outro: 'Periférico',
};

export function rotuloTipoItem(tipo: string): string {
  return LABELS_TIPO_ITEM[tipo] ?? tipo;
}
