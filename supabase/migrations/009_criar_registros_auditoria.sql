-- 009_criar_registros_auditoria.sql
-- Trilha de auditoria append-only sem PII (Doc 02 §3.8)
CREATE TABLE public.registros_auditoria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NULL REFERENCES public.instituicoes(id) ON DELETE RESTRICT,
  perfil_id UUID NULL,
  super_admin_id UUID NULL REFERENCES public.super_admins(id) ON DELETE RESTRICT,
  perfil_funcao VARCHAR(20) NOT NULL
    CONSTRAINT ck_auditoria_perfil_funcao CHECK (
      perfil_funcao IN ('administrador', 'recepcionista', 'super_admin', 'system_job')
    ),
  entidade VARCHAR(50) NOT NULL,
  entidade_id UUID NULL,
  acao VARCHAR(50) NOT NULL,
  estado_anterior VARCHAR(50) NULL,
  estado_novo VARCHAR(50) NULL,
  detalhes JSONB NULL,
  registrado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_auditoria_perfil_requer_tenant CHECK (perfil_id IS NULL OR tenant_id IS NOT NULL)
);
