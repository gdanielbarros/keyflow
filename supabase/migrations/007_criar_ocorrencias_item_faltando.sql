-- 007_criar_ocorrencias_item_faltando.sql
-- Ocorrencias de item faltando e regularizacao (Doc 02 §3.7)
CREATE TABLE public.ocorrencias_item_faltando (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.instituicoes(id) ON DELETE RESTRICT,
  emprestimo_item_id UUID NOT NULL CONSTRAINT uq_ocorrencias_emprestimo_item UNIQUE,
  emprestimo_id UUID NOT NULL,
  item_id UUID NOT NULL,
  registrado_por UUID NOT NULL,
  registrado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  prazo_regularizacao_em TIMESTAMPTZ NOT NULL,
  regularizado_por UUID NULL,
  regularizado_em TIMESTAMPTZ NULL,
  tipo_regularizacao VARCHAR(30) NULL
    CONSTRAINT ck_ocorrencias_tipo_reg CHECK (
      tipo_regularizacao IS NULL OR tipo_regularizacao IN ('devolvido', 'explicacao_aceita', 'ressarcido')
    ),
  justificativa_regularizacao TEXT NULL,
  explicacao_pessoa TEXT NULL,
  explicacao_em TIMESTAMPTZ NULL,
  aceite_por UUID NULL,
  aceite_em TIMESTAMPTZ NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'aberta'
    CONSTRAINT ck_ocorrencias_status CHECK (status IN ('aberta', 'regularizada', 'vencida_bloqueio')),
  observacao TEXT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  versao INTEGER NOT NULL DEFAULT 1
);
