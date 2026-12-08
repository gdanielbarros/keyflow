-- 016_criar_jobs_pg_cron.sql
-- Agendamento dos jobs automaticos do KeyFlow no pg_cron (Doc 02 §6.5, §6.8, §6.9, §6.10)

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    PERFORM cron.schedule(
      'keyflow_expirar_reservas_10min',
      '*/10 * * * *',
      'SELECT private.job_expirar_reservas();'
    );

    PERFORM cron.schedule(
      'keyflow_verificar_prazos_1h',
      '5 * * * *',
      'SELECT private.job_verificar_prazos_faltando_e_atrasos();'
    );

    PERFORM cron.schedule(
      'keyflow_expirar_testes_diario',
      '15 3 * * *',
      'SELECT private.job_expirar_testes();'
    );

    PERFORM cron.schedule(
      'keyflow_limpar_idempotencia_diario',
      '30 3 * * *',
      'SELECT private.job_limpar_chaves_idempotencia();'
    );

    PERFORM cron.schedule(
      'keyflow_anonimizar_lgpd_diario',
      '0 4 * * *',
      'SELECT private.job_anonimizar_pessoas_retencao();'
    );
  END IF;
END;
$$;
