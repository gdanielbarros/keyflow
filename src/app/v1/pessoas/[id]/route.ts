import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import { mapearErroSupabase } from '@/lib/api/http';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();

  const { data, error } = await supabase.rpc('rpc_obter_detalhe_pessoa', {
    p_pessoa_id: id,
  });

  if (error) {
    return mapearErroSupabase(error, instancia);
  }

  return NextResponse.json(data, { status: 200 });
}
