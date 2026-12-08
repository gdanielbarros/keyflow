-- 004_criar_itens.sql
-- Inventario de chaves e perifericos por instituicao (Doc 02 §3.4)
CREATE TABLE public.itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.instituicoes(id) ON DELETE RESTRICT,
  nome VARCHAR(200) NOT NULL,
  tipo VARCHAR(20) NOT NULL
    CONSTRAINT ck_itens_tipo CHECK (tipo IN ('chave', 'cabo_hdmi', 'controle_tv', 'outro')),
  identificador VARCHAR(100) NOT NULL,
  ambiente VARCHAR(200) NULL,
  descricao TEXT NULL,
  situacao VARCHAR(20) NOT NULL DEFAULT 'disponivel'
    CONSTRAINT ck_itens_situacao CHECK (situacao IN ('disponivel', 'emprestado', 'manutencao', 'perdido', 'inativo')),
  versao INTEGER NOT NULL DEFAULT 1,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  excluido_em TIMESTAMPTZ NULL,
  CONSTRAINT uq_itens_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT ck_itens_chave_ambiente CHECK (
    tipo <> 'chave' OR (ambiente IS NOT NULL AND length(btrim(ambiente)) > 0)
  )
);
