import { type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import { executarComIdempotencia, mapearErroSupabase } from '@/lib/api/http';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const instancia = request.nextUrl.pathname;
  const corpoTexto = await request.text();
  const supabase = await criarClienteSupabaseServidor();

  return executarComIdempotencia({
    supabase,
    request,
    corpoTexto,
    entidade: 'emprestimos',
    acao: 'confirmar_retirada',
    handler: async () => {
      const { data, error } = await supabase.rpc('rpc_confirmar_emprestimo', {
        p_emprestimo_id: id,
      });

      if (error) {
        const resp = mapearErroSupabase(error, instancia);
        return { status: resp.status, body: await resp.json() };
      }
      return { status: 200, body: data, entidadeId: id };
    },
  });
}
