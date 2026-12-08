-- supabase/seed_demo.sql
-- Dados ficticios para demonstracao academica do MVP KeyFlow (ZERO dados pessoais reais - 00-AGENTS.md §6)

DO $$
DECLARE
  v_admin_auth_id uuid := '11111111-1111-4111-8111-111111111101';
  v_recep_auth_id uuid := '11111111-1111-4111-8111-111111111102';
  v_tenant_id uuid := '22222222-2222-4222-8222-222222222201';
  v_admin_perfil_id uuid := '33333333-3333-4333-8333-333333333301';
  v_recep_perfil_id uuid := '33333333-3333-4333-8333-333333333302';

  v_pessoa_lucas uuid := '44444444-4444-4444-8444-444444444401';
  v_pessoa_beatriz uuid := '44444444-4444-4444-8444-444444444402';
  v_pessoa_rafael uuid := '44444444-4444-4444-8444-444444444403';
  v_pessoa_camila uuid := '44444444-4444-4444-8444-444444444404';
  v_pessoa_thiago uuid := '44444444-4444-4444-8444-444444444405';

  v_item_ch_inf1 uuid := '55555555-5555-4555-8555-555555555501';
  v_item_ch_inf2 uuid := '55555555-5555-4555-8555-555555555502';
  v_item_ch_eng1 uuid := '55555555-5555-4555-8555-555555555503';
  v_item_ch_red1 uuid := '55555555-5555-4555-8555-555555555504';
  v_item_ch_aud1 uuid := '55555555-5555-4555-8555-555555555505';
  v_item_hdmi1 uuid := '55555555-5555-4555-8555-555555555506';
  v_item_hdmi2 uuid := '55555555-5555-4555-8555-555555555507';
  v_item_ctrl_tv uuid := '55555555-5555-4555-8555-555555555508';
  v_item_ctrl_proj uuid := '55555555-5555-4555-8555-555555555509';
  v_item_adap uuid := '55555555-5555-4555-8555-555555555510';

  v_emp_aguard uuid := '66666666-6666-4666-8666-666666666601';
  v_emp_ativo uuid := '66666666-6666-4666-8666-666666666602';
  v_emp_atraso uuid := '66666666-6666-4666-8666-666666666603';
