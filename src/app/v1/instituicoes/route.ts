import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import { mapearErroSupabase, respostaErro } from '@/lib/api/http';

export async function POST(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return respostaErro(400, 'bad_request', 'JSON inválido', 'Corpo da requisição malformado.', instancia);
  }

  const { data, error } = await supabase.rpc('rpc_criar_instituicao_onboarding', {
    p_nome: String(body.nome ?? ''),
    p_slug: String(body.slug ?? ''),
    p_documento: String(body.documento ?? ''),
    p_nome_operador: String(body.nome_operador ?? 'Administrador'),
    p_cidade: body.cidade ? String(body.cidade) : null,
    p_uf: body.uf ? String(body.uf) : null,
    p_timezone: body.timezone ? String(body.timezone) : 'America/Sao_Paulo',
  });

  if (error) {
    return mapearErroSupabase(error, instancia);
  }

  return NextResponse.json(data, { status: 201 });
}
