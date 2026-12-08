-- 011_criar_chaves_idempotencia.sql
-- Controle de idempotencia anti-TOCTOU por tenant (Doc 02 §3.10)
CREATE TABLE public.chaves_idempotencia (
  tenant_id UUID NOT NULL REFERENCES public.instituicoes(id),
  chave UUID NOT NULL,
  request_hash VARCHAR(64) NOT NULL,
  entidade VARCHAR(50) NOT NULL,
  entidade_id UUID NULL,
  acao VARCHAR(50) NOT NULL,
  response_status INTEGER NULL,
  response_body JSONB NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira_em TIMESTAMPTZ NOT NULL,
  CONSTRAINT pk_chaves_idempotencia PRIMARY KEY (tenant_id, chave)
);
