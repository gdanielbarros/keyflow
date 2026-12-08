-- 002_criar_perfis.sql
-- Operadores vinculados a uma instituicao e ao Supabase Auth (Doc 02 §3.2)
CREATE TABLE public.perfis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_auth_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  tenant_id UUID NOT NULL REFERENCES public.instituicoes(id) ON DELETE RESTRICT,
  nome VARCHAR(200) NOT NULL,
  funcao VARCHAR(20) NOT NULL
    CONSTRAINT ck_perfis_funcao CHECK (funcao IN ('administrador', 'recepcionista')),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  excluido_em TIMESTAMPTZ NULL,
  CONSTRAINT uq_perfis_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT uq_perfis_usuario_tenant UNIQUE (usuario_auth_id, tenant_id)
);
