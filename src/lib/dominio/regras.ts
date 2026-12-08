import type {
  MotivoBloqueioPessoa,
  SituacaoEmprestimo,
  SituacaoItem,
  StatusOcorrenciaFaltando,
  TipoItem,
  TipoRegularizacaoOcorrencia,
} from './tipos';

export interface ItemComposicao {
  id: string;
  tipo: TipoItem;
}

export interface ResultadoValidacaoRegra {
  valido: boolean;
  erro?: string;
}

/**
 * RN030: Cada solicitação de retirada deve conter exatamente 1 item do tipo 'chave'
 * e 0 ou mais periféricos ('cabo_hdmi', 'controle_tv', 'outro'), sem itens duplicados.
 */
export function validarComposicaoItensEmprestimo(
  itens: ItemComposicao[]
): ResultadoValidacaoRegra {
  if (!Array.isArray(itens) || itens.length === 0) {
    return {
      valido: false,
      erro: 'Selecione ao menos 1 chave para solicitar retirada.',
    };
  }

  const idsUnicos = new Set(itens.map((i) => i.id));
  if (idsUnicos.size !== itens.length) {
    return {
      valido: false,
      erro: 'A solicitação não pode repetir o mesmo item.',
    };
  }

  const qtdChaves = itens.filter((i) => i.tipo === 'chave').length;
  if (qtdChaves !== 1) {
    return {
      valido: false,
      erro: 'Cada operação deve conter exatamente 1 chave de laboratório (e 0 ou mais periféricos).',
    };
  }

  return { valido: true };
}

const TRANSICOES_EMPRESTIMO: Record<SituacaoEmprestimo, SituacaoEmprestimo[]> = {
  aguardando_confirmacao: ['ativo', 'cancelado'],
  ativo: ['atraso_marcado', 'devolvido'],
  atraso_marcado: ['devolvido'],
  devolvido: [],
  cancelado: [],
};

export function podeTransitarEmprestimo(
  atual: SituacaoEmprestimo,
  destino: SituacaoEmprestimo
): boolean {
  return TRANSICOES_EMPRESTIMO[atual]?.includes(destino) ?? false;
}

/**
 * PEND004: Regularização tipo 'devolvido' retorna o item para 'disponivel';
 * 'explicacao_aceita' e 'ressarcido' movem automaticamente o item para 'perdido'.
 */
export function calcularSituacaoItemPosRegularizacao(
  tipo: TipoRegularizacaoOcorrencia
): SituacaoItem {
  return tipo === 'devolvido' ? 'disponivel' : 'perdido';
}

export function podeRegularizarOcorrencia(
  statusAtual: StatusOcorrenciaFaltando,
  tipo: TipoRegularizacaoOcorrencia,
  justificativa: string,
  explicacaoPessoa?: string | null
): ResultadoValidacaoRegra {
  if (statusAtual === 'regularizada') {
    return { valido: false, erro: 'Esta ocorrência já foi regularizada.' };
  }
  if (!justificativa || justificativa.trim().length < 5) {
    return {
      valido: false,
      erro: 'Justificativa da regularização é obrigatória (mínimo 5 caracteres).',
    };
  }
  if (
    tipo === 'explicacao_aceita' &&
    (!explicacaoPessoa || explicacaoPessoa.trim().length < 5)
  ) {
    return {
      valido: false,
      erro: 'Explicação apresentada pela pessoa é obrigatória para explicação aceita.',
    };
  }
  return { valido: true };
}

/**
 * RN021 + RN039: Desbloqueio automático só remove bloqueios automáticos ('atraso' ou 'item_faltando')
 * quando não restam empréstimos 'atraso_marcado' nem ocorrências 'vencida_bloqueio'.
 * Empréstimos 'ativo' em dia NÃO impedem o desbloqueio, e bloqueio 'manual' NUNCA é removido automaticamente.
 */
export function deveDesbloquearAutomaticamente(params: {
  estaBloqueada: boolean;
  motivoBloqueio: MotivoBloqueioPessoa | null;
  qtdEmprestimosAtrasoMarcado: number;
  qtdOcorrenciasVencidasBloqueio: number;
}): boolean {
  if (!params.estaBloqueada || !params.motivoBloqueio) return false;
  if (params.motivoBloqueio === 'manual') return false;
  if (params.qtdEmprestimosAtrasoMarcado > 0) return false;
  if (params.qtdOcorrenciasVencidasBloqueio > 0) return false;
  return true;
}

/**
 * Doc 06 §3.4: Proteção contra CSV/XLSX Formula Injection (=, +, -, @, Tab, CR).
 */
export function sanitizarCelulaPlanilha(valor: string): string {
  if (/^[=+\-@\t\r]/.test(valor)) {
    return `'${valor}`;
  }
  return valor;
}
