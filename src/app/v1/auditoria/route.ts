import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import { extrairPaginacao, mapearErroSupabase, respostaErro } from '@/lib/api/http';

export async function GET(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();
  const { data: claimsData } = await supabase.auth.getClaims();

  if (!claimsData?.claims?.sub) {
    return respostaErro(401, 'unauthorized', 'Não autenticado', 'Autenticação obrigatória.', instancia);
  }

  const { page, perPage, from, to } = extrairPaginacao(request);
  const sp = request.nextUrl.searchParams;
  const entidade = sp.get('filter[entidade]');
  const acao = sp.get('filter[acao]');

  let query = supabase
    .from('registros_auditoria')
    .select(
      'id, tenant_id, perfil_id, super_admin_id, perfil_funcao, entidade, entidade_id, acao, estado_anterior, estado_novo, detalhes, registrado_em, perfil:perfis(nome, funcao)',
      { count: 'exact' }
    )
    .order('registrado_em', { ascending: false })
    .range(from, to);

  if (entidade) query = query.eq('entidade', entidade);
  if (acao) query = query.eq('acao', acao);

  const { data, count, error } = await query;
  if (error) {
    return mapearErroSupabase(error, instancia);
  }

  const total = count ?? 0;
  return NextResponse.json(
    {
      data: data ?? [],
      meta: {
        page,
        per_page: perPage,
        total,
        total_pages: Math.max(1, Math.ceil(total / perPage)),
      },
    },
    { status: 200 }
  );
}
