-- 008_criar_super_admins.sql
-- Perfis administrativos globais da plataforma (Doc 02 §3.11 - PEND006)
CREATE TABLE public.super_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_auth_id UUID NOT NULL CONSTRAINT uq_super_admins_usuario_auth UNIQUE
    REFERENCES auth.users(id) ON DELETE RESTRICT,
  nome VARCHAR(200) NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
