-- 017_configuracoes_perfil_onboarding.sql
-- Configuracoes da instituicao, ativacao de plano, perfil do operador e onboarding completo
-- Referencias: Docs/01 (RN001-RN015), Docs/03 (§10), Docs/04 (§4.1, §4.2), Docs/05 (§3.2, §11, §13)

-- ============================================================================
-- 1. FUNCOES AUXILIARES DE VALIDACAO (SCHEMA PRIVATE)
-- ============================================================================

CREATE OR REPLACE FUNCTION private.validar_cnpj(p_cnpj text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_pesos1 integer[] := ARRAY[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  v_pesos2 integer[] := ARRAY[6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  v_soma integer := 0;
  v_resto integer;
  v_d1 integer;
  v_d2 integer;
  i integer;
BEGIN
  IF p_cnpj IS NULL OR p_cnpj !~ '^[0-9]{14}$' THEN
    RETURN FALSE;
  END IF;

  IF p_cnpj ~ '^([0-9])\1{13}$' THEN
    RETURN FALSE;
  END IF;

  FOR i IN 1..12 LOOP
    v_soma := v_soma + (substring(p_cnpj, i, 1)::integer * v_pesos1[i]);
  END LOOP;
  v_resto := v_soma % 11;
  v_d1 := CASE WHEN v_resto < 2 THEN 0 ELSE 11 - v_resto END;

  IF v_d1 <> substring(p_cnpj, 13, 1)::integer THEN
    RETURN FALSE;
  END IF;

  v_soma := 0;
  FOR i IN 1..13 LOOP
    v_soma := v_soma + (substring(p_cnpj, i, 1)::integer * v_pesos2[i]);
  END LOOP;
  v_resto := v_soma % 11;
  v_d2 := CASE WHEN v_resto < 2 THEN 0 ELSE 11 - v_resto END;

  RETURN v_d2 = substring(p_cnpj, 14, 1)::integer;
END;
$$;

CREATE OR REPLACE FUNCTION private.timezone_brasil_valido(p_tz text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT COALESCE(p_tz, '') IN (
    'America/Sao_Paulo',
    'America/Manaus',
    'America/Belem',
    'America/Fortaleza',
    'America/Recife',
    'America/Araguaina',
    'America/Maceio',
    'America/Santarem',
    'America/Boa_Vista',
    'America/Porto_Velho',
    'America/Rio_Branco',
    'America/Noronha'
  );
$$;

CREATE OR REPLACE FUNCTION private.uf_brasil_valida(p_uf text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT upper(btrim(COALESCE(p_uf, ''))) IN (
    'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
    'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
  );
$$;

CREATE OR REPLACE FUNCTION private.slug_instituicao_valido(p_slug text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT p_slug IS NOT NULL
    AND length(p_slug) BETWEEN 3 AND 100
    AND p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    AND p_slug NOT IN (
      'v1', 'api', 'login', 'dashboard', 'admin', 'emprestimos',
      'pessoas', 'itens', 'auditoria', 'configuracoes', 'perfil',
      'cadastrar-instituicao', 'operadores', 'relatorios', 'publico',
      'aceitar-convite'
    );
$$;

REVOKE EXECUTE ON FUNCTION
  private.validar_cnpj(text),
  private.timezone_brasil_valido(text),
  private.uf_brasil_valida(text),
  private.slug_instituicao_valido(text)
FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 2. REFORCO DE RLS EM INSTITUICOES (BLOQUEIO DE ESCRITA QUANDO SUSPENSA - RN007)
-- ============================================================================

ALTER POLICY pol_instituicoes_update_admin ON public.instituicoes
  TO authenticated
  USING (
    id = (SELECT private.current_tenant_id())
    AND (SELECT private.current_perfil_funcao()) = 'administrador'
    AND (SELECT private.tenant_acesso_operacional(id))
  )
  WITH CHECK (
    id = (SELECT private.current_tenant_id())
    AND (SELECT private.current_perfil_funcao()) = 'administrador'
    AND (SELECT private.tenant_acesso_operacional(id))
  );

-- ============================================================================
-- 3. PRE-VERIFICACAO E ONBOARDING COMPLETO DE INSTITUICAO (RN001-RN004)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_publico_verificar_disponibilidade_instituicao(
  p_slug text,
  p_documento text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_slug text := lower(btrim(COALESCE(p_slug, '')));
  v_doc text := regexp_replace(COALESCE(p_documento, ''), '[^0-9]', '', 'g');
BEGIN
  IF NOT private.slug_instituicao_valido(v_slug) THEN
    RAISE EXCEPTION 'Slug invalido ou reservado pelo sistema' USING ERRCODE = '22023';
  END IF;

  IF NOT (
    (length(v_doc) = 11 AND private.validar_cpf(v_doc))
    OR (length(v_doc) = 14 AND private.validar_cnpj(v_doc))
  ) THEN
    RAISE EXCEPTION 'Documento institucional invalido (informe um CNPJ ou CPF valido)' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.instituicoes i WHERE i.slug = v_slug) THEN
    RAISE EXCEPTION 'Este slug ja esta em uso por outra instituicao' USING ERRCODE = '23505';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.instituicoes i
    WHERE i.documento = v_doc
      AND i.excluido_em IS NULL
  ) THEN
    RAISE EXCEPTION 'Ja existe uma instituicao ativa cadastrada com este documento' USING ERRCODE = '23505';
  END IF;

  RETURN jsonb_build_object('disponivel', TRUE, 'slug', v_slug);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_cadastrar_instituicao_onboarding(
  p_nome text,
  p_slug text,
  p_documento text,
  p_nome_operador text DEFAULT 'Administrador',
  p_cidade text DEFAULT NULL,
  p_uf text DEFAULT NULL,
  p_timezone text DEFAULT 'America/Sao_Paulo',
  p_cep text DEFAULT NULL,
  p_logradouro text DEFAULT NULL,
  p_numero text DEFAULT NULL,
  p_complemento text DEFAULT NULL,
  p_bairro text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_slug text := lower(btrim(COALESCE(p_slug, '')));
  v_doc text := regexp_replace(COALESCE(p_documento, ''), '[^0-9]', '', 'g');
  v_cep text := NULLIF(regexp_replace(COALESCE(p_cep, ''), '[^0-9]', '', 'g'), '');
  v_uf text := NULLIF(upper(btrim(COALESCE(p_uf, ''))), '');
  v_tz text := COALESCE(NULLIF(btrim(p_timezone), ''), 'America/Sao_Paulo');
  v_inst RECORD;
  v_perfil_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria para criar instituicao' USING ERRCODE = '28000';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.perfis p
    WHERE p.usuario_auth_id = v_uid
      AND p.excluido_em IS NULL
  ) THEN
    RAISE EXCEPTION 'Este usuario ja esta vinculado a uma instituicao' USING ERRCODE = '23505';
  END IF;

  IF p_nome IS NULL OR length(btrim(p_nome)) < 3 THEN
    RAISE EXCEPTION 'Nome da instituicao deve ter ao menos 3 caracteres' USING ERRCODE = '22023';
  END IF;

  IF NOT private.slug_instituicao_valido(v_slug) THEN
    RAISE EXCEPTION 'Slug invalido ou reservado pelo sistema' USING ERRCODE = '22023';
  END IF;

  IF NOT (
    (length(v_doc) = 11 AND private.validar_cpf(v_doc))
    OR (length(v_doc) = 14 AND private.validar_cnpj(v_doc))
  ) THEN
    RAISE EXCEPTION 'Documento institucional invalido (informe um CNPJ ou CPF valido)' USING ERRCODE = '22023';
  END IF;

  IF v_cep IS NOT NULL AND v_cep !~ '^[0-9]{8}$' THEN
    RAISE EXCEPTION 'CEP deve conter 8 digitos numericos' USING ERRCODE = '22023';
  END IF;

  IF v_uf IS NOT NULL AND NOT private.uf_brasil_valida(v_uf) THEN
    RAISE EXCEPTION 'UF invalida' USING ERRCODE = '22023';
  END IF;

  IF NOT private.timezone_brasil_valido(v_tz) THEN
    RAISE EXCEPTION 'Timezone nao suportado para a instituicao' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.instituicoes i WHERE i.slug = v_slug) THEN
    RAISE EXCEPTION 'Este slug ja esta em uso por outra instituicao' USING ERRCODE = '23505';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.instituicoes i
    WHERE i.documento = v_doc
      AND i.excluido_em IS NULL
  ) THEN
    RAISE EXCEPTION 'Ja existe uma instituicao ativa cadastrada com este documento' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.instituicoes (
    nome,
    slug,
    documento,
    cep,
    logradouro,
    numero,
    complemento,
    bairro,
    cidade,
    uf,
    timezone,
    tipo_plano,
    situacao_assinatura,
    estado_instituicao,
    prazo_teste_expira_em
  ) VALUES (
    btrim(p_nome),
    v_slug,
    v_doc,
    v_cep,
    NULLIF(btrim(COALESCE(p_logradouro, '')), ''),
    NULLIF(btrim(COALESCE(p_numero, '')), ''),
    NULLIF(btrim(COALESCE(p_complemento, '')), ''),
    NULLIF(btrim(COALESCE(p_bairro, '')), ''),
    NULLIF(btrim(COALESCE(p_cidade, '')), ''),
    v_uf,
    v_tz,
    'teste_gratis',
    'em_teste',
    'ativa',
    now() + INTERVAL '14 days'
  )
  RETURNING * INTO v_inst;

  INSERT INTO public.perfis (
    usuario_auth_id,
    tenant_id,
    nome,
    funcao,
    ativo
  ) VALUES (
    v_uid,
    v_inst.id,
    COALESCE(NULLIF(btrim(p_nome_operador), ''), 'Administrador'),
    'administrador',
    TRUE
  )
  RETURNING id INTO v_perfil_id;

  PERFORM private.registrar_auditoria(
    v_inst.id,
    v_perfil_id,
    NULL,
    'administrador',
    'instituicoes',
    v_inst.id,
    'cadastrar_instituicao',
    NULL,
    'em_teste',
    jsonb_build_object('slug', v_inst.slug, 'timezone', v_inst.timezone)
  );

  RETURN to_jsonb(v_inst);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_criar_instituicao_onboarding(
  p_nome text,
  p_slug text,
  p_documento text,
  p_nome_operador text DEFAULT 'Administrador',
  p_cidade text DEFAULT NULL,
  p_uf text DEFAULT NULL,
  p_timezone text DEFAULT 'America/Sao_Paulo'
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.rpc_cadastrar_instituicao_onboarding(
    p_nome,
    p_slug,
    p_documento,
    p_nome_operador,
    p_cidade,
    p_uf,
    p_timezone,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL
  );
$$;

-- ============================================================================
-- 4. CONFIGURACOES DA INSTITUICAO E ATIVACAO DE PLANO (DOC 04 §4.1, DOC 03 §10)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_atualizar_instituicao(
  p_instituicao_id uuid,
  p_campos jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_inst RECORD;
  v_nome text;
  v_cep text;
  v_uf text;
  v_tz text;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(TRUE, TRUE);

  IF p_instituicao_id IS NULL OR p_instituicao_id <> v_ctx.tenant_id THEN
    RAISE EXCEPTION 'Acesso negado a dados de outra instituicao' USING ERRCODE = '42501';
  END IF;

  IF p_campos IS NULL OR jsonb_typeof(p_campos) <> 'object' OR p_campos = '{}'::jsonb THEN
    RAISE EXCEPTION 'Informe ao menos um campo cadastral para atualizar' USING ERRCODE = '22023';
  END IF;

  IF p_campos ?| ARRAY[
    'id', 'slug', 'documento', 'tipo_plano', 'situacao_assinatura',
    'estado_instituicao', 'acesso_operacional', 'isento', 'isento_ate',
    'motivo_isencao', 'prazo_teste_expira_em', 'criado_em', 'excluido_em'
  ] THEN
    RAISE EXCEPTION 'Nao e permitido alterar campos imutaveis ou restritos da assinatura por este endpoint'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_inst
  FROM public.instituicoes i
  WHERE i.id = v_ctx.tenant_id
    AND i.excluido_em IS NULL
  FOR UPDATE;

  IF v_inst.id IS NULL THEN
    RAISE EXCEPTION 'Instituicao nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  v_nome := CASE
    WHEN p_campos ? 'nome' THEN btrim(COALESCE(p_campos->>'nome', ''))
    ELSE v_inst.nome
  END;

  IF length(v_nome) < 3 THEN
    RAISE EXCEPTION 'Nome da instituicao deve ter ao menos 3 caracteres' USING ERRCODE = '22023';
  END IF;

  v_cep := CASE
    WHEN p_campos ? 'cep' THEN NULLIF(regexp_replace(COALESCE(p_campos->>'cep', ''), '[^0-9]', '', 'g'), '')
    ELSE v_inst.cep
  END;

  IF v_cep IS NOT NULL AND v_cep !~ '^[0-9]{8}$' THEN
    RAISE EXCEPTION 'CEP deve conter 8 digitos numericos' USING ERRCODE = '22023';
  END IF;

  v_uf := CASE
    WHEN p_campos ? 'uf' THEN NULLIF(upper(btrim(COALESCE(p_campos->>'uf', ''))), '')
    ELSE v_inst.uf
  END;

  IF v_uf IS NOT NULL AND NOT private.uf_brasil_valida(v_uf) THEN
    RAISE EXCEPTION 'UF invalida' USING ERRCODE = '22023';
  END IF;

  v_tz := CASE
    WHEN p_campos ? 'timezone' THEN btrim(COALESCE(p_campos->>'timezone', ''))
    ELSE v_inst.timezone
  END;

  IF NOT private.timezone_brasil_valido(v_tz) THEN
    RAISE EXCEPTION 'Timezone nao suportado para a instituicao' USING ERRCODE = '22023';
  END IF;

  UPDATE public.instituicoes
  SET nome = v_nome,
      cep = v_cep,
      logradouro = CASE
        WHEN p_campos ? 'logradouro' THEN NULLIF(btrim(COALESCE(p_campos->>'logradouro', '')), '')
        ELSE logradouro
      END,
      numero = CASE
        WHEN p_campos ? 'numero' THEN NULLIF(btrim(COALESCE(p_campos->>'numero', '')), '')
        ELSE numero
      END,
      complemento = CASE
        WHEN p_campos ? 'complemento' THEN NULLIF(btrim(COALESCE(p_campos->>'complemento', '')), '')
        ELSE complemento
      END,
      bairro = CASE
        WHEN p_campos ? 'bairro' THEN NULLIF(btrim(COALESCE(p_campos->>'bairro', '')), '')
        ELSE bairro
      END,
      cidade = CASE
        WHEN p_campos ? 'cidade' THEN NULLIF(btrim(COALESCE(p_campos->>'cidade', '')), '')
        ELSE cidade
      END,
      uf = v_uf,
      timezone = v_tz
  WHERE id = v_ctx.tenant_id
  RETURNING * INTO v_inst;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'instituicoes',
    v_inst.id,
    'atualizar_instituicao',
    v_inst.estado_instituicao,
    v_inst.estado_instituicao,
    jsonb_build_object(
      'campos_atualizados',
      (SELECT COALESCE(jsonb_agg(k), '[]'::jsonb) FROM jsonb_object_keys(p_campos) AS k)
    )
  );

  RETURN to_jsonb(v_inst);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_ativar_plano_instituicao(
  p_instituicao_id uuid,
  p_tipo_plano text DEFAULT 'profissional'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_inst RECORD;
  v_assinatura_anterior text;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(TRUE, TRUE);

  IF p_instituicao_id IS NULL OR p_instituicao_id <> v_ctx.tenant_id THEN
    RAISE EXCEPTION 'Acesso negado a outra instituicao' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(btrim(p_tipo_plano), '') <> 'profissional' THEN
    RAISE EXCEPTION 'Tipo de plano invalido para ativacao (esperado: profissional)' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_inst
  FROM public.instituicoes i
  WHERE i.id = v_ctx.tenant_id
    AND i.excluido_em IS NULL
  FOR UPDATE;

  IF v_inst.id IS NULL THEN
    RAISE EXCEPTION 'Instituicao nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_inst.situacao_assinatura <> 'em_teste' OR v_inst.estado_instituicao <> 'ativa' THEN
    RAISE EXCEPTION 'Ativacao de plano profissional disponivel apenas para instituicoes ativas em periodo de teste'
      USING ERRCODE = '23514';
  END IF;

  v_assinatura_anterior := v_inst.situacao_assinatura;

  UPDATE public.instituicoes
  SET tipo_plano = 'profissional',
      situacao_assinatura = 'ativa',
      estado_instituicao = 'ativa',
      prazo_teste_expira_em = NULL
  WHERE id = v_ctx.tenant_id
  RETURNING * INTO v_inst;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'instituicoes',
    v_inst.id,
    'ativar_plano',
    v_assinatura_anterior,
    'ativa',
    jsonb_build_object('tipo_plano', 'profissional')
  );

  RETURN to_jsonb(v_inst);
END;
$$;

-- ============================================================================
-- 5. ATUALIZACAO DO PROPRIO PERFIL DO OPERADOR (DOC 04 §4.2, DOC 05 §13)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_atualizar_meu_perfil(p_nome text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_perfil RECORD;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  IF p_nome IS NULL OR length(btrim(p_nome)) < 3 THEN
    RAISE EXCEPTION 'O nome do operador deve ter ao menos 3 caracteres' USING ERRCODE = '22023';
  END IF;

  UPDATE public.perfis
  SET nome = btrim(p_nome)
  WHERE tenant_id = v_ctx.tenant_id
    AND id = v_ctx.perfil_id
    AND ativo = TRUE
    AND excluido_em IS NULL
  RETURNING id, nome, funcao, ativo, tenant_id, criado_em, atualizado_em
  INTO v_perfil;

  IF v_perfil.id IS NULL THEN
    RAISE EXCEPTION 'Perfil nao encontrado' USING ERRCODE = 'P0002';
  END IF;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'perfis',
    v_perfil.id,
    'atualizar_perfil_proprio',
    'ativo',
    'ativo',
    jsonb_build_object('campo', 'nome')
  );

  RETURN to_jsonb(v_perfil);
END;
$$;

-- ============================================================================
-- 6. PRIVILEGIOS EXPLICITOS DAS NOVAS RPCS
-- ============================================================================

REVOKE EXECUTE ON FUNCTION
  public.rpc_publico_verificar_disponibilidade_instituicao(text, text),
  public.rpc_cadastrar_instituicao_onboarding(
    text, text, text, text, text, text, text, text, text, text, text, text
  ),
  public.rpc_criar_instituicao_onboarding(text, text, text, text, text, text, text),
  public.rpc_atualizar_instituicao(uuid, jsonb),
  public.rpc_ativar_plano_instituicao(uuid, text),
  public.rpc_atualizar_meu_perfil(text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.rpc_publico_verificar_disponibilidade_instituicao(text, text)
TO anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.rpc_cadastrar_instituicao_onboarding(
    text, text, text, text, text, text, text, text, text, text, text, text
  ),
  public.rpc_criar_instituicao_onboarding(text, text, text, text, text, text, text),
  public.rpc_atualizar_instituicao(uuid, jsonb),
  public.rpc_ativar_plano_instituicao(uuid, text),
  public.rpc_atualizar_meu_perfil(text)
TO authenticated;