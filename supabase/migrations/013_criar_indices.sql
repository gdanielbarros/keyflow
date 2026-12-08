-- 013_criar_indices.sql
-- Indices parciais, compostos e textuais (Doc 02 §8)

-- instituicoes
CREATE UNIQUE INDEX uq_instituicoes_documento_ativo
  ON public.instituicoes (documento)
  WHERE excluido_em IS NULL;

CREATE INDEX idx_instituicoes_assinatura_estado
  ON public.instituicoes (situacao_assinatura, estado_instituicao);

-- perfis
CREATE INDEX idx_perfis_tenant_funcao
  ON public.perfis (tenant_id, funcao);

-- pessoas
CREATE UNIQUE INDEX uq_pessoas_tenant_cpf
  ON public.pessoas (tenant_id, cpf)
  WHERE cpf IS NOT NULL;

CREATE INDEX idx_pessoas_tenant_bloqueio_situacao
  ON public.pessoas (tenant_id, esta_bloqueada, situacao_cadastral);

CREATE INDEX idx_pessoas_tenant_atrasos
  ON public.pessoas (tenant_id, quantidade_atrasos DESC);

CREATE INDEX idx_pessoas_nome_trgm
  ON public.pessoas USING GIN (nome extensions.gin_trgm_ops);

-- itens
CREATE UNIQUE INDEX uq_itens_tenant_identificador_ativo
  ON public.itens (tenant_id, identificador)
  WHERE excluido_em IS NULL AND situacao <> 'inativo';

CREATE INDEX idx_itens_tenant_situacao
  ON public.itens (tenant_id, situacao);

CREATE INDEX idx_itens_tenant_tipo
  ON public.itens (tenant_id, tipo);

CREATE INDEX idx_itens_tenant_ambiente
  ON public.itens (tenant_id, ambiente);

CREATE INDEX idx_itens_tenant_situacao_tipo
  ON public.itens (tenant_id, situacao, tipo);

-- emprestimos
CREATE INDEX idx_emprestimos_tenant_situacao
  ON public.emprestimos (tenant_id, situacao);

CREATE INDEX idx_emprestimos_tenant_pessoa
  ON public.emprestimos (tenant_id, pessoa_id);

CREATE INDEX idx_emprestimos_tenant_atraso_em
  ON public.emprestimos (tenant_id, atraso_marcado_em);

CREATE INDEX idx_emprestimos_tenant_solicitado_em
  ON public.emprestimos (tenant_id, solicitado_em DESC);

CREATE INDEX idx_emprestimos_tenant_pessoa_situacao
  ON public.emprestimos (tenant_id, pessoa_id, situacao);

-- emprestimo_itens (inclui indice anti-double-booking)
CREATE INDEX idx_emprestimo_itens_emprestimo
  ON public.emprestimo_itens (emprestimo_id);

CREATE UNIQUE INDEX uq_item_emprestado_ativo
  ON public.emprestimo_itens (item_id)
  WHERE situacao IN ('reservado', 'retirado', 'faltando');

CREATE INDEX idx_emprestimo_itens_tenant_item_situacao
  ON public.emprestimo_itens (tenant_id, item_id, situacao);

-- ocorrencias_item_faltando
CREATE INDEX idx_ocorrencias_tenant_status
  ON public.ocorrencias_item_faltando (tenant_id, status);

CREATE INDEX idx_ocorrencias_tenant_prazo
  ON public.ocorrencias_item_faltando (tenant_id, prazo_regularizacao_em);

CREATE INDEX idx_ocorrencias_tenant_item_status
  ON public.ocorrencias_item_faltando (tenant_id, item_id, status);

CREATE INDEX idx_ocorrencias_tenant_emprestimo
  ON public.ocorrencias_item_faltando (tenant_id, emprestimo_id);

-- registros_auditoria
CREATE INDEX idx_auditoria_tenant_entidade
  ON public.registros_auditoria (tenant_id, entidade, entidade_id);

CREATE INDEX idx_auditoria_tenant_perfil_em
  ON public.registros_auditoria (tenant_id, perfil_id, registrado_em DESC);

CREATE INDEX idx_auditoria_super_admin_em
  ON public.registros_auditoria (super_admin_id, registrado_em DESC)
  WHERE super_admin_id IS NOT NULL;

CREATE INDEX idx_auditoria_tenant_acao_em
  ON public.registros_auditoria (tenant_id, acao, registrado_em);

CREATE INDEX idx_auditoria_registrado_em
  ON public.registros_auditoria (registrado_em DESC);

-- relatorios_gerados
CREATE INDEX idx_relatorios_tenant_periodo
  ON public.relatorios_gerados (tenant_id, ano_referencia, mes_referencia);

CREATE INDEX idx_relatorios_tenant_status
  ON public.relatorios_gerados (tenant_id, status);

-- chaves_idempotencia
CREATE INDEX idx_idempotencia_tenant_entidade_acao
  ON public.chaves_idempotencia (tenant_id, entidade, entidade_id, acao);

CREATE INDEX idx_idempotencia_expira_em
  ON public.chaves_idempotencia (expira_em);
