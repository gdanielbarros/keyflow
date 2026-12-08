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
  context: { params: Promise<{ id: string; emprestimoItemId: string }> }
) {
  const { id, emprestimoItemId } = await context.params;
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
    entidade: 'ocorrencias_item_faltando',
    acao: 'regularizar_item_faltando',
    handler: async () => {
      const { data, error } = await supabase.rpc('rpc_regularizar_item_faltando', {
        p_emprestimo_id: id,
        p_emprestimo_item_id: emprestimoItemId,
        p_tipo: String(body.tipo ?? ''),
        p_justificativa: String(body.justificativa ?? ''),
        p_explicacao_pessoa: body.explicacao_pessoa ? String(body.explicacao_pessoa) : null,
        p_versao: versao,
      });

      if (error) {
        const resp = mapearErroSupabase(error, instancia);
        return { status: resp.status, body: await resp.json() };
      }
      return { status: 200, body: data, entidadeId: emprestimoItemId };
    },
  });
}
