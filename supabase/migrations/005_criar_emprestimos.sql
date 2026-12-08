-- 005_criar_emprestimos.sql
-- Operacoes de retirada e devolucao (Doc 02 §3.5)
CREATE TABLE public.emprestimos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.instituicoes(id) ON DELETE RESTRICT,
  pessoa_id UUID NOT NULL,
  atendido_por UUID NULL,
  situacao VARCHAR(30) NOT NULL DEFAULT 'aguardando_confirmacao'
    CONSTRAINT ck_emprestimos_situacao CHECK (
      situacao IN ('aguardando_confirmacao', 'ativo', 'atraso_marcado', 'devolvido', 'cancelado')
    ),
  solicitado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  retirado_em TIMESTAMPTZ NULL,
  atraso_marcado_em TIMESTAMPTZ NULL,
  prazo_regularizacao_em TIMESTAMPTZ NULL,
  atraso_marcado_por UUID NULL,
  devolvido_em TIMESTAMPTZ NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_emprestimos_tenant_id UNIQUE (tenant_id, id)
);
