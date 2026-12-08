import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import { mapearErroSupabase } from '@/lib/api/http';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();

  const { data, error } = await supabase.rpc('rpc_publico_catalogo_instituicao', {
    p_slug: slug,
  });

  if (error) {
    return mapearErroSupabase(error, instancia);
  }

  return NextResponse.json(data, { status: 200 });
}
