-- 001_criar_instituicoes.sql
-- Cadastro de instituicoes (tenants) do KeyFlow (Doc 02 §3.1)
CREATE TABLE public.instituicoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome VARCHAR(200) NOT NULL,
  slug VARCHAR(100) NOT NULL CONSTRAINT uq_instituicoes_slug UNIQUE,
  documento VARCHAR(20) NOT NULL,
  cep VARCHAR(8) NULL,
  logradouro VARCHAR(200) NULL,
  numero VARCHAR(20) NULL,
  complemento VARCHAR(100) NULL,
  bairro VARCHAR(100) NULL,
  cidade VARCHAR(100) NULL,
  uf CHAR(2) NULL,
  tipo_plano VARCHAR(20) NOT NULL DEFAULT 'teste_gratis'
    CONSTRAINT ck_instituicoes_tipo_plano CHECK (tipo_plano IN ('teste_gratis', 'profissional')),
  situacao_assinatura VARCHAR(20) NOT NULL DEFAULT 'em_teste'
    CONSTRAINT ck_instituicoes_situacao_assinatura CHECK (situacao_assinatura IN ('em_teste', 'ativa', 'suspensa', 'cancelada')),
  estado_instituicao VARCHAR(20) NOT NULL DEFAULT 'ativa'
    CONSTRAINT ck_instituicoes_estado_instituicao CHECK (estado_instituicao IN ('ativa', 'suspensa', 'cancelada')),
  acesso_operacional BOOLEAN GENERATED ALWAYS AS (
    estado_instituicao = 'ativa' AND situacao_assinatura IN ('em_teste', 'ativa')
  ) STORED,
  isento BOOLEAN NOT NULL DEFAULT FALSE,
  isento_ate TIMESTAMPTZ NULL,
  motivo_isencao TEXT NULL,
  prazo_teste_expira_em TIMESTAMPTZ NULL,
  timezone VARCHAR(50) NOT NULL DEFAULT 'America/Sao_Paulo',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  excluido_em TIMESTAMPTZ NULL,
  CONSTRAINT ck_instituicoes_isencao CHECK (isento = FALSE OR motivo_isencao IS NOT NULL)
);
