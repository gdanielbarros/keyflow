import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import { respostaErro } from '@/lib/api/http';

export async function GET(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (!userId) {
    return respostaErro(
      401,
      'unauthorized',
      'Não autenticado',
      'Faça login para consultar o perfil do operador.',
      instancia
    );
  }

  const { data: perfil, error } = await supabase
    .from('perfis')
    .select(
      'id, nome, funcao, ativo, tenant_id, instituicao:instituicoes(id, nome, slug, timezone, situacao_assinatura, estado_instituicao, acesso_operacional)'
    )
    .eq('usuario_auth_id', userId)
    .eq('ativo', true)
    .is('excluido_em', null)
    .maybeSingle();

  if (error) {
    return respostaErro(500, 'internal_error', 'Erro ao consultar perfil', error.message, instancia);
  }

  if (!perfil) {
    return respostaErro(
      404,
      'not_found',
      'Perfil não vinculado',
      'Usuário autenticado ainda não possui vínculo operacional ativo com uma instituição.',
      instancia
    );
  }

  return NextResponse.json(perfil, { status: 200 });
}
