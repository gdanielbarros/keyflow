import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import { mapearErroSupabase, respostaErro } from '@/lib/api/http';

export async function POST(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return respostaErro(400, 'bad_request', 'JSON inválido', 'Corpo da requisição malformado.', instancia);
  }

  const supabase = await criarClienteSupabaseServidor();
  const { data, error } = await supabase.rpc('rpc_buscar_pessoa_por_cpf', {
    p_cpf: String(body.cpf ?? ''),
  });

  if (error) {
    return mapearErroSupabase(error, instancia);
  }

  return NextResponse.json(data, { status: 200 });
}
