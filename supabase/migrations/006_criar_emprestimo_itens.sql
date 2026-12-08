-- 006_criar_emprestimo_itens.sql
-- Itens individuais vinculados a cada operacao de emprestimo (Doc 02 §3.6)
CREATE TABLE public.emprestimo_itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.instituicoes(id) ON DELETE RESTRICT,
  emprestimo_id UUID NOT NULL,
  item_id UUID NOT NULL,
  situacao VARCHAR(20) NOT NULL DEFAULT 'reservado'
    CONSTRAINT ck_emprestimo_itens_situacao CHECK (
      situacao IN ('reservado', 'retirado', 'devolvido', 'faltando', 'regularizado', 'cancelado')
    ),
  devolvido_em TIMESTAMPTZ NULL,
  regularizado_em TIMESTAMPTZ NULL,
  recebido_por UUID NULL,
  versao INTEGER NOT NULL DEFAULT 1,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_emprestimo_itens_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT uq_emprestimo_itens_par UNIQUE (emprestimo_id, item_id)
);
