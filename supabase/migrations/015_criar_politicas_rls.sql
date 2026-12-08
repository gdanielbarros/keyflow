-- 015_criar_politicas_rls.sql
-- Row-Level Security (RLS), WITH CHECK e revogacao de colunas sensiveis (Doc 02 §7)

-- 1. Habilitar RLS em 100% das tabelas do schema public
ALTER TABLE public.instituicoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pessoas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emprestimos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emprestimo_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ocorrencias_item_faltando ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registros_auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relatorios_gerados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chaves_idempotencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.super_admins ENABLE ROW LEVEL SECURITY;

-- 2. Privilegios minimos em schemas, tabelas, colunas e funcoes
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION
  private.current_tenant_id(),
  private.current_perfil_id(),
  private.current_perfil_funcao(),
  private.is_super_admin(),
  private.tenant_acesso_operacional(uuid),
  private.mascarar_cpf(text)
TO authenticated;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- Leitura autenticada controlada por RLS (sem expor coluna pessoas.cpf diretamente - LGPD RN076)
GRANT SELECT ON
  public.instituicoes,
  public.perfis,
  public.itens,
  public.emprestimos,
  public.emprestimo_itens,
  public.ocorrencias_item_faltando,
  public.registros_auditoria,
  public.relatorios_gerados,
  public.super_admins
TO authenticated;

GRANT SELECT (
  id,
  tenant_id,
  cpf_mascarado,
  nome,
  situacao_cadastral,
  quantidade_atrasos,
  esta_bloqueada,
  motivo_bloqueio,
  bloqueado_por,
  bloqueado_em,
  justificativa_bloqueio,
  desbloqueado_por,
  desbloqueado_em,
  justificativa_desbloqueio,
  confirmado_por,
  confirmado_em,
  termo_aceito_em,
  termo_versao,
  ativo,
  versao,
  criado_por,
  criado_em,
  atualizado_em,
  excluido_em
) ON public.pessoas TO authenticated;

-- Escrita column-level restrita apenas a campos cadastrais nao-sensiveis (mutacoes de estado ocorrem via RPCs)
GRANT UPDATE (nome, cep, logradouro, numero, complemento, bairro, cidade, uf, timezone)
  ON public.instituicoes TO authenticated;

GRANT UPDATE (nome)
  ON public.perfis TO authenticated;

GRANT UPDATE (nome, ambiente, descricao, versao)
  ON public.itens TO authenticated;

GRANT UPDATE (nome, versao)
  ON public.pessoas TO authenticated;

-- Permissoes de execucao das RPCs controladas
REVOKE EXECUTE ON FUNCTION
  public.rpc_idempotencia_iniciar(uuid, text, text, text, text),
  public.rpc_idempotencia_finalizar(uuid, integer, jsonb, uuid, text),
  public.rpc_publico_catalogo_instituicao(text),
  public.rpc_publico_identificar_ou_cadastrar_pessoa(text, text, text, boolean, text),
  public.rpc_solicitar_emprestimo(text, uuid[], text),
  public.rpc_cadastrar_pessoa_operador(text, text),
  public.rpc_buscar_pessoa_por_cpf(text),
  public.rpc_obter_detalhe_pessoa(uuid),
  public.rpc_confirmar_pessoa(uuid, text, integer),
  public.rpc_bloquear_pessoa_manual(uuid, text, integer),
  public.rpc_desbloquear_pessoa_manual(uuid, text, integer),
  public.rpc_desativar_pessoa(uuid, text, integer),
  public.rpc_cadastrar_item(text, text, text, text, text),
  public.rpc_alterar_situacao_item(uuid, text, integer, text),
  public.rpc_confirmar_emprestimo(uuid),
  public.rpc_cancelar_emprestimo(uuid, text),
  public.rpc_marcar_atraso_emprestimo(uuid),
  public.rpc_devolver_itens_emprestimo(uuid, jsonb),
  public.rpc_marcar_item_faltando(uuid, uuid, text, integer),
  public.rpc_regularizar_item_faltando(uuid, uuid, text, text, text, integer),
  public.rpc_criar_instituicao_onboarding(text, text, text, text, text, text, text),
  public.rpc_dashboard_resumo()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.rpc_idempotencia_iniciar(uuid, text, text, text, text),
  public.rpc_idempotencia_finalizar(uuid, integer, jsonb, uuid, text),
  public.rpc_publico_catalogo_instituicao(text),
  public.rpc_publico_identificar_ou_cadastrar_pessoa(text, text, text, boolean, text),
  public.rpc_solicitar_emprestimo(text, uuid[], text)
