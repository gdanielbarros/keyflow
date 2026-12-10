import { type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import {
  executarComIdempotencia,
  mapearErroSupabase,
  respostaErro,
} from '@/lib/api/http';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const instancia = request.nextUrl.pathname;
  const corpoTexto = await request.text();

  let body: Record<string, unknown>;
  try {
    body = corpoTexto ? JSON.parse(corpoTexto) : {};
  } catch {
    return respostaErro(
      400,
      'bad_request',
      'JSON inválido',
      'Corpo da requisição malformado.',
      instancia
    );
  }

  const tipoPlano = String(body.tipo_plano ?? 'profissional').trim();
  if (tipoPlano !== 'profissional') {
    return respostaErro(
      422,
      'validation_error',
      'Plano inválido',
      'Informe tipo_plano = "profissional" para ativar a assinatura da instituição.',
      instancia,
      [{ field: 'tipo_plano', code: 'invalid_plan', message: 'Esperado: profissional.' }]
    );
  }

  const supabase = await criarClienteSupabaseServidor();

  return executarComIdempotencia({
    supabase,
    request,
    corpoTexto,
    entidade: 'instituicoes',
    acao: 'ativar_plano',
    handler: async () => {
      const { data, error } = await supabase.rpc('rpc_ativar_plano_instituicao', {
        p_instituicao_id: id,
        p_tipo_plano: tipoPlano,
      });

      if (error?.code === 'PGRST202') {
        const resp = respostaErro(
          503,
          'service_unavailable',
          'Migration pendente no banco',
          'A função transacional rpc_ativar_plano_instituicao ainda não foi aplicada no Supabase (017_configuracoes_perfil_onboarding.sql).',
          instancia
        );
        return { status: resp.status, body: await resp.json() };
      }

      if (error) {
        const resp = mapearErroSupabase(error, instancia);
        return { status: resp.status, body: await resp.json() };
      }

      return { status: 200, body: data, entidadeId: id };
    },
  });
}
