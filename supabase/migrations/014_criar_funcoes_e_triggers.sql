-- 014_criar_funcoes_e_triggers.sql
-- Funcoes internas (schema private), triggers e RPCs transacionais (Doc 02 §6 e §7)

CREATE SCHEMA IF NOT EXISTS private;

-- ============================================================================
-- 1. FUNCOES AUXILIARES E DE IDENTIDADE (SCHEMA PRIVATE)
-- ============================================================================

CREATE OR REPLACE FUNCTION private.atualizar_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.atualizado_em := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.mascarar_cpf(p_cpf text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_cpf IS NULL OR length(p_cpf) <> 11 THEN 'ANONIMIZADO'
    ELSE '***.***.***-' || right(p_cpf, 2)
  END;
$$;

CREATE OR REPLACE FUNCTION private.mascarar_nome_publico(p_nome text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_partes text[];
BEGIN
  IF p_nome IS NULL OR btrim(p_nome) = '' THEN
    RETURN 'Usuário';
  END IF;
  v_partes := regexp_split_to_array(btrim(p_nome), '\s+');
  IF array_length(v_partes, 1) = 1 THEN
    RETURN v_partes[1];
  END IF;
  RETURN v_partes[1] || ' ' || upper(left(v_partes[array_length(v_partes, 1)], 1)) || '.';
END;
$$;

CREATE OR REPLACE FUNCTION private.validar_cpf(p_cpf text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_soma integer := 0;
  v_resto integer;
  v_d1 integer;
  v_d2 integer;
  i integer;
BEGIN
  IF p_cpf IS NULL OR p_cpf !~ '^[0-9]{11}$' THEN
    RETURN FALSE;
  END IF;

  IF p_cpf ~ '^([0-9])\1{10}$' THEN
    RETURN FALSE;
  END IF;

  FOR i IN 1..9 LOOP
    v_soma := v_soma + (substring(p_cpf, i, 1)::integer * (11 - i));
  END LOOP;
  v_resto := (v_soma * 10) % 11;
  IF v_resto = 10 THEN v_resto := 0; END IF;
  v_d1 := v_resto;

  IF v_d1 <> substring(p_cpf, 10, 1)::integer THEN
    RETURN FALSE;
  END IF;

  v_soma := 0;
  FOR i IN 1..10 LOOP
    v_soma := v_soma + (substring(p_cpf, i, 1)::integer * (12 - i));
  END LOOP;
  v_resto := (v_soma * 10) % 11;
  IF v_resto = 10 THEN v_resto := 0; END IF;
  v_d2 := v_resto;

  RETURN v_d2 = substring(p_cpf, 11, 1)::integer;
END;
$$;

CREATE OR REPLACE FUNCTION private.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.tenant_id
  FROM public.perfis p
  WHERE p.usuario_auth_id = (SELECT auth.uid())
    AND p.ativo = TRUE
    AND p.excluido_em IS NULL
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_perfil_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.id
  FROM public.perfis p
  WHERE p.usuario_auth_id = (SELECT auth.uid())
    AND p.ativo = TRUE
    AND p.excluido_em IS NULL
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_perfil_funcao()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.funcao::text
  FROM public.perfis p
  WHERE p.usuario_auth_id = (SELECT auth.uid())
    AND p.ativo = TRUE
    AND p.excluido_em IS NULL
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.super_admins sa
    WHERE sa.usuario_auth_id = (SELECT auth.uid())
      AND sa.ativo = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION private.tenant_acesso_operacional(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.instituicoes i
    WHERE i.id = p_tenant_id
      AND i.acesso_operacional = TRUE
      AND i.excluido_em IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION private.registrar_auditoria(
  p_tenant_id uuid,
  p_perfil_id uuid,
  p_super_admin_id uuid,
  p_perfil_funcao text,
  p_entidade text,
  p_entidade_id uuid,
  p_acao text,
  p_estado_anterior text,
  p_estado_novo text,
  p_detalhes jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.registros_auditoria (
    tenant_id,
    perfil_id,
    super_admin_id,
    perfil_funcao,
    entidade,
    entidade_id,
    acao,
    estado_anterior,
    estado_novo,
    detalhes
  ) VALUES (
    p_tenant_id,
    p_perfil_id,
    p_super_admin_id,
    p_perfil_funcao,
    p_entidade,
    p_entidade_id,
    p_acao,
    p_estado_anterior,
    p_estado_novo,
    p_detalhes
  );
END;
$$;

CREATE OR REPLACE FUNCTION private.obter_contexto_operador(
  p_exigir_admin boolean DEFAULT FALSE,
  p_exigir_escrita boolean DEFAULT TRUE
)
RETURNS TABLE (tenant_id uuid, perfil_id uuid, funcao text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_tenant_id uuid;
  v_perfil_id uuid;
  v_funcao text;
  v_operacional boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria' USING ERRCODE = '28000';
  END IF;

  SELECT p.tenant_id, p.id, p.funcao::text, i.acesso_operacional
    INTO v_tenant_id, v_perfil_id, v_funcao, v_operacional
  FROM public.perfis p
  JOIN public.instituicoes i ON i.id = p.tenant_id
  WHERE p.usuario_auth_id = v_uid
    AND p.ativo = TRUE
    AND p.excluido_em IS NULL
    AND i.excluido_em IS NULL
  LIMIT 1;

  IF v_perfil_id IS NULL THEN
    RAISE EXCEPTION 'Perfil operacional nao encontrado ou inativo' USING ERRCODE = '42501';
  END IF;

  IF p_exigir_admin AND v_funcao <> 'administrador' THEN
    RAISE EXCEPTION 'Operacao restrita a administradores da instituicao' USING ERRCODE = '42501';
  END IF;

  IF p_exigir_escrita AND COALESCE(v_operacional, FALSE) = FALSE THEN
    RAISE EXCEPTION 'Instituicao sem acesso operacional ativo para escrita' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY SELECT v_tenant_id, v_perfil_id, v_funcao;
END;
$$;

-- Desbloqueio automatico (Doc 02 §6.7 - RN039)
CREATE OR REPLACE FUNCTION private.verificar_desbloqueio_automatico(
  p_tenant_id uuid,
  p_pessoa_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_esta_bloqueada boolean;
  v_motivo text;
  v_tem_atraso boolean;
  v_tem_faltando_vencido boolean;
BEGIN
  SELECT p.esta_bloqueada, p.motivo_bloqueio
    INTO v_esta_bloqueada, v_motivo
  FROM public.pessoas p
  WHERE p.tenant_id = p_tenant_id
    AND p.id = p_pessoa_id
  FOR UPDATE;

  IF NOT COALESCE(v_esta_bloqueada, FALSE) THEN
    RETURN FALSE;
  END IF;

  -- Bloqueio manual nunca e removido automaticamente (RN021 / RN039)
  IF v_motivo NOT IN ('atraso', 'item_faltando') THEN
    RETURN FALSE;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.emprestimos e
    WHERE e.tenant_id = p_tenant_id
      AND e.pessoa_id = p_pessoa_id
      AND e.situacao = 'atraso_marcado'
  ) INTO v_tem_atraso;

  IF v_tem_atraso THEN
    RETURN FALSE;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.ocorrencias_item_faltando o
    JOIN public.emprestimos e ON e.tenant_id = o.tenant_id AND e.id = o.emprestimo_id
    WHERE o.tenant_id = p_tenant_id
      AND e.pessoa_id = p_pessoa_id
      AND o.status = 'vencida_bloqueio'
  ) INTO v_tem_faltando_vencido;

  IF v_tem_faltando_vencido THEN
    RETURN FALSE;
  END IF;

  UPDATE public.pessoas
  SET esta_bloqueada = FALSE,
      motivo_bloqueio = NULL,
      desbloqueado_por = NULL,
      desbloqueado_em = now(),
      justificativa_desbloqueio = 'Desbloqueio automatico apos regularizacao de pendencias',
      versao = versao + 1
  WHERE tenant_id = p_tenant_id
    AND id = p_pessoa_id;

  PERFORM private.registrar_auditoria(
    p_tenant_id,
    NULL,
    NULL,
    'system_job',
    'pessoas',
    p_pessoa_id,
    'desbloquear_pessoa_auto',
    'bloqueado_' || v_motivo,
    'desbloqueado',
    jsonb_build_object('motivo_anterior', v_motivo)
  );

  RETURN TRUE;
END;
$$;

-- ============================================================================
-- 2. TRIGGERS DE ATUALIZADO_EM
-- ============================================================================

CREATE TRIGGER trg_instituicoes_atualizado_em
  BEFORE UPDATE ON public.instituicoes
  FOR EACH ROW EXECUTE FUNCTION private.atualizar_timestamp();

CREATE TRIGGER trg_perfis_atualizado_em
  BEFORE UPDATE ON public.perfis
  FOR EACH ROW EXECUTE FUNCTION private.atualizar_timestamp();

CREATE TRIGGER trg_pessoas_atualizado_em
  BEFORE UPDATE ON public.pessoas
  FOR EACH ROW EXECUTE FUNCTION private.atualizar_timestamp();

CREATE TRIGGER trg_itens_atualizado_em
  BEFORE UPDATE ON public.itens
  FOR EACH ROW EXECUTE FUNCTION private.atualizar_timestamp();

CREATE TRIGGER trg_emprestimos_atualizado_em
  BEFORE UPDATE ON public.emprestimos
  FOR EACH ROW EXECUTE FUNCTION private.atualizar_timestamp();

CREATE TRIGGER trg_emprestimo_itens_atualizado_em
  BEFORE UPDATE ON public.emprestimo_itens
  FOR EACH ROW EXECUTE FUNCTION private.atualizar_timestamp();

CREATE TRIGGER trg_ocorrencias_atualizado_em
  BEFORE UPDATE ON public.ocorrencias_item_faltando
  FOR EACH ROW EXECUTE FUNCTION private.atualizar_timestamp();

CREATE TRIGGER trg_relatorios_atualizado_em
  BEFORE UPDATE ON public.relatorios_gerados
  FOR EACH ROW EXECUTE FUNCTION private.atualizar_timestamp();

CREATE TRIGGER trg_super_admins_atualizado_em
  BEFORE UPDATE ON public.super_admins
  FOR EACH ROW EXECUTE FUNCTION private.atualizar_timestamp();

-- ============================================================================
-- 3. IDEMPOTENCIA (ANTI-TOCTOU - DOC 02 §3.10)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_idempotencia_iniciar(
  p_chave uuid,
  p_request_hash text,
  p_entidade text,
  p_acao text,
  p_slug text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant_id uuid;
  v_inserida uuid;
  v_reg RECORD;
BEGIN
  IF p_chave IS NULL OR p_request_hash IS NULL OR length(p_request_hash) = 0 THEN
    RAISE EXCEPTION 'Idempotency-Key invalida' USING ERRCODE = '22023';
  END IF;

  IF p_slug IS NOT NULL AND length(btrim(p_slug)) > 0 THEN
    SELECT i.id INTO v_tenant_id
    FROM public.instituicoes i
    WHERE i.slug = lower(btrim(p_slug))
      AND i.acesso_operacional = TRUE
      AND i.excluido_em IS NULL;

    IF v_tenant_id IS NULL THEN
      RAISE EXCEPTION 'Instituicao nao encontrada ou sem acesso operacional' USING ERRCODE = 'P0002';
    END IF;
  ELSE
    SELECT ctx.tenant_id INTO v_tenant_id
    FROM private.obter_contexto_operador(FALSE, FALSE) ctx;
  END IF;

  DELETE FROM public.chaves_idempotencia
  WHERE tenant_id = v_tenant_id
    AND chave = p_chave
    AND expira_em < now();

  INSERT INTO public.chaves_idempotencia (
    tenant_id,
    chave,
    request_hash,
    entidade,
    acao,
    expira_em
  ) VALUES (
    v_tenant_id,
    p_chave,
    p_request_hash,
    p_entidade,
    p_acao,
    now() + INTERVAL '24 hours'
  )
  ON CONFLICT (tenant_id, chave) DO NOTHING
  RETURNING chave INTO v_inserida;

  IF v_inserida IS NOT NULL THEN
    RETURN jsonb_build_object('novo', TRUE, 'tenant_id', v_tenant_id);
  END IF;

  SELECT ci.request_hash, ci.response_status, ci.response_body
    INTO v_reg
  FROM public.chaves_idempotencia ci
  WHERE ci.tenant_id = v_tenant_id
    AND ci.chave = p_chave;

  IF v_reg.request_hash <> p_request_hash THEN
    RETURN jsonb_build_object('novo', FALSE, 'conflito_hash', TRUE);
  END IF;

  IF v_reg.response_status IS NULL THEN
    RETURN jsonb_build_object('novo', FALSE, 'em_andamento', TRUE);
  END IF;

  RETURN jsonb_build_object(
    'novo', FALSE,
    'conflito_hash', FALSE,
    'em_andamento', FALSE,
    'response_status', v_reg.response_status,
    'response_body', v_reg.response_body
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_idempotencia_finalizar(
  p_chave uuid,
  p_response_status integer,
  p_response_body jsonb,
  p_entidade_id uuid DEFAULT NULL,
  p_slug text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant_id uuid;
BEGIN
  IF p_slug IS NOT NULL AND length(btrim(p_slug)) > 0 THEN
    SELECT i.id INTO v_tenant_id
    FROM public.instituicoes i
    WHERE i.slug = lower(btrim(p_slug))
      AND i.excluido_em IS NULL;
  ELSE
    v_tenant_id := private.current_tenant_id();
  END IF;

  IF v_tenant_id IS NULL THEN
    RETURN;
  END IF;

  -- Respostas 5xx nunca sao cacheadas (Doc 02 §3.10)
  IF p_response_status IS NULL OR p_response_status >= 500 THEN
    DELETE FROM public.chaves_idempotencia
    WHERE tenant_id = v_tenant_id
      AND chave = p_chave;
  ELSE
    UPDATE public.chaves_idempotencia
    SET response_status = p_response_status,
        response_body = p_response_body,
        entidade_id = COALESCE(p_entidade_id, entidade_id)
    WHERE tenant_id = v_tenant_id
      AND chave = p_chave;
  END IF;
END;
$$;

-- ============================================================================
-- 4. RPCS DO FLUXO PUBLICO (AUTOATENDIMENTO POR SLUG)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_publico_catalogo_instituicao(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inst RECORD;
  v_itens jsonb;
BEGIN
  SELECT i.id, i.nome, i.slug, i.timezone, i.acesso_operacional
    INTO v_inst
  FROM public.instituicoes i
  WHERE i.slug = lower(btrim(COALESCE(p_slug, '')))
    AND i.excluido_em IS NULL;

  IF v_inst.id IS NULL THEN
    RAISE EXCEPTION 'Instituicao nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', it.id,
      'nome', it.nome,
      'tipo', it.tipo,
      'identificador', it.identificador,
      'ambiente', it.ambiente,
      'descricao', it.descricao
    ) ORDER BY CASE WHEN it.tipo = 'chave' THEN 0 ELSE 1 END, it.ambiente NULLS LAST, it.nome
  ), '[]'::jsonb)
  INTO v_itens
  FROM public.itens it
  WHERE it.tenant_id = v_inst.id
    AND it.situacao = 'disponivel'
    AND it.ativo = TRUE
    AND it.excluido_em IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM public.emprestimo_itens ei
      WHERE ei.item_id = it.id
        AND ei.situacao IN ('reservado', 'retirado', 'faltando')
    );

  RETURN jsonb_build_object(
    'instituicao', jsonb_build_object(
      'id', v_inst.id,
      'nome', v_inst.nome,
      'slug', v_inst.slug,
      'timezone', v_inst.timezone,
      'acesso_operacional', v_inst.acesso_operacional
    ),
    'itens_disponiveis', v_itens
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_publico_identificar_ou_cadastrar_pessoa(
  p_slug text,
  p_cpf text,
  p_nome text DEFAULT NULL,
  p_termo_aceito boolean DEFAULT FALSE,
  p_termo_versao text DEFAULT '1.0'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant_id uuid;
  v_cpf text := regexp_replace(COALESCE(p_cpf, ''), '[^0-9]', '', 'g');
  v_pessoa RECORD;
  v_pode_retirar boolean := FALSE;
  v_mensagem text;
BEGIN
  SELECT i.id INTO v_tenant_id
  FROM public.instituicoes i
  WHERE i.slug = lower(btrim(COALESCE(p_slug, '')))
    AND i.acesso_operacional = TRUE
    AND i.excluido_em IS NULL;

  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Instituicao nao encontrada ou indisponivel para operacoes' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.validar_cpf(v_cpf) THEN
    RAISE EXCEPTION 'CPF invalido' USING ERRCODE = '22023';
  END IF;

  SELECT p.id, p.nome, p.cpf, p.situacao_cadastral, p.esta_bloqueada
    INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_tenant_id
    AND p.cpf = v_cpf;

  IF v_pessoa.id IS NOT NULL THEN
    IF v_pessoa.situacao_cadastral = 'ativo' AND NOT v_pessoa.esta_bloqueada THEN
      v_pode_retirar := TRUE;
      v_mensagem := 'Cadastro ativo. Selecione a chave e os perifericos desejados.';
    ELSIF v_pessoa.situacao_cadastral = 'pendente' THEN
      v_pode_retirar := FALSE;
      v_mensagem := 'Procure a recepcao com documento com foto para confirmar seu cadastro.';
    ELSE
      v_pode_retirar := FALSE;
      v_mensagem := 'Cadastro com pendencia. Procure a recepcao.';
    END IF;

    RETURN jsonb_build_object(
      'criado_agora', FALSE,
      'id', v_pessoa.id,
      'cpf_mascarado', private.mascarar_cpf(v_cpf),
      'nome_exibicao', private.mascarar_nome_publico(v_pessoa.nome),
      'situacao_cadastral', v_pessoa.situacao_cadastral,
      'pode_retirar', v_pode_retirar,
      'mensagem', v_mensagem
    );
  END IF;

  -- Novo auto-cadastro publico
  IF p_nome IS NULL OR length(btrim(p_nome)) < 3 THEN
    RAISE EXCEPTION 'Informe o nome completo para realizar o primeiro cadastro' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_termo_aceito, FALSE) IS NOT TRUE THEN
    RAISE EXCEPTION 'Aceite do Termo de Uso e Privacidade (LGPD) e obrigatorio' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.pessoas (
    tenant_id,
    cpf,
    nome,
    situacao_cadastral,
    termo_aceito_em,
    termo_versao,
    criado_por
  ) VALUES (
    v_tenant_id,
    v_cpf,
    btrim(p_nome),
    'pendente',
    now(),
    COALESCE(NULLIF(btrim(p_termo_versao), ''), '1.0'),
    NULL
  )
  RETURNING id, nome, cpf, situacao_cadastral, esta_bloqueada INTO v_pessoa;

  PERFORM private.registrar_auditoria(
    v_tenant_id,
    NULL,
    NULL,
    'system_job',
    'pessoas',
    v_pessoa.id,
    'cadastrar_pessoa',
    NULL,
    'pendente',
    jsonb_build_object('origem', 'fluxo_publico', 'cpf_mascarado', private.mascarar_cpf(v_cpf))
  );

  RETURN jsonb_build_object(
    'criado_agora', TRUE,
    'id', v_pessoa.id,
    'cpf_mascarado', private.mascarar_cpf(v_cpf),
    'nome_exibicao', private.mascarar_nome_publico(v_pessoa.nome),
    'situacao_cadastral', 'pendente',
    'pode_retirar', FALSE,
    'mensagem', 'Cadastro enviado! Procure a recepcao com documento com foto para confirmacao presencial.'
  );
END;
$$;

-- ============================================================================
-- 5. RPCS DE PESSOAS (OPERADOR AUTENTICADO)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_cadastrar_pessoa_operador(
  p_cpf text,
  p_nome text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_cpf text := regexp_replace(COALESCE(p_cpf, ''), '[^0-9]', '', 'g');
  v_pessoa RECORD;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  IF NOT private.validar_cpf(v_cpf) THEN
    RAISE EXCEPTION 'CPF invalido' USING ERRCODE = '22023';
  END IF;

  IF p_nome IS NULL OR length(btrim(p_nome)) < 3 THEN
    RAISE EXCEPTION 'Nome completo deve ter ao menos 3 caracteres' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.pessoas p WHERE p.tenant_id = v_ctx.tenant_id AND p.cpf = v_cpf) THEN
    RAISE EXCEPTION 'Ja existe pessoa cadastrada com este CPF nesta instituicao' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.pessoas (
    tenant_id,
    cpf,
    nome,
    situacao_cadastral,
    confirmado_por,
    confirmado_em,
    criado_por
  ) VALUES (
    v_ctx.tenant_id,
    v_cpf,
    btrim(p_nome),
    'ativo',
    v_ctx.perfil_id,
    now(),
    v_ctx.perfil_id
  )
  RETURNING * INTO v_pessoa;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'pessoas',
    v_pessoa.id,
    'cadastrar_pessoa',
    NULL,
    'ativo',
    jsonb_build_object('origem', 'painel_operador', 'cpf_mascarado', private.mascarar_cpf(v_cpf))
  );

  RETURN jsonb_build_object(
    'id', v_pessoa.id,
    'nome', v_pessoa.nome,
    'cpf_mascarado', private.mascarar_cpf(v_pessoa.cpf),
    'situacao_cadastral', v_pessoa.situacao_cadastral,
    'esta_bloqueada', v_pessoa.esta_bloqueada,
    'quantidade_atrasos', v_pessoa.quantidade_atrasos,
    'versao', v_pessoa.versao,
    'criado_em', v_pessoa.criado_em
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_buscar_pessoa_por_cpf(p_cpf text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_cpf text := regexp_replace(COALESCE(p_cpf, ''), '[^0-9]', '', 'g');
  v_pessoa RECORD;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, FALSE);

  IF length(v_cpf) <> 11 THEN
    RAISE EXCEPTION 'CPF deve conter 11 digitos numericos' USING ERRCODE = '22023';
  END IF;

  SELECT p.* INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_ctx.tenant_id
    AND p.cpf = v_cpf;

  IF v_pessoa.id IS NULL THEN
    RAISE EXCEPTION 'Pessoa nao encontrada para o CPF informado' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'id', v_pessoa.id,
    'nome', v_pessoa.nome,
    'cpf_mascarado', private.mascarar_cpf(v_pessoa.cpf),
    'situacao_cadastral', v_pessoa.situacao_cadastral,
    'esta_bloqueada', v_pessoa.esta_bloqueada,
    'motivo_bloqueio', v_pessoa.motivo_bloqueio,
    'quantidade_atrasos', v_pessoa.quantidade_atrasos,
    'pode_retirar', (v_pessoa.situacao_cadastral = 'ativo' AND NOT v_pessoa.esta_bloqueada),
    'versao', v_pessoa.versao
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_obter_detalhe_pessoa(p_pessoa_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_pessoa RECORD;
  v_emprestimos jsonb;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, FALSE);

  SELECT p.* INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_ctx.tenant_id
    AND p.id = p_pessoa_id;

  IF v_pessoa.id IS NULL THEN
    RAISE EXCEPTION 'Pessoa nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  -- Auditoria LGPD de visualizacao de detalhe com CPF completo (Doc 04 §4.3)
  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'pessoas',
    v_pessoa.id,
    'visualizar_detalhe_pessoa',
    NULL,
    NULL,
    jsonb_build_object('cpf_mascarado', private.mascarar_cpf(v_pessoa.cpf))
  );

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', e.id,
      'situacao', e.situacao,
      'solicitado_em', e.solicitado_em,
      'retirado_em', e.retirado_em,
      'devolvido_em', e.devolvido_em,
      'atraso_marcado_em', e.atraso_marcado_em
    ) ORDER BY e.solicitado_em DESC
  ), '[]'::jsonb)
  INTO v_emprestimos
  FROM (
    SELECT *
    FROM public.emprestimos
    WHERE tenant_id = v_ctx.tenant_id
      AND pessoa_id = v_pessoa.id
    ORDER BY solicitado_em DESC
    LIMIT 15
  ) e;

  RETURN jsonb_build_object(
    'id', v_pessoa.id,
    'nome', v_pessoa.nome,
    'cpf', v_pessoa.cpf,
    'cpf_mascarado', private.mascarar_cpf(v_pessoa.cpf),
    'situacao_cadastral', v_pessoa.situacao_cadastral,
    'quantidade_atrasos', v_pessoa.quantidade_atrasos,
    'esta_bloqueada', v_pessoa.esta_bloqueada,
    'motivo_bloqueio', v_pessoa.motivo_bloqueio,
    'bloqueado_em', v_pessoa.bloqueado_em,
    'justificativa_bloqueio', v_pessoa.justificativa_bloqueio,
    'desbloqueado_em', v_pessoa.desbloqueado_em,
    'justificativa_desbloqueio', v_pessoa.justificativa_desbloqueio,
    'confirmado_em', v_pessoa.confirmado_em,
    'termo_aceito_em', v_pessoa.termo_aceito_em,
    'termo_versao', v_pessoa.termo_versao,
    'pode_retirar', (v_pessoa.situacao_cadastral = 'ativo' AND NOT v_pessoa.esta_bloqueada),
    'versao', v_pessoa.versao,
    'criado_em', v_pessoa.criado_em,
    'atualizado_em', v_pessoa.atualizado_em,
    'emprestimos_recentes', v_emprestimos
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_confirmar_pessoa(
  p_pessoa_id uuid,
  p_documento_tipo text,
  p_versao integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_pessoa RECORD;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  IF p_documento_tipo IS NULL OR p_documento_tipo NOT IN ('rg', 'cnh', 'institucional', 'outro') THEN
    RAISE EXCEPTION 'Tipo de documento invalido para confirmacao presencial' USING ERRCODE = '22023';
  END IF;

  SELECT p.* INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_ctx.tenant_id
    AND p.id = p_pessoa_id
  FOR UPDATE;

  IF v_pessoa.id IS NULL THEN
    RAISE EXCEPTION 'Pessoa nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_pessoa.situacao_cadastral <> 'pendente' THEN
    RAISE EXCEPTION 'Apenas cadastros pendentes podem ser confirmados' USING ERRCODE = '23514';
  END IF;

  IF p_versao IS NOT NULL AND v_pessoa.versao <> p_versao THEN
    RAISE EXCEPTION 'Conflito de versao: o cadastro foi alterado por outro operador' USING ERRCODE = '40001';
  END IF;

  UPDATE public.pessoas
  SET situacao_cadastral = 'ativo',
      confirmado_por = v_ctx.perfil_id,
      confirmado_em = now(),
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = p_pessoa_id
  RETURNING * INTO v_pessoa;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'pessoas',
    v_pessoa.id,
    'confirmar_pessoa',
    'pendente',
    'ativo',
    jsonb_build_object('documento_tipo', p_documento_tipo)
  );

  RETURN jsonb_build_object(
    'id', v_pessoa.id,
    'nome', v_pessoa.nome,
    'cpf_mascarado', private.mascarar_cpf(v_pessoa.cpf),
    'situacao_cadastral', v_pessoa.situacao_cadastral,
    'esta_bloqueada', v_pessoa.esta_bloqueada,
    'pode_retirar', NOT v_pessoa.esta_bloqueada,
    'versao', v_pessoa.versao
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_bloquear_pessoa_manual(
  p_pessoa_id uuid,
  p_justificativa text,
  p_versao integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_pessoa RECORD;
  v_estado_anterior text;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  IF p_justificativa IS NULL OR length(btrim(p_justificativa)) < 5 THEN
    RAISE EXCEPTION 'Justificativa obrigatoria para bloqueio manual (minimo 5 caracteres)' USING ERRCODE = '22023';
  END IF;

  SELECT p.* INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_ctx.tenant_id
    AND p.id = p_pessoa_id
  FOR UPDATE;

  IF v_pessoa.id IS NULL THEN
    RAISE EXCEPTION 'Pessoa nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_pessoa.situacao_cadastral = 'desativado' THEN
    RAISE EXCEPTION 'Nao e possivel bloquear pessoa com cadastro desativado' USING ERRCODE = '23514';
  END IF;

  IF p_versao IS NOT NULL AND v_pessoa.versao <> p_versao THEN
    RAISE EXCEPTION 'Conflito de versao no cadastro da pessoa' USING ERRCODE = '40001';
  END IF;

  v_estado_anterior := CASE
    WHEN v_pessoa.esta_bloqueada THEN 'bloqueado_' || v_pessoa.motivo_bloqueio
    ELSE 'desbloqueado'
  END;

  UPDATE public.pessoas
  SET esta_bloqueada = TRUE,
      motivo_bloqueio = 'manual',
      bloqueado_por = v_ctx.perfil_id,
      bloqueado_em = now(),
      justificativa_bloqueio = btrim(p_justificativa),
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = p_pessoa_id
  RETURNING * INTO v_pessoa;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'pessoas',
    v_pessoa.id,
    'bloquear_pessoa_manual',
    v_estado_anterior,
    'bloqueado_manual',
    jsonb_build_object('justificativa', btrim(p_justificativa))
  );

  RETURN jsonb_build_object(
    'id', v_pessoa.id,
    'esta_bloqueada', v_pessoa.esta_bloqueada,
    'motivo_bloqueio', v_pessoa.motivo_bloqueio,
    'versao', v_pessoa.versao
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_desbloquear_pessoa_manual(
  p_pessoa_id uuid,
  p_justificativa text,
  p_versao integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_pessoa RECORD;
  v_estado_anterior text;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  IF p_justificativa IS NULL OR length(btrim(p_justificativa)) < 5 THEN
    RAISE EXCEPTION 'Justificativa obrigatoria para desbloqueio manual (minimo 5 caracteres)' USING ERRCODE = '22023';
  END IF;

  SELECT p.* INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_ctx.tenant_id
    AND p.id = p_pessoa_id
  FOR UPDATE;

  IF v_pessoa.id IS NULL THEN
    RAISE EXCEPTION 'Pessoa nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_pessoa.esta_bloqueada THEN
    RAISE EXCEPTION 'Pessoa ja se encontra desbloqueada' USING ERRCODE = '23514';
  END IF;

  IF p_versao IS NOT NULL AND v_pessoa.versao <> p_versao THEN
    RAISE EXCEPTION 'Conflito de versao no cadastro da pessoa' USING ERRCODE = '40001';
  END IF;

  v_estado_anterior := 'bloqueado_' || v_pessoa.motivo_bloqueio;

  UPDATE public.pessoas
  SET esta_bloqueada = FALSE,
      motivo_bloqueio = NULL,
      desbloqueado_por = v_ctx.perfil_id,
      desbloqueado_em = now(),
      justificativa_desbloqueio = btrim(p_justificativa),
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = p_pessoa_id
  RETURNING * INTO v_pessoa;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'pessoas',
    v_pessoa.id,
    'desbloquear_pessoa_manual',
    v_estado_anterior,
    'desbloqueado',
    jsonb_build_object('justificativa', btrim(p_justificativa))
  );

  RETURN jsonb_build_object(
    'id', v_pessoa.id,
    'esta_bloqueada', v_pessoa.esta_bloqueada,
    'motivo_bloqueio', v_pessoa.motivo_bloqueio,
    'versao', v_pessoa.versao
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_desativar_pessoa(
  p_pessoa_id uuid,
  p_justificativa text,
  p_versao integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_pessoa RECORD;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(TRUE, TRUE);

  IF p_justificativa IS NULL OR length(btrim(p_justificativa)) < 5 THEN
    RAISE EXCEPTION 'Justificativa obrigatoria para desativar cadastro' USING ERRCODE = '22023';
  END IF;

  SELECT p.* INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_ctx.tenant_id
    AND p.id = p_pessoa_id
  FOR UPDATE;

  IF v_pessoa.id IS NULL THEN
    RAISE EXCEPTION 'Pessoa nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_pessoa.situacao_cadastral = 'desativado' THEN
    RAISE EXCEPTION 'Cadastro ja esta desativado' USING ERRCODE = '23514';
  END IF;

  IF p_versao IS NOT NULL AND v_pessoa.versao <> p_versao THEN
    RAISE EXCEPTION 'Conflito de versao no cadastro da pessoa' USING ERRCODE = '40001';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.emprestimos e
    WHERE e.tenant_id = v_ctx.tenant_id
      AND e.pessoa_id = p_pessoa_id
      AND e.situacao IN ('aguardando_confirmacao', 'ativo', 'atraso_marcado')
  ) OR EXISTS (
    SELECT 1 FROM public.ocorrencias_item_faltando o
    JOIN public.emprestimos e ON e.tenant_id = o.tenant_id AND e.id = o.emprestimo_id
    WHERE o.tenant_id = v_ctx.tenant_id
      AND e.pessoa_id = p_pessoa_id
      AND o.status IN ('aberta', 'vencida_bloqueio')
  ) THEN
    RAISE EXCEPTION 'Pessoa possui operacoes ou ocorrencias pendentes e nao pode ser desativada' USING ERRCODE = '23514';
  END IF;

  UPDATE public.pessoas
  SET situacao_cadastral = 'desativado',
      excluido_em = now(),
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = p_pessoa_id
  RETURNING * INTO v_pessoa;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'pessoas',
    v_pessoa.id,
    'desativar_pessoa',
    'ativo',
    'desativado',
    jsonb_build_object('justificativa', btrim(p_justificativa))
  );

  RETURN jsonb_build_object(
    'id', v_pessoa.id,
    'situacao_cadastral', v_pessoa.situacao_cadastral,
    'excluido_em', v_pessoa.excluido_em,
    'versao', v_pessoa.versao
  );
END;
$$;

-- ============================================================================
-- 6. RPCS DE ITENS / INVENTARIO
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_cadastrar_item(
  p_nome text,
  p_tipo text,
  p_identificador text,
  p_ambiente text DEFAULT NULL,
  p_descricao text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_item RECORD;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(TRUE, TRUE);

  IF p_nome IS NULL OR length(btrim(p_nome)) < 2 THEN
    RAISE EXCEPTION 'Nome do item e obrigatorio' USING ERRCODE = '22023';
  END IF;

  IF p_tipo IS NULL OR p_tipo NOT IN ('chave', 'cabo_hdmi', 'controle_tv', 'outro') THEN
    RAISE EXCEPTION 'Tipo de item invalido' USING ERRCODE = '22023';
  END IF;

  IF p_identificador IS NULL OR length(btrim(p_identificador)) < 2 THEN
    RAISE EXCEPTION 'Identificador unico do item e obrigatorio' USING ERRCODE = '22023';
  END IF;

  IF p_tipo = 'chave' AND (p_ambiente IS NULL OR length(btrim(p_ambiente)) = 0) THEN
    RAISE EXCEPTION 'Ambiente (laboratorio/sala) e obrigatorio para itens do tipo chave' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.itens (
    tenant_id,
    nome,
    tipo,
    identificador,
    ambiente,
    descricao,
    situacao,
    ativo
  ) VALUES (
    v_ctx.tenant_id,
    btrim(p_nome),
    p_tipo,
    upper(btrim(p_identificador)),
    NULLIF(btrim(COALESCE(p_ambiente, '')), ''),
    NULLIF(btrim(COALESCE(p_descricao, '')), ''),
    'disponivel',
    TRUE
  )
  RETURNING * INTO v_item;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'itens',
    v_item.id,
    'cadastrar_item',
    NULL,
    'disponivel',
    jsonb_build_object('identificador', v_item.identificador, 'tipo', v_item.tipo)
  );

  RETURN to_jsonb(v_item);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_alterar_situacao_item(
  p_item_id uuid,
  p_acao text,
  p_versao integer,
  p_justificativa text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_item RECORD;
  v_nova_situacao text;
  v_novo_ativo boolean;
  v_excluido_em timestamptz;
  v_acao_auditoria text;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(TRUE, TRUE);

  SELECT it.* INTO v_item
  FROM public.itens it
  WHERE it.tenant_id = v_ctx.tenant_id
    AND it.id = p_item_id
  FOR UPDATE;

  IF v_item.id IS NULL THEN
    RAISE EXCEPTION 'Item nao encontrado' USING ERRCODE = 'P0002';
  END IF;

  IF p_versao IS NOT NULL AND v_item.versao <> p_versao THEN
    RAISE EXCEPTION 'Conflito de versao no item' USING ERRCODE = '40001';
  END IF;

  v_novo_ativo := v_item.ativo;
  v_excluido_em := v_item.excluido_em;

  IF p_acao = 'manutencao' THEN
    IF v_item.situacao <> 'disponivel' OR EXISTS (
      SELECT 1 FROM public.emprestimo_itens ei
      WHERE ei.item_id = v_item.id AND ei.situacao IN ('reservado', 'retirado', 'faltando')
    ) THEN
      RAISE EXCEPTION 'Apenas itens disponiveis sem reserva ativa podem entrar em manutencao' USING ERRCODE = '23514';
    END IF;
    v_nova_situacao := 'manutencao';
    v_acao_auditoria := 'colocar_manutencao';

  ELSIF p_acao = 'reativar' THEN
    IF v_item.situacao <> 'manutencao' THEN
      RAISE EXCEPTION 'Apenas itens em manutencao podem ser reativados' USING ERRCODE = '23514';
    END IF;
    v_nova_situacao := 'disponivel';
    v_acao_auditoria := 'reativar_manutencao';

  ELSIF p_acao = 'marcar_perdido' THEN
    IF p_justificativa IS NULL OR length(btrim(p_justificativa)) < 5 THEN
      RAISE EXCEPTION 'Justificativa obrigatoria para marcar item como perdido' USING ERRCODE = '22023';
    END IF;
    IF v_item.situacao NOT IN ('disponivel', 'manutencao') THEN
      RAISE EXCEPTION 'Para itens emprestados, utilize o fluxo de ocorrencia e regularizacao de item faltando' USING ERRCODE = '23514';
    END IF;
    v_nova_situacao := 'perdido';
    v_acao_auditoria := 'marcar_perdido';

  ELSIF p_acao = 'inativar' THEN
    IF p_justificativa IS NULL OR length(btrim(p_justificativa)) < 5 THEN
      RAISE EXCEPTION 'Justificativa obrigatoria para inativar item' USING ERRCODE = '22023';
    END IF;
    IF v_item.situacao = 'emprestado' OR EXISTS (
      SELECT 1 FROM public.emprestimo_itens ei
      WHERE ei.item_id = v_item.id AND ei.situacao IN ('reservado', 'retirado', 'faltando')
    ) THEN
      RAISE EXCEPTION 'Item possui reserva ou emprestimo ativo e nao pode ser inativado' USING ERRCODE = '23514';
    END IF;
    v_nova_situacao := 'inativo';
    v_novo_ativo := FALSE;
    v_excluido_em := now();
    v_acao_auditoria := 'inativar_item';
  ELSE
    RAISE EXCEPTION 'Acao de inventario invalida' USING ERRCODE = '22023';
  END IF;

  UPDATE public.itens
  SET situacao = v_nova_situacao,
      ativo = v_novo_ativo,
      excluido_em = v_excluido_em,
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = p_item_id
  RETURNING * INTO v_item;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'itens',
    v_item.id,
    v_acao_auditoria,
    NULL,
    v_nova_situacao,
    jsonb_build_object('identificador', v_item.identificador, 'justificativa', p_justificativa)
  );

  RETURN to_jsonb(v_item);
END;
$$;

-- ============================================================================
-- 7. RPCS TRANSACIONAIS DE EMPRESTIMOS E OCORRENCIAS (DOC 02 §6.1 A §6.7)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_solicitar_emprestimo(
  p_cpf text,
  p_itens_ids uuid[],
  p_slug text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant_id uuid;
  v_perfil_id uuid := NULL;
  v_perfil_funcao text := 'system_job';
  v_cpf text := regexp_replace(COALESCE(p_cpf, ''), '[^0-9]', '', 'g');
  v_pessoa RECORD;
  v_itens_unicos uuid[];
  v_qtd_itens integer;
  v_qtd_encontrados integer;
  v_qtd_chaves integer;
  v_emprestimo_id uuid;
  v_solicitado_em timestamptz;
  v_itens_resp jsonb;
BEGIN
  IF p_slug IS NOT NULL AND length(btrim(p_slug)) > 0 THEN
    SELECT i.id INTO v_tenant_id
    FROM public.instituicoes i
    WHERE i.slug = lower(btrim(p_slug))
      AND i.acesso_operacional = TRUE
      AND i.excluido_em IS NULL;

    IF v_tenant_id IS NULL THEN
      RAISE EXCEPTION 'Instituicao nao encontrada ou sem acesso operacional' USING ERRCODE = 'P0002';
    END IF;
  ELSE
    SELECT ctx.tenant_id, ctx.perfil_id, ctx.funcao
      INTO v_tenant_id, v_perfil_id, v_perfil_funcao
    FROM private.obter_contexto_operador(FALSE, TRUE) ctx;
  END IF;

  IF NOT private.validar_cpf(v_cpf) THEN
    RAISE EXCEPTION 'CPF invalido' USING ERRCODE = '22023';
  END IF;

  IF p_itens_ids IS NULL OR array_length(p_itens_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Selecione ao menos 1 chave para solicitar retirada' USING ERRCODE = '22023';
  END IF;

  SELECT array_agg(DISTINCT u.id) INTO v_itens_unicos
  FROM unnest(p_itens_ids) AS u(id);

  v_qtd_itens := array_length(v_itens_unicos, 1);

  SELECT p.* INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_tenant_id
    AND p.cpf = v_cpf
  FOR SHARE;

  IF v_pessoa.id IS NULL THEN
    RAISE EXCEPTION 'Pessoa nao cadastrada nesta instituicao' USING ERRCODE = 'P0002';
  END IF;

  IF v_pessoa.situacao_cadastral <> 'ativo' THEN
    RAISE EXCEPTION 'Cadastro ainda nao confirmado pela recepcao ou desativado' USING ERRCODE = '23514';
  END IF;

  IF v_pessoa.esta_bloqueada THEN
    RAISE EXCEPTION 'Pessoa possui bloqueio ativo para novas retiradas' USING ERRCODE = '23514';
  END IF;

  -- Trava pessimista nos itens selecionados em ordem deterministica de UUID (evita deadlock)
  PERFORM 1
  FROM public.itens it
  WHERE it.tenant_id = v_tenant_id
    AND it.id = ANY(v_itens_unicos)
  ORDER BY it.id
  FOR UPDATE;

  SELECT
    count(*),
    count(*) FILTER (WHERE it.tipo = 'chave')
  INTO v_qtd_encontrados, v_qtd_chaves
  FROM public.itens it
  WHERE it.tenant_id = v_tenant_id
    AND it.id = ANY(v_itens_unicos)
    AND it.situacao = 'disponivel'
    AND it.ativo = TRUE
    AND it.excluido_em IS NULL;

  IF v_qtd_encontrados <> v_qtd_itens THEN
    RAISE EXCEPTION 'Um ou mais itens selecionados nao estao disponiveis' USING ERRCODE = '23505';
  END IF;

  -- Regra RN030: exatamente 1 chave + 0..N perifericos
  IF v_qtd_chaves <> 1 THEN
    RAISE EXCEPTION 'Cada operacao deve conter exatamente 1 chave de laboratorio (e 0 ou mais perifericos)' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.emprestimo_itens ei
    WHERE ei.item_id = ANY(v_itens_unicos)
      AND ei.situacao IN ('reservado', 'retirado', 'faltando')
  ) THEN
    RAISE EXCEPTION 'Um dos itens selecionados ja esta reservado ou emprestado em outra operacao' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.emprestimos (
    tenant_id,
    pessoa_id,
    situacao,
    solicitado_em
  ) VALUES (
    v_tenant_id,
    v_pessoa.id,
    'aguardando_confirmacao',
    now()
  )
  RETURNING id, solicitado_em INTO v_emprestimo_id, v_solicitado_em;

  INSERT INTO public.emprestimo_itens (
    tenant_id,
    emprestimo_id,
    item_id,
    situacao
  )
  SELECT
    v_tenant_id,
    v_emprestimo_id,
    it.id,
    'reservado'
  FROM public.itens it
  WHERE it.tenant_id = v_tenant_id
    AND it.id = ANY(v_itens_unicos);

  PERFORM private.registrar_auditoria(
    v_tenant_id,
    v_perfil_id,
    NULL,
    v_perfil_funcao,
    'emprestimos',
    v_emprestimo_id,
    'solicitar_retirada',
    NULL,
    'aguardando_confirmacao',
    jsonb_build_object('qtd_itens', v_qtd_itens)
  );

  SELECT jsonb_agg(
    jsonb_build_object(
      'id', ei.id,
      'item_id', it.id,
      'nome', it.nome,
      'tipo', it.tipo,
      'identificador', it.identificador,
      'ambiente', it.ambiente,
      'situacao', ei.situacao,
      'versao', ei.versao
    ) ORDER BY CASE WHEN it.tipo = 'chave' THEN 0 ELSE 1 END, it.nome
  )
  INTO v_itens_resp
  FROM public.emprestimo_itens ei
  JOIN public.itens it ON it.tenant_id = ei.tenant_id AND it.id = ei.item_id
  WHERE ei.tenant_id = v_tenant_id
    AND ei.emprestimo_id = v_emprestimo_id;

  RETURN jsonb_build_object(
    'id', v_emprestimo_id,
    'situacao', 'aguardando_confirmacao',
    'solicitado_em', v_solicitado_em,
    'expira_em', v_solicitado_em + INTERVAL '30 minutes',
    'itens', v_itens_resp,
    'pessoa', jsonb_build_object(
      'id', v_pessoa.id,
      'nome', CASE WHEN p_slug IS NOT NULL THEN private.mascarar_nome_publico(v_pessoa.nome) ELSE v_pessoa.nome END,
      'cpf_mascarado', private.mascarar_cpf(v_pessoa.cpf)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_confirmar_emprestimo(p_emprestimo_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_emp RECORD;
  v_pessoa RECORD;
  v_qtd_indisponiveis integer;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  SELECT e.* INTO v_emp
  FROM public.emprestimos e
  WHERE e.tenant_id = v_ctx.tenant_id
    AND e.id = p_emprestimo_id
  FOR UPDATE;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Operacao de emprestimo nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_emp.situacao <> 'aguardando_confirmacao' THEN
    RAISE EXCEPTION 'Apenas operacoes aguardando confirmacao podem ser confirmadas' USING ERRCODE = '23514';
  END IF;

  SELECT p.* INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_ctx.tenant_id
    AND p.id = v_emp.pessoa_id
  FOR SHARE;

  IF v_pessoa.situacao_cadastral <> 'ativo' OR v_pessoa.esta_bloqueada THEN
    RAISE EXCEPTION 'Pessoa nao esta apta a retirar itens (inativa, pendente ou bloqueada)' USING ERRCODE = '23514';
  END IF;

  PERFORM 1
  FROM public.itens it
  JOIN public.emprestimo_itens ei ON ei.tenant_id = it.tenant_id AND ei.item_id = it.id
  WHERE ei.tenant_id = v_ctx.tenant_id
    AND ei.emprestimo_id = p_emprestimo_id
  ORDER BY it.id
  FOR UPDATE OF it, ei;

  SELECT count(*) INTO v_qtd_indisponiveis
  FROM public.itens it
  JOIN public.emprestimo_itens ei ON ei.tenant_id = it.tenant_id AND ei.item_id = it.id
  WHERE ei.tenant_id = v_ctx.tenant_id
    AND ei.emprestimo_id = p_emprestimo_id
    AND (it.situacao <> 'disponivel' OR it.ativo = FALSE OR ei.situacao <> 'reservado');

  IF v_qtd_indisponiveis > 0 THEN
    RAISE EXCEPTION 'Um ou mais itens da solicitacao nao estao mais disponiveis' USING ERRCODE = '23505';
  END IF;

  UPDATE public.emprestimos
  SET situacao = 'ativo',
      retirado_em = now(),
      atendido_por = v_ctx.perfil_id
  WHERE tenant_id = v_ctx.tenant_id
    AND id = p_emprestimo_id
  RETURNING * INTO v_emp;

  UPDATE public.emprestimo_itens
  SET situacao = 'retirado',
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND emprestimo_id = p_emprestimo_id;

  UPDATE public.itens it
  SET situacao = 'emprestado',
      versao = it.versao + 1
  FROM public.emprestimo_itens ei
  WHERE ei.tenant_id = v_ctx.tenant_id
    AND ei.emprestimo_id = p_emprestimo_id
    AND it.tenant_id = ei.tenant_id
    AND it.id = ei.item_id;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'emprestimos',
    v_emp.id,
    'confirmar_retirada',
    'aguardando_confirmacao',
    'ativo',
    NULL
  );

  RETURN jsonb_build_object(
    'id', v_emp.id,
    'situacao', v_emp.situacao,
    'retirado_em', v_emp.retirado_em,
    'atendido_por', v_emp.atendido_por
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_cancelar_emprestimo(
  p_emprestimo_id uuid,
  p_justificativa text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_emp RECORD;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  IF p_justificativa IS NULL OR length(btrim(p_justificativa)) < 3 THEN
    RAISE EXCEPTION 'Justificativa obrigatoria para cancelar solicitacao' USING ERRCODE = '22023';
  END IF;

  SELECT e.* INTO v_emp
  FROM public.emprestimos e
  WHERE e.tenant_id = v_ctx.tenant_id
    AND e.id = p_emprestimo_id
  FOR UPDATE;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Operacao de emprestimo nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_emp.situacao <> 'aguardando_confirmacao' THEN
    RAISE EXCEPTION 'Somente solicitacoes aguardando confirmacao podem ser canceladas' USING ERRCODE = '23514';
  END IF;

  UPDATE public.emprestimos
  SET situacao = 'cancelado'
  WHERE tenant_id = v_ctx.tenant_id
    AND id = p_emprestimo_id
  RETURNING * INTO v_emp;

  UPDATE public.emprestimo_itens
  SET situacao = 'cancelado',
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND emprestimo_id = p_emprestimo_id;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'emprestimos',
    v_emp.id,
    'cancelar_emprestimo',
    'aguardando_confirmacao',
    'cancelado',
    jsonb_build_object('justificativa', btrim(p_justificativa))
  );

  RETURN jsonb_build_object(
    'id', v_emp.id,
    'situacao', v_emp.situacao
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_marcar_atraso_emprestimo(p_emprestimo_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_emp RECORD;
  v_pessoa RECORD;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  SELECT e.* INTO v_emp
  FROM public.emprestimos e
  WHERE e.tenant_id = v_ctx.tenant_id
    AND e.id = p_emprestimo_id
  FOR UPDATE;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Operacao de emprestimo nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_emp.situacao <> 'ativo' OR v_emp.atraso_marcado_em IS NOT NULL THEN
    RAISE EXCEPTION 'Apenas operacoes ativas ainda sem atraso marcado podem receber marcacao de atraso' USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.emprestimo_itens ei
    WHERE ei.tenant_id = v_ctx.tenant_id
      AND ei.emprestimo_id = p_emprestimo_id
      AND ei.situacao = 'retirado'
  ) THEN
    RAISE EXCEPTION 'Nao ha itens retirados pendentes neste emprestimo' USING ERRCODE = '23514';
  END IF;

  UPDATE public.emprestimos
  SET situacao = 'atraso_marcado',
      atraso_marcado_em = now(),
      atraso_marcado_por = v_ctx.perfil_id,
      prazo_regularizacao_em = now() + INTERVAL '24 hours'
  WHERE tenant_id = v_ctx.tenant_id
    AND id = p_emprestimo_id
  RETURNING * INTO v_emp;

  SELECT p.* INTO v_pessoa
  FROM public.pessoas p
  WHERE p.tenant_id = v_ctx.tenant_id
    AND p.id = v_emp.pessoa_id
  FOR UPDATE;

  -- Incrementa contador historico e bloqueia por atraso sem sobrescrever bloqueio manual (RN021)
  UPDATE public.pessoas
  SET quantidade_atrasos = quantidade_atrasos + 1,
      esta_bloqueada = TRUE,
      motivo_bloqueio = CASE WHEN motivo_bloqueio = 'manual' THEN 'manual' ELSE 'atraso' END,
      bloqueado_por = CASE WHEN motivo_bloqueio = 'manual' THEN bloqueado_por ELSE v_ctx.perfil_id END,
      bloqueado_em = CASE WHEN motivo_bloqueio = 'manual' THEN bloqueado_em ELSE now() END,
      justificativa_bloqueio = CASE
        WHEN motivo_bloqueio = 'manual' THEN justificativa_bloqueio
        ELSE 'Bloqueio automatico por atraso na devolucao'
      END,
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = v_emp.pessoa_id
  RETURNING * INTO v_pessoa;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'emprestimos',
    v_emp.id,
    'marcar_atraso',
    'ativo',
    'atraso_marcado',
    jsonb_build_object('prazo_regularizacao_em', v_emp.prazo_regularizacao_em)
  );

  RETURN jsonb_build_object(
    'id', v_emp.id,
    'situacao', v_emp.situacao,
    'atraso_marcado_em', v_emp.atraso_marcado_em,
    'prazo_regularizacao_em', v_emp.prazo_regularizacao_em,
    'pessoa', jsonb_build_object(
      'id', v_pessoa.id,
      'quantidade_atrasos', v_pessoa.quantidade_atrasos,
      'esta_bloqueada', v_pessoa.esta_bloqueada,
      'motivo_bloqueio', v_pessoa.motivo_bloqueio
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_devolver_itens_emprestimo(
  p_emprestimo_id uuid,
  p_itens jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_emp RECORD;
  v_elem jsonb;
  v_ei_id uuid;
  v_versao_enviada integer;
  v_ei RECORD;
  v_estado_emp_anterior text;
  v_encerrou boolean := FALSE;
  v_desbloqueou boolean := FALSE;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  IF p_itens IS NULL OR jsonb_typeof(p_itens) <> 'array' OR jsonb_array_length(p_itens) = 0 THEN
    RAISE EXCEPTION 'Informe ao menos 1 item para devolucao' USING ERRCODE = '22023';
  END IF;

  SELECT e.* INTO v_emp
  FROM public.emprestimos e
  WHERE e.tenant_id = v_ctx.tenant_id
    AND e.id = p_emprestimo_id
  FOR UPDATE;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Operacao de emprestimo nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_emp.situacao NOT IN ('ativo', 'atraso_marcado') THEN
    RAISE EXCEPTION 'Devolucao permitida apenas para operacoes ativas ou com atraso marcado' USING ERRCODE = '23514';
  END IF;

  v_estado_emp_anterior := v_emp.situacao;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    v_ei_id := (v_elem->>'emprestimo_item_id')::uuid;
    v_versao_enviada := NULLIF(v_elem->>'versao', '')::integer;

    SELECT ei.* INTO v_ei
    FROM public.emprestimo_itens ei
    WHERE ei.tenant_id = v_ctx.tenant_id
      AND ei.emprestimo_id = p_emprestimo_id
      AND ei.id = v_ei_id
    FOR UPDATE;

    IF v_ei.id IS NULL THEN
      RAISE EXCEPTION 'Item do emprestimo nao encontrado' USING ERRCODE = 'P0002';
    END IF;

    IF v_ei.situacao <> 'retirado' THEN
      RAISE EXCEPTION 'Apenas itens em situacao retirado podem receber devolucao direta' USING ERRCODE = '23514';
    END IF;

    IF v_versao_enviada IS NOT NULL AND v_ei.versao <> v_versao_enviada THEN
      RAISE EXCEPTION 'Conflito de versao em item do emprestimo' USING ERRCODE = '40001';
    END IF;

    UPDATE public.emprestimo_itens
    SET situacao = 'devolvido',
        devolvido_em = now(),
        recebido_por = v_ctx.perfil_id,
        versao = versao + 1
    WHERE tenant_id = v_ctx.tenant_id
      AND id = v_ei.id;

    UPDATE public.itens
    SET situacao = 'disponivel',
        versao = versao + 1
    WHERE tenant_id = v_ctx.tenant_id
      AND id = v_ei.item_id;

    PERFORM private.registrar_auditoria(
      v_ctx.tenant_id,
      v_ctx.perfil_id,
      NULL,
      v_ctx.funcao,
      'emprestimo_itens',
      v_ei.id,
      'devolver_item',
      'retirado',
      'devolvido',
      jsonb_build_object('emprestimo_id', p_emprestimo_id, 'item_id', v_ei.item_id)
    );
  END LOOP;

  -- Verifica encerramento automatico da operacao (RN036)
  IF NOT EXISTS (
    SELECT 1
    FROM public.emprestimo_itens ei
    WHERE ei.tenant_id = v_ctx.tenant_id
      AND ei.emprestimo_id = p_emprestimo_id
      AND ei.situacao NOT IN ('devolvido', 'regularizado')
  ) THEN
    UPDATE public.emprestimos
    SET situacao = 'devolvido',
        devolvido_em = now()
    WHERE tenant_id = v_ctx.tenant_id
      AND id = p_emprestimo_id
    RETURNING * INTO v_emp;

    v_encerrou := TRUE;

    PERFORM private.registrar_auditoria(
      v_ctx.tenant_id,
      v_ctx.perfil_id,
      NULL,
      v_ctx.funcao,
      'emprestimos',
      v_emp.id,
      'encerrar_emprestimo',
      v_estado_emp_anterior,
      'devolvido',
      NULL
    );

    v_desbloqueou := private.verificar_desbloqueio_automatico(v_ctx.tenant_id, v_emp.pessoa_id);
  END IF;

  RETURN jsonb_build_object(
    'id', v_emp.id,
    'situacao', v_emp.situacao,
    'devolvido_em', v_emp.devolvido_em,
    'operacao_encerrada', v_encerrou,
    'pessoa_desbloqueada_automaticamente', v_desbloqueou
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_marcar_item_faltando(
  p_emprestimo_id uuid,
  p_emprestimo_item_id uuid,
  p_observacao text,
  p_versao integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_emp RECORD;
  v_ei RECORD;
  v_ocorrencia RECORD;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  SELECT e.* INTO v_emp
  FROM public.emprestimos e
  WHERE e.tenant_id = v_ctx.tenant_id
    AND e.id = p_emprestimo_id
  FOR UPDATE;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Operacao de emprestimo nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_emp.situacao NOT IN ('ativo', 'atraso_marcado') THEN
    RAISE EXCEPTION 'Item faltando so pode ser registrado em operacoes ativas ou em atraso' USING ERRCODE = '23514';
  END IF;

  SELECT ei.* INTO v_ei
  FROM public.emprestimo_itens ei
  WHERE ei.tenant_id = v_ctx.tenant_id
    AND ei.emprestimo_id = p_emprestimo_id
    AND ei.id = p_emprestimo_item_id
  FOR UPDATE;

  IF v_ei.id IS NULL THEN
    RAISE EXCEPTION 'Item da operacao nao encontrado' USING ERRCODE = 'P0002';
  END IF;

  IF v_ei.situacao <> 'retirado' THEN
    RAISE EXCEPTION 'Apenas itens em situacao retirado podem ser marcados como faltando' USING ERRCODE = '23514';
  END IF;

  IF p_versao IS NOT NULL AND v_ei.versao <> p_versao THEN
    RAISE EXCEPTION 'Conflito de versao no item da operacao' USING ERRCODE = '40001';
  END IF;

  UPDATE public.emprestimo_itens
  SET situacao = 'faltando',
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = v_ei.id
  RETURNING * INTO v_ei;

  INSERT INTO public.ocorrencias_item_faltando (
    tenant_id,
    emprestimo_item_id,
    emprestimo_id,
    item_id,
    registrado_por,
    registrado_em,
    prazo_regularizacao_em,
    status,
    observacao
  ) VALUES (
    v_ctx.tenant_id,
    v_ei.id,
    v_emp.id,
    v_ei.item_id,
    v_ctx.perfil_id,
    now(),
    now() + INTERVAL '24 hours',
    'aberta',
    NULLIF(btrim(COALESCE(p_observacao, '')), '')
  )
  RETURNING * INTO v_ocorrencia;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'ocorrencias_item_faltando',
    v_ocorrencia.id,
    'registrar_item_faltando',
    'retirado',
    'faltando',
    jsonb_build_object(
      'emprestimo_id', v_emp.id,
      'item_id', v_ei.item_id,
      'prazo_regularizacao_em', v_ocorrencia.prazo_regularizacao_em
    )
  );

  RETURN jsonb_build_object(
    'ocorrencia', to_jsonb(v_ocorrencia),
    'emprestimo_item', jsonb_build_object(
      'id', v_ei.id,
      'situacao', v_ei.situacao,
      'versao', v_ei.versao
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_regularizar_item_faltando(
  p_emprestimo_id uuid,
  p_emprestimo_item_id uuid,
  p_tipo text,
  p_justificativa text,
  p_explicacao_pessoa text DEFAULT NULL,
  p_versao integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_emp RECORD;
  v_oc RECORD;
  v_status_anterior text;
  v_estado_emp_anterior text;
  v_nova_situacao_item text;
  v_encerrou boolean := FALSE;
  v_desbloqueou boolean := FALSE;
BEGIN
  -- Ambos recepcionista e administrador podem regularizar os 3 tipos (PEND003)
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, TRUE);

  IF p_tipo IS NULL OR p_tipo NOT IN ('devolvido', 'explicacao_aceita', 'ressarcido') THEN
    RAISE EXCEPTION 'Tipo de regularizacao invalido' USING ERRCODE = '22023';
  END IF;

  IF p_justificativa IS NULL OR length(btrim(p_justificativa)) < 5 THEN
    RAISE EXCEPTION 'Justificativa da regularizacao e obrigatoria (minimo 5 caracteres)' USING ERRCODE = '22023';
  END IF;

  IF p_tipo = 'explicacao_aceita' AND (p_explicacao_pessoa IS NULL OR length(btrim(p_explicacao_pessoa)) < 5) THEN
    RAISE EXCEPTION 'Explicacao apresentada pela pessoa e obrigatoria para explicacao_aceita' USING ERRCODE = '22023';
  END IF;

  SELECT e.* INTO v_emp
  FROM public.emprestimos e
  WHERE e.tenant_id = v_ctx.tenant_id
    AND e.id = p_emprestimo_id
  FOR UPDATE;

  IF v_emp.id IS NULL THEN
    RAISE EXCEPTION 'Operacao de emprestimo nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  v_estado_emp_anterior := v_emp.situacao;

  SELECT o.* INTO v_oc
  FROM public.ocorrencias_item_faltando o
  WHERE o.tenant_id = v_ctx.tenant_id
    AND o.emprestimo_id = p_emprestimo_id
    AND o.emprestimo_item_id = p_emprestimo_item_id
  FOR UPDATE;

  IF v_oc.id IS NULL THEN
    RAISE EXCEPTION 'Ocorrencia de item faltando nao encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_oc.status NOT IN ('aberta', 'vencida_bloqueio') THEN
    RAISE EXCEPTION 'Esta ocorrencia ja foi regularizada' USING ERRCODE = '23514';
  END IF;

  IF p_versao IS NOT NULL AND v_oc.versao <> p_versao THEN
    RAISE EXCEPTION 'Conflito de versao na ocorrencia' USING ERRCODE = '40001';
  END IF;

  v_status_anterior := v_oc.status;

  UPDATE public.ocorrencias_item_faltando
  SET status = 'regularizada',
      regularizado_por = v_ctx.perfil_id,
      regularizado_em = now(),
      tipo_regularizacao = p_tipo,
      justificativa_regularizacao = btrim(p_justificativa),
      explicacao_pessoa = CASE WHEN p_explicacao_pessoa IS NOT NULL THEN btrim(p_explicacao_pessoa) ELSE explicacao_pessoa END,
      explicacao_em = CASE WHEN p_explicacao_pessoa IS NOT NULL THEN now() ELSE explicacao_em END,
      aceite_por = CASE WHEN p_tipo = 'explicacao_aceita' THEN v_ctx.perfil_id ELSE aceite_por END,
      aceite_em = CASE WHEN p_tipo = 'explicacao_aceita' THEN now() ELSE aceite_em END,
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = v_oc.id
  RETURNING * INTO v_oc;

  -- PEND004: devolvido -> item disponivel; explicacao_aceita/ressarcido -> item perdido
  v_nova_situacao_item := CASE WHEN p_tipo = 'devolvido' THEN 'disponivel' ELSE 'perdido' END;

  UPDATE public.emprestimo_itens
  SET situacao = 'regularizado',
      devolvido_em = CASE WHEN p_tipo = 'devolvido' THEN now() ELSE devolvido_em END,
      regularizado_em = now(),
      recebido_por = v_ctx.perfil_id,
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = p_emprestimo_item_id;

  UPDATE public.itens
  SET situacao = v_nova_situacao_item,
      versao = versao + 1
  WHERE tenant_id = v_ctx.tenant_id
    AND id = v_oc.item_id;

  PERFORM private.registrar_auditoria(
    v_ctx.tenant_id,
    v_ctx.perfil_id,
    NULL,
    v_ctx.funcao,
    'ocorrencias_item_faltando',
    v_oc.id,
    'regularizar_item_faltando',
    v_status_anterior,
    'regularizada',
    jsonb_build_object(
      'tipo_regularizacao', p_tipo,
      'item_situacao_final', v_nova_situacao_item
    )
  );

  -- Verifica encerramento do emprestimo (RN036)
  IF NOT EXISTS (
    SELECT 1
    FROM public.emprestimo_itens ei
    WHERE ei.tenant_id = v_ctx.tenant_id
      AND ei.emprestimo_id = p_emprestimo_id
      AND ei.situacao NOT IN ('devolvido', 'regularizado')
  ) THEN
    UPDATE public.emprestimos
    SET situacao = 'devolvido',
        devolvido_em = now()
    WHERE tenant_id = v_ctx.tenant_id
      AND id = p_emprestimo_id
    RETURNING * INTO v_emp;

    v_encerrou := TRUE;

    PERFORM private.registrar_auditoria(
      v_ctx.tenant_id,
      v_ctx.perfil_id,
      NULL,
      v_ctx.funcao,
      'emprestimos',
      v_emp.id,
      'encerrar_emprestimo',
      v_estado_emp_anterior,
      'devolvido',
      jsonb_build_object('via', 'regularizacao_item_faltando')
    );
  END IF;

  -- Reavalia desbloqueio automatico sempre na regularizacao (RN039)
  v_desbloqueou := private.verificar_desbloqueio_automatico(v_ctx.tenant_id, v_emp.pessoa_id);

  RETURN jsonb_build_object(
    'ocorrencia', to_jsonb(v_oc),
    'item_situacao', v_nova_situacao_item,
    'emprestimo_situacao', v_emp.situacao,
    'operacao_encerrada', v_encerrou,
    'pessoa_desbloqueada_automaticamente', v_desbloqueou
  );
END;
$$;

-- ============================================================================
-- 8. RPC DE DASHBOARD E ONBOARDING DE INSTITUICAO
-- ============================================================================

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
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_slug text := lower(btrim(COALESCE(p_slug, '')));
  v_doc text := regexp_replace(COALESCE(p_documento, ''), '[^0-9]', '', 'g');
  v_inst RECORD;
  v_perfil_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria para criar instituicao' USING ERRCODE = '28000';
  END IF;

  IF EXISTS (SELECT 1 FROM public.perfis p WHERE p.usuario_auth_id = v_uid AND p.excluido_em IS NULL) THEN
    RAISE EXCEPTION 'Este usuario ja esta vinculado a uma instituicao' USING ERRCODE = '23505';
  END IF;

  IF p_nome IS NULL OR length(btrim(p_nome)) < 3 THEN
    RAISE EXCEPTION 'Nome da instituicao deve ter ao menos 3 caracteres' USING ERRCODE = '22023';
  END IF;

  IF v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR v_slug IN ('v1', 'api', 'login', 'dashboard', 'admin', 'emprestimos', 'pessoas', 'itens', 'auditoria') THEN
    RAISE EXCEPTION 'Slug invalido ou reservado pelo sistema' USING ERRCODE = '22023';
  END IF;

  IF length(v_doc) NOT IN (11, 14) THEN
    RAISE EXCEPTION 'Documento institucional deve conter 11 (CPF) ou 14 (CNPJ) digitos' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.instituicoes (
    nome,
    slug,
    documento,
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
    NULLIF(btrim(COALESCE(p_cidade, '')), ''),
    NULLIF(upper(btrim(COALESCE(p_uf, ''))), ''),
    COALESCE(NULLIF(btrim(p_timezone), ''), 'America/Sao_Paulo'),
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
    jsonb_build_object('slug', v_inst.slug)
  );

  RETURN to_jsonb(v_inst);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_dashboard_resumo()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx RECORD;
  v_disp integer;
  v_emp integer;
  v_manut integer;
  v_perd integer;
  v_op_ativo integer;
  v_op_atraso integer;
  v_op_aguard integer;
  v_bloq integer;
BEGIN
  SELECT * INTO v_ctx FROM private.obter_contexto_operador(FALSE, FALSE);

  SELECT
    count(*) FILTER (WHERE situacao = 'disponivel' AND ativo = TRUE),
    count(*) FILTER (WHERE situacao = 'emprestado'),
    count(*) FILTER (WHERE situacao = 'manutencao'),
    count(*) FILTER (WHERE situacao = 'perdido')
  INTO v_disp, v_emp, v_manut, v_perd
  FROM public.itens
  WHERE tenant_id = v_ctx.tenant_id
    AND excluido_em IS NULL;

  SELECT
    count(*) FILTER (WHERE situacao = 'ativo'),
    count(*) FILTER (WHERE situacao = 'atraso_marcado'),
    count(*) FILTER (WHERE situacao = 'aguardando_confirmacao')
  INTO v_op_ativo, v_op_atraso, v_op_aguard
  FROM public.emprestimos
  WHERE tenant_id = v_ctx.tenant_id;

  SELECT count(*) INTO v_bloq
  FROM public.pessoas
  WHERE tenant_id = v_ctx.tenant_id
    AND esta_bloqueada = TRUE
    AND situacao_cadastral <> 'desativado';

  RETURN jsonb_build_object(
    'itens_disponiveis', COALESCE(v_disp, 0),
    'itens_emprestados', COALESCE(v_emp, 0),
    'itens_manutencao', COALESCE(v_manut, 0),
    'itens_perdidos', COALESCE(v_perd, 0),
    'operacoes_ativo', COALESCE(v_op_ativo, 0),
    'operacoes_atraso_marcado', COALESCE(v_op_atraso, 0),
    'operacoes_aguardando_confirmacao', COALESCE(v_op_aguard, 0),
    'pessoas_bloqueadas', COALESCE(v_bloq, 0),
    'atualizado_em', now()
  );
END;
$$;

-- ============================================================================
-- 9. FUNCOES DE JOBS AGENDADOS (SCHEMA PRIVATE - DOC 02 §6.5, §6.8, §6.9, §6.10)
-- ============================================================================

CREATE OR REPLACE FUNCTION private.job_expirar_reservas()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_emp RECORD;
  v_total integer := 0;
BEGIN
  FOR v_emp IN
    SELECT e.id, e.tenant_id
    FROM public.emprestimos e
    WHERE e.situacao = 'aguardando_confirmacao'
      AND e.solicitado_em < now() - INTERVAL '30 minutes'
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.emprestimos
    SET situacao = 'cancelado'
    WHERE tenant_id = v_emp.tenant_id
      AND id = v_emp.id;

    UPDATE public.emprestimo_itens
    SET situacao = 'cancelado',
        versao = versao + 1
    WHERE tenant_id = v_emp.tenant_id
      AND emprestimo_id = v_emp.id;

    PERFORM private.registrar_auditoria(
      v_emp.tenant_id,
      NULL,
      NULL,
      'system_job',
      'emprestimos',
      v_emp.id,
      'expirar_reserva',
      'aguardando_confirmacao',
      'cancelado',
      jsonb_build_object('ttl_minutos', 30)
    );

    v_total := v_total + 1;
  END LOOP;

  RETURN v_total;
END;
$$;

CREATE OR REPLACE FUNCTION private.job_verificar_prazos_faltando_e_atrasos()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_oc RECORD;
  v_emp RECORD;
  v_total integer := 0;
BEGIN
  -- 1. Vencimento de 24h em ocorrencias de item faltando
  FOR v_oc IN
    SELECT o.id, o.tenant_id, o.emprestimo_id, e.pessoa_id
    FROM public.ocorrencias_item_faltando o
    JOIN public.emprestimos e ON e.tenant_id = o.tenant_id AND e.id = o.emprestimo_id
    WHERE o.status = 'aberta'
      AND o.prazo_regularizacao_em < now()
    FOR UPDATE OF o SKIP LOCKED
  LOOP
    UPDATE public.ocorrencias_item_faltando
    SET status = 'vencida_bloqueio',
        versao = versao + 1
    WHERE tenant_id = v_oc.tenant_id
      AND id = v_oc.id;

    -- Bloqueia pessoa apenas se ainda nao estiver bloqueada (preserva manual/atraso - Doc 02 §6.5)
    UPDATE public.pessoas
    SET esta_bloqueada = TRUE,
        motivo_bloqueio = 'item_faltando',
        bloqueado_por = NULL,
        bloqueado_em = now(),
        justificativa_bloqueio = 'Bloqueio automatico por prazo de 24h vencido em item faltando',
        versao = versao + 1
    WHERE tenant_id = v_oc.tenant_id
      AND id = v_oc.pessoa_id
      AND esta_bloqueada = FALSE;

    PERFORM private.registrar_auditoria(
      v_oc.tenant_id,
      NULL,
      NULL,
      'system_job',
      'ocorrencias_item_faltando',
      v_oc.id,
      'vencer_prazo_faltando',
      'aberta',
      'vencida_bloqueio',
      NULL
    );

    v_total := v_total + 1;
  END LOOP;

  -- 2. Escalonamento de alerta de atraso > 24h
  FOR v_emp IN
    SELECT e.id, e.tenant_id
    FROM public.emprestimos e
    WHERE e.situacao = 'atraso_marcado'
      AND e.prazo_regularizacao_em < now()
      AND NOT EXISTS (
        SELECT 1
        FROM public.registros_auditoria ra
        WHERE ra.tenant_id = e.tenant_id
          AND ra.entidade = 'emprestimos'
          AND ra.entidade_id = e.id
          AND ra.acao = 'escalonar_atraso_24h'
      )
  LOOP
    PERFORM private.registrar_auditoria(
      v_emp.tenant_id,
      NULL,
      NULL,
      'system_job',
      'emprestimos',
      v_emp.id,
      'escalonar_atraso_24h',
      'atraso_marcado',
      'atraso_marcado',
      NULL
    );
  END LOOP;

  RETURN v_total;
END;
$$;

CREATE OR REPLACE FUNCTION private.job_expirar_testes()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inst RECORD;
  v_total integer := 0;
BEGIN
  FOR v_inst IN
    SELECT i.id
    FROM public.instituicoes i
    WHERE i.situacao_assinatura = 'em_teste'
      AND i.isento = FALSE
      AND i.excluido_em IS NULL
      AND i.prazo_teste_expira_em IS NOT NULL
      AND i.prazo_teste_expira_em < now()
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.instituicoes
    SET situacao_assinatura = 'suspensa',
        estado_instituicao = 'suspensa'
    WHERE id = v_inst.id;

    PERFORM private.registrar_auditoria(
      v_inst.id,
      NULL,
      NULL,
      'system_job',
      'instituicoes',
      v_inst.id,
      'expirar_teste',
      'em_teste',
      'suspensa',
      NULL
    );

    v_total := v_total + 1;
  END LOOP;

  RETURN v_total;
END;
$$;

CREATE OR REPLACE FUNCTION private.job_limpar_chaves_idempotencia()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_removidas integer;
BEGIN
  DELETE FROM public.chaves_idempotencia
  WHERE expira_em < now();

  GET DIAGNOSTICS v_removidas = ROW_COUNT;
  RETURN v_removidas;
END;
$$;

CREATE OR REPLACE FUNCTION private.job_anonimizar_pessoas_retencao()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_p RECORD;
  v_total integer := 0;
BEGIN
  FOR v_p IN
    SELECT p.id, p.tenant_id
    FROM public.pessoas p
    WHERE p.situacao_cadastral = 'desativado'
      AND p.excluido_em IS NOT NULL
      AND p.excluido_em < now() - INTERVAL '5 years'
      AND p.cpf IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.emprestimos e
        WHERE e.tenant_id = p.tenant_id
          AND e.pessoa_id = p.id
          AND e.situacao IN ('aguardando_confirmacao', 'ativo', 'atraso_marcado')
      )
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.pessoas
    SET cpf = NULL,
        nome = 'ANONIMIZADO',
        versao = versao + 1
    WHERE tenant_id = v_p.tenant_id
      AND id = v_p.id;

    PERFORM private.registrar_auditoria(
      v_p.tenant_id,
      NULL,
      NULL,
      'system_job',
      'pessoas',
      v_p.id,
      'anonimizar_pessoa_lgpd',
      'desativado',
      'anonimizado',
      jsonb_build_object('motivo', 'retencao_5_anos_concluida')
    );

    v_total := v_total + 1;
  END LOOP;

  RETURN v_total;
END;
$$;