BEGIN
  IF EXISTS (SELECT 1 FROM public.instituicoes WHERE slug = 'upe-caruaru') THEN
    RETURN;
  END IF;

  -- 1. Usuarios ficticios no Supabase Auth (senha: KeyFlow@2026)
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token,
    raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at,
    is_sso_user, is_anonymous
  ) VALUES
  (
    '00000000-0000-0000-0000-000000000000', v_admin_auth_id, 'authenticated', 'authenticated',
    'admin@keyflow.demo', extensions.crypt('KeyFlow@2026', extensions.gen_salt('bf', 10)), now(),
    '', '', '', '', '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"nome":"Prof. Carlos Mendes"}'::jsonb,
    FALSE, now(), now(), FALSE, FALSE
  ),
  (
    '00000000-0000-0000-0000-000000000000', v_recep_auth_id, 'authenticated', 'authenticated',
    'recepcao@keyflow.demo', extensions.crypt('KeyFlow@2026', extensions.gen_salt('bf', 10)), now(),
    '', '', '', '', '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"nome":"Marina Costa"}'::jsonb,
    FALSE, now(), now(), FALSE, FALSE
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  ) VALUES
  (
    gen_random_uuid(), v_admin_auth_id, v_admin_auth_id::text,
    jsonb_build_object('sub', v_admin_auth_id::text, 'email', 'admin@keyflow.demo', 'email_verified', true),
    'email', now(), now(), now()
  ),
  (
    gen_random_uuid(), v_recep_auth_id, v_recep_auth_id::text,
    jsonb_build_object('sub', v_recep_auth_id::text, 'email', 'recepcao@keyflow.demo', 'email_verified', true),
    'email', now(), now(), now()
  )
  ON CONFLICT DO NOTHING;

  -- 2. Instituicao Demo
  INSERT INTO public.instituicoes (
    id, nome, slug, documento, cep, logradouro, numero, bairro, cidade, uf,
    tipo_plano, situacao_assinatura, estado_instituicao, isento, motivo_isencao, timezone
  ) VALUES (
    v_tenant_id, 'UPE Campus Caruaru (Demo)', 'upe-caruaru', '11022597000191',
    '55014900', 'Rodovia BR 104, Km 62', 'S/N', 'Nova Caruaru', 'Caruaru', 'PE',
    'profissional', 'ativa', 'ativa', TRUE, 'Ambiente academico de demonstracao Engenharia de Software',
    'America/Sao_Paulo'
  );

  -- 3. Perfis Operacionais
  INSERT INTO public.perfis (id, usuario_auth_id, tenant_id, nome, funcao, ativo) VALUES
    (v_admin_perfil_id, v_admin_auth_id, v_tenant_id, 'Prof. Carlos Mendes (Admin)', 'administrador', TRUE),
    (v_recep_perfil_id, v_recep_auth_id, v_tenant_id, 'Marina Costa (Recepção)', 'recepcionista', TRUE);

  -- 4. Pessoas Ficticias (CPFs matematicamente validos para testes)
  INSERT INTO public.pessoas (
    id, tenant_id, cpf, nome, situacao_cadastral, quantidade_atrasos,
    esta_bloqueada, motivo_bloqueio, bloqueado_por, bloqueado_em, justificativa_bloqueio,
    confirmado_por, confirmado_em, termo_aceito_em, termo_versao, criado_por
  ) VALUES
    (v_pessoa_lucas, v_tenant_id, '52998224725', 'Lucas Almeida Ferreira', 'ativo', 0,
     FALSE, NULL, NULL, NULL, NULL, v_recep_perfil_id, now() - INTERVAL '10 days', now() - INTERVAL '10 days', '1.0', NULL),
    (v_pessoa_beatriz, v_tenant_id, '15350946056', 'Beatriz Oliveira Rocha', 'pendente', 0,
     FALSE, NULL, NULL, NULL, NULL, NULL, NULL, now() - INTERVAL '15 minutes', '1.0', NULL),
    (v_pessoa_rafael, v_tenant_id, '39053344705', 'Rafael Souza Lima', 'ativo', 0,
     FALSE, NULL, NULL, NULL, NULL, v_recep_perfil_id, now() - INTERVAL '5 days', now() - INTERVAL '5 days', '1.0', NULL),
    (v_pessoa_camila, v_tenant_id, '71428793860', 'Camila Martins Barbosa', 'ativo', 0,
     FALSE, NULL, NULL, NULL, NULL, v_admin_perfil_id, now() - INTERVAL '8 days', NULL, NULL, v_admin_perfil_id),
    (v_pessoa_thiago, v_tenant_id, '28625587887', 'Thiago Nascimento Gomes', 'ativo', 1,
     TRUE, 'atraso', v_recep_perfil_id, now() - INTERVAL '2 hours', 'Bloqueio automatico por atraso na devolucao',
     v_recep_perfil_id, now() - INTERVAL '12 days', now() - INTERVAL '12 days', '1.0', NULL);

  -- 5. Inventario de Chaves e Perifericos
  INSERT INTO public.itens (id, tenant_id, nome, tipo, identificador, ambiente, descricao, situacao, ativo) VALUES
    (v_item_ch_inf1, v_tenant_id, 'Chave Lab Informática 01', 'chave', 'CH-LAB-INF-01', 'Lab Informática 01', '40 computadores Dell', 'disponivel', TRUE),
    (v_item_ch_inf2, v_tenant_id, 'Chave Lab Informática 02', 'chave', 'CH-LAB-INF-02', 'Lab Informática 02', 'Bancada de desenvolvimento', 'disponivel', TRUE),
    (v_item_ch_eng1, v_tenant_id, 'Chave Lab Engenharia de Software', 'chave', 'CH-LAB-ENG-01', 'Lab Eng. Software', 'Sala de projetos e reuniões', 'disponivel', TRUE),
    (v_item_ch_red1, v_tenant_id, 'Chave Lab Redes e Infra', 'chave', 'CH-LAB-RED-01', 'Lab Redes 01', 'Racks Cisco e servidores', 'emprestado', TRUE),
    (v_item_ch_aud1, v_tenant_id, 'Chave Mini-Auditório Bloco B', 'chave', 'CH-AUD-B01', 'Mini-Auditório Bloco B', 'Capacidade 80 lugares', 'emprestado', TRUE),
    (v_item_hdmi1, v_tenant_id, 'Cabo HDMI 3m Blindado #01', 'cabo_hdmi', 'HDMI-001', 'Recepção Bloco A', 'Cabo 4K trançado', 'disponivel', TRUE),
    (v_item_hdmi2, v_tenant_id, 'Cabo HDMI 2m #02', 'cabo_hdmi', 'HDMI-002', 'Recepção Bloco A', 'Uso geral projetores', 'emprestado', TRUE),
    (v_item_ctrl_tv, v_tenant_id, 'Controle Smart TV LG #01', 'controle_tv', 'CTRL-TV-01', 'Lab Eng. Software', 'Acompanha pilhas AAA', 'disponivel', TRUE),
    (v_item_ctrl_proj, v_tenant_id, 'Controle Projetor Epson #01', 'controle_tv', 'CTRL-PROJ-01', 'Mini-Auditório Bloco B', 'Laser pointer integrado', 'emprestado', TRUE),
    (v_item_adap, v_tenant_id, 'Adaptador USB-C para HDMI #01', 'outro', 'ADAP-USBC-01', 'Recepção Bloco A', 'Em revisão de mau contato', 'manutencao', TRUE);

  -- 6. Emprestimos em 3 estados operacionais distintos para demonstracao imediata
  -- A) Aguardando confirmacao (Rafael reservou Chave Lab Eng. Software + Controle Smart TV)
  INSERT INTO public.emprestimos (id, tenant_id, pessoa_id, situacao, solicitado_em)
  VALUES (v_emp_aguard, v_tenant_id, v_pessoa_rafael, 'aguardando_confirmacao', now() - INTERVAL '4 minutes');

  INSERT INTO public.emprestimo_itens (tenant_id, emprestimo_id, item_id, situacao) VALUES
    (v_tenant_id, v_emp_aguard, v_item_ch_eng1, 'reservado'),
    (v_tenant_id, v_emp_aguard, v_item_ctrl_tv, 'reservado');

  -- B) Ativo em andamento (Camila retirou Chave Lab Redes + Cabo HDMI #02)
  INSERT INTO public.emprestimos (id, tenant_id, pessoa_id, atendido_por, situacao, solicitado_em, retirado_em)
  VALUES (v_emp_ativo, v_tenant_id, v_pessoa_camila, v_recep_perfil_id, 'ativo', now() - INTERVAL '95 minutes', now() - INTERVAL '90 minutes');

  INSERT INTO public.emprestimo_itens (tenant_id, emprestimo_id, item_id, situacao, versao) VALUES
    (v_tenant_id, v_emp_ativo, v_item_ch_red1, 'retirado', 2),
    (v_tenant_id, v_emp_ativo, v_item_hdmi2, 'retirado', 2);

  -- C) Atraso marcado (Thiago com Chave Mini-Auditorio + Controle Projetor -> bloqueado por atraso!)
  INSERT INTO public.emprestimos (
    id, tenant_id, pessoa_id, atendido_por, situacao, solicitado_em, retirado_em,
    atraso_marcado_em, prazo_regularizacao_em, atraso_marcado_por
  ) VALUES (
    v_emp_atraso, v_tenant_id, v_pessoa_thiago, v_recep_perfil_id, 'atraso_marcado',
    now() - INTERVAL '6 hours', now() - INTERVAL '5 hours 50 minutes',
    now() - INTERVAL '2 hours', now() + INTERVAL '22 hours', v_recep_perfil_id
  );

  INSERT INTO public.emprestimo_itens (tenant_id, emprestimo_id, item_id, situacao, versao) VALUES
    (v_tenant_id, v_emp_atraso, v_item_ch_aud1, 'retirado', 2),
    (v_tenant_id, v_emp_atraso, v_item_ctrl_proj, 'retirado', 2);

  -- 7. Eventos iniciais na trilha de auditoria
  PERFORM private.registrar_auditoria(v_tenant_id, v_admin_perfil_id, NULL, 'administrador', 'instituicoes', v_tenant_id, 'cadastrar_instituicao', NULL, 'ativa', '{"slug":"upe-caruaru"}'::jsonb);
  PERFORM private.registrar_auditoria(v_tenant_id, v_recep_perfil_id, NULL, 'recepcionista', 'emprestimos', v_emp_ativo, 'confirmar_retirada', 'aguardando_confirmacao', 'ativo', NULL);
  PERFORM private.registrar_auditoria(v_tenant_id, v_recep_perfil_id, NULL, 'recepcionista', 'emprestimos', v_emp_atraso, 'marcar_atraso', 'ativo', 'atraso_marcado', NULL);
END;
$$;
