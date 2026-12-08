-- 012_criar_chaves_estrangeiras.sql
-- Chaves estrangeiras compostas multi-tenant (Doc 02 §4 e §5.1)

ALTER TABLE public.pessoas
  ADD CONSTRAINT fk_pessoas_criado_por
    FOREIGN KEY (tenant_id, criado_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_pessoas_confirmado_por
    FOREIGN KEY (tenant_id, confirmado_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_pessoas_bloqueado_por
    FOREIGN KEY (tenant_id, bloqueado_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_pessoas_desbloqueado_por
    FOREIGN KEY (tenant_id, desbloqueado_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT;

ALTER TABLE public.emprestimos
  ADD CONSTRAINT fk_emprestimos_pessoa
    FOREIGN KEY (tenant_id, pessoa_id) REFERENCES public.pessoas(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_emprestimos_atendido_por
    FOREIGN KEY (tenant_id, atendido_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_emprestimos_atraso_marcado_por
    FOREIGN KEY (tenant_id, atraso_marcado_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT;

ALTER TABLE public.emprestimo_itens
  ADD CONSTRAINT fk_emprestimo_itens_emprestimo
    FOREIGN KEY (tenant_id, emprestimo_id) REFERENCES public.emprestimos(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_emprestimo_itens_item
    FOREIGN KEY (tenant_id, item_id) REFERENCES public.itens(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_emprestimo_itens_recebido_por
    FOREIGN KEY (tenant_id, recebido_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT;

ALTER TABLE public.ocorrencias_item_faltando
  ADD CONSTRAINT fk_ocorrencias_emprestimo_item
    FOREIGN KEY (tenant_id, emprestimo_item_id) REFERENCES public.emprestimo_itens(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_ocorrencias_emprestimo
    FOREIGN KEY (tenant_id, emprestimo_id) REFERENCES public.emprestimos(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_ocorrencias_item
    FOREIGN KEY (tenant_id, item_id) REFERENCES public.itens(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_ocorrencias_registrado_por
    FOREIGN KEY (tenant_id, registrado_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_ocorrencias_regularizado_por
    FOREIGN KEY (tenant_id, regularizado_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_ocorrencias_aceite_por
    FOREIGN KEY (tenant_id, aceite_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT;

ALTER TABLE public.relatorios_gerados
  ADD CONSTRAINT fk_relatorios_gerado_por
    FOREIGN KEY (tenant_id, gerado_por) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT;

ALTER TABLE public.registros_auditoria
  ADD CONSTRAINT fk_auditoria_perfil
    FOREIGN KEY (tenant_id, perfil_id) REFERENCES public.perfis(tenant_id, id) ON DELETE RESTRICT;