TO anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.rpc_cadastrar_pessoa_operador(text, text),
  public.rpc_buscar_pessoa_por_cpf(text),
  public.rpc_obter_detalhe_pessoa(uuid),
  public.rpc_confirmar_pessoa(uuid, text, integer),
  public.rpc_bloquear_pessoa_manual(uuid, text, integer),
  public.rpc_desbloquear_pessoa_manual(uuid, text, integer),
  public.rpc_desativar_pessoa(uuid, text, integer),
  public.rpc_cadastrar_item(text, text, text, text, text),
  public.rpc_alterar_situacao_item(uuid, text, integer, text),
  public.rpc_confirmar_emprestimo(uuid),
  public.rpc_cancelar_emprestimo(uuid, text),
  public.rpc_marcar_atraso_emprestimo(uuid),
  public.rpc_devolver_itens_emprestimo(uuid, jsonb),
  public.rpc_marcar_item_faltando(uuid, uuid, text, integer),
  public.rpc_regularizar_item_faltando(uuid, uuid, text, text, text, integer),
  public.rpc_criar_instituicao_onboarding(text, text, text, text, text, text, text),
  public.rpc_dashboard_resumo()
TO authenticated;

-- 3. Politicas RLS por tabela (usando subselect (SELECT ...) para cache de plano)

-- instituicoes
CREATE POLICY pol_instituicoes_select ON public.instituicoes
  FOR SELECT TO authenticated
  USING (
    id = (SELECT private.current_tenant_id())
    OR (SELECT private.is_super_admin())
  );

CREATE POLICY pol_instituicoes_update_admin ON public.instituicoes
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT private.current_tenant_id())
    AND (SELECT private.current_perfil_funcao()) = 'administrador'
  )
  WITH CHECK (
    id = (SELECT private.current_tenant_id())
    AND (SELECT private.current_perfil_funcao()) = 'administrador'
  );

-- perfis
CREATE POLICY pol_perfis_select ON public.perfis
  FOR SELECT TO authenticated
  USING (
    usuario_auth_id = (SELECT auth.uid())
    OR (
      tenant_id = (SELECT private.current_tenant_id())
      AND (SELECT private.current_perfil_funcao()) = 'administrador'
    )
  );

CREATE POLICY pol_perfis_update_proprio ON public.perfis
  FOR UPDATE TO authenticated
  USING (usuario_auth_id = (SELECT auth.uid()) AND ativo = TRUE)
  WITH CHECK (usuario_auth_id = (SELECT auth.uid()) AND ativo = TRUE);

-- pessoas
CREATE POLICY pol_pessoas_select ON public.pessoas
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT private.current_tenant_id()));

CREATE POLICY pol_pessoas_update_admin ON public.pessoas
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT private.current_tenant_id())
    AND (SELECT private.current_perfil_funcao()) = 'administrador'
    AND (SELECT private.tenant_acesso_operacional(tenant_id))
  )
  WITH CHECK (
    tenant_id = (SELECT private.current_tenant_id())
    AND (SELECT private.current_perfil_funcao()) = 'administrador'
    AND (SELECT private.tenant_acesso_operacional(tenant_id))
  );

-- itens
CREATE POLICY pol_itens_select ON public.itens
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT private.current_tenant_id()));

CREATE POLICY pol_itens_update_admin ON public.itens
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT private.current_tenant_id())
    AND (SELECT private.current_perfil_funcao()) = 'administrador'
    AND (SELECT private.tenant_acesso_operacional(tenant_id))
  )
  WITH CHECK (
    tenant_id = (SELECT private.current_tenant_id())
    AND (SELECT private.current_perfil_funcao()) = 'administrador'
    AND (SELECT private.tenant_acesso_operacional(tenant_id))
  );

-- emprestimos
CREATE POLICY pol_emprestimos_select ON public.emprestimos
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT private.current_tenant_id()));

-- emprestimo_itens
CREATE POLICY pol_emprestimo_itens_select ON public.emprestimo_itens
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT private.current_tenant_id()));

-- ocorrencias_item_faltando
CREATE POLICY pol_ocorrencias_select ON public.ocorrencias_item_faltando
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT private.current_tenant_id()));

-- registros_auditoria (apenas administrador do tenant ou super_admin)
CREATE POLICY pol_auditoria_select ON public.registros_auditoria
  FOR SELECT TO authenticated
  USING (
    (
      tenant_id = (SELECT private.current_tenant_id())
      AND (SELECT private.current_perfil_funcao()) = 'administrador'
    )
    OR (SELECT private.is_super_admin())
  );

-- relatorios_gerados
CREATE POLICY pol_relatorios_select ON public.relatorios_gerados
  FOR SELECT TO authenticated
  USING (tenant_id = (SELECT private.current_tenant_id()));

-- super_admins
CREATE POLICY pol_super_admins_select ON public.super_admins
  FOR SELECT TO authenticated
  USING ((SELECT private.is_super_admin()));

-- chaves_idempotencia (acesso direto bloqueado; operada exclusivamente via RPCs SECURITY DEFINER)
CREATE POLICY pol_chaves_idempotencia_bloqueada ON public.chaves_idempotencia
  FOR ALL TO authenticated
  USING (FALSE)
  WITH CHECK (FALSE);
