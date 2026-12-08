import { type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import {
  executarComIdempotencia,
  extrairVersaoConcorrencia,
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
    return respostaErro(400, 'bad_request', 'JSON inválido', 'Corpo malformado.', instancia);
  }

  const supabase = await criarClienteSupabaseServidor();
  const versao = extrairVersaoConcorrencia(request, body);

  return executarComIdempotencia({
    supabase,
    request,
    corpoTexto,
    entidade: 'itens',
    acao: 'marcar_perdido',
    handler: async () => {
      const { data, error } = await supabase.rpc('rpc_alterar_situacao_item', {
        p_item_id: id,
        p_acao: 'marcar_perdido',
        p_versao: versao,
        p_justificativa: String(body.justificativa ?? ''),
      });

      if (error) {
        const resp = mapearErroSupabase(error, instancia);
        return { status: resp.status, body: await resp.json() };
      }
      return { status: 200, body: data, entidadeId: id };
    },
  });
}
