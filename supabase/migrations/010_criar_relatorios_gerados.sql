-- 010_criar_relatorios_gerados.sql
-- Historico de relatorios PDF/XLSX por instituicao (Doc 02 §3.9)
CREATE TABLE public.relatorios_gerados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.instituicoes(id) ON DELETE RESTRICT,
  gerado_por UUID NOT NULL,
  numero_relatorio INTEGER NOT NULL,
  mes_referencia INTEGER NOT NULL CONSTRAINT ck_relatorios_mes CHECK (mes_referencia BETWEEN 1 AND 12),
  semana_referencia INTEGER NULL CONSTRAINT ck_relatorios_semana CHECK (
    semana_referencia IS NULL OR (semana_referencia BETWEEN 1 AND 53)
  ),
  ano_referencia INTEGER NOT NULL,
  formato VARCHAR(10) NOT NULL CONSTRAINT ck_relatorios_formato CHECK (formato IN ('pdf', 'xlsx')),
  status VARCHAR(20) NOT NULL DEFAULT 'processando'
    CONSTRAINT ck_relatorios_status CHECK (status IN ('processando', 'concluido', 'falhou')),
  caminho_arquivo TEXT NULL,
  erro_mensagem TEXT NULL,
  gerado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  concluido_em TIMESTAMPTZ NULL,
  falhou_em TIMESTAMPTZ NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_relatorios_numeracao UNIQUE (tenant_id, ano_referencia, mes_referencia, numero_relatorio)
);
