-- 003_criar_pessoas.sql
-- Pessoas autorizadas a retirar chaves e perifericos (Doc 02 §3.3)
CREATE TABLE public.pessoas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.instituicoes(id) ON DELETE RESTRICT,
  cpf VARCHAR(11) NULL,
  cpf_mascarado VARCHAR(20) GENERATED ALWAYS AS (
    CASE
      WHEN cpf IS NULL THEN 'ANONIMIZADO'
      ELSE '***.***.***-' || right(cpf, 2)
    END
  ) STORED,
  nome VARCHAR(200) NOT NULL,
  situacao_cadastral VARCHAR(20) NOT NULL DEFAULT 'pendente'
    CONSTRAINT ck_pessoas_situacao_cadastral CHECK (situacao_cadastral IN ('pendente', 'ativo', 'desativado')),
  quantidade_atrasos INTEGER NOT NULL DEFAULT 0
    CONSTRAINT ck_pessoas_qtd_atrasos CHECK (quantidade_atrasos >= 0),
  esta_bloqueada BOOLEAN NOT NULL DEFAULT FALSE,
  motivo_bloqueio VARCHAR(20) NULL
    CONSTRAINT ck_pessoas_motivo_bloqueio CHECK (motivo_bloqueio IS NULL OR motivo_bloqueio IN ('atraso', 'item_faltando', 'manual')),
  bloqueado_por UUID NULL,
  bloqueado_em TIMESTAMPTZ NULL,
  justificativa_bloqueio TEXT NULL,
  desbloqueado_por UUID NULL,
  desbloqueado_em TIMESTAMPTZ NULL,
  justificativa_desbloqueio TEXT NULL,
  confirmado_por UUID NULL,
  confirmado_em TIMESTAMPTZ NULL,
  termo_aceito_em TIMESTAMPTZ NULL,
  termo_versao VARCHAR(20) NULL,
  ativo BOOLEAN GENERATED ALWAYS AS (situacao_cadastral = 'ativo') STORED,
  versao INTEGER NOT NULL DEFAULT 1,
  criado_por UUID NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  excluido_em TIMESTAMPTZ NULL,
  CONSTRAINT uq_pessoas_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT ck_pessoas_cpf_formato CHECK (cpf IS NULL OR cpf ~ '^[0-9]{11}$'),
  CONSTRAINT ck_pessoas_consistencia_bloqueio CHECK (
    (esta_bloqueada = TRUE AND motivo_bloqueio IS NOT NULL)
    OR (esta_bloqueada = FALSE AND motivo_bloqueio IS NULL)
  )
);
