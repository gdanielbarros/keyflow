export type FuncaoOperador = 'administrador' | 'recepcionista';

export type SituacaoCadastralPessoa = 'pendente' | 'ativo' | 'desativado';

export type MotivoBloqueioPessoa = 'atraso' | 'item_faltando' | 'manual';

export type TipoItem = 'chave' | 'cabo_hdmi' | 'controle_tv' | 'outro';

export type SituacaoItem =
  | 'disponivel'
  | 'emprestado'
  | 'manutencao'
  | 'perdido'
  | 'inativo';

export type SituacaoEmprestimo =
  | 'aguardando_confirmacao'
  | 'ativo'
  | 'atraso_marcado'
  | 'devolvido'
  | 'cancelado';

export type SituacaoEmprestimoItem =
  | 'reservado'
  | 'retirado'
  | 'devolvido'
  | 'faltando'
  | 'regularizado'
  | 'cancelado';

export type StatusOcorrenciaFaltando =
  | 'aberta'
  | 'regularizada'
  | 'vencida_bloqueio';

export type TipoRegularizacaoOcorrencia =
  | 'devolvido'
  | 'explicacao_aceita'
  | 'ressarcido';

export interface ResumoDashboard {
  itens_disponiveis: number;
  itens_emprestados: number;
  itens_manutencao: number;
  itens_perdidos: number;
  operacoes_ativo: number;
  operacoes_atraso_marcado: number;
  operacoes_aguardando_confirmacao: number;
  pessoas_bloqueadas: number;
  atualizado_em: string;
}

export type TipoPlanoInstituicao = 'teste_gratis' | 'profissional';

export type SituacaoAssinaturaInstituicao =
  | 'em_teste'
  | 'ativa'
  | 'suspensa'
  | 'cancelada';

export type EstadoInstituicao = 'ativa' | 'suspensa' | 'cancelada';

export interface InstituicaoDetalhe {
  id: string;
  nome: string;
  slug: string;
  documento: string;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  tipo_plano: TipoPlanoInstituicao;
  situacao_assinatura: SituacaoAssinaturaInstituicao;
  estado_instituicao: EstadoInstituicao;
  acesso_operacional: boolean;
  isento: boolean;
  isento_ate: string | null;
  motivo_isencao: string | null;
  prazo_teste_expira_em: string | null;
  timezone: string;
  criado_em: string;
  atualizado_em: string;
}

export interface PerfilAutenticado {
  id: string;
  nome: string;
  email?: string | null;
  funcao: FuncaoOperador;
  ativo: boolean;
  tenant_id: string;
  criado_em?: string;
  instituicao: {
    id: string;
    nome: string;
    slug: string;
    timezone: string;
    tipo_plano?: TipoPlanoInstituicao;
    situacao_assinatura: string;
    estado_instituicao: string;
    acesso_operacional: boolean;
    isento?: boolean;
    isento_ate?: string | null;
    prazo_teste_expira_em?: string | null;
  };
}
