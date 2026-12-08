import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import {
  executarComIdempotencia,
  extrairPaginacao,
  mapearErroSupabase,
  respostaErro,
} from '@/lib/api/http';

export async function GET(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    return respostaErro(401, 'unauthorized', 'Não autenticado', 'Autenticação obrigatória.', instancia);
  }

  const { page, perPage, from, to } = extrairPaginacao(request);
  const sp = request.nextUrl.searchParams;
  const tipo = sp.get('filter[tipo]');
  const situacao = sp.get('filter[situacao]');
  const busca = sp.get('filter[busca]');

  let query = supabase
    .from('itens')
    .select(
      'id, nome, tipo, identificador, ambiente, descricao, situacao, versao, ativo, criado_em, atualizado_em',
      { count: 'exact' }
    )
    .is('excluido_em', null)
    .order('tipo', { ascending: true })
    .order('nome', { ascending: true })
    .range(from, to);

  if (tipo) query = query.eq('tipo', tipo);
  if (situacao) query = query.eq('situacao', situacao);
  if (busca && busca.trim()) {
    const termo = busca.trim().replace(/[,%]/g, '');
    query = query.or(`nome.ilike.%${termo}%,identificador.ilike.%${termo}%,ambiente.ilike.%${termo}%`);
  }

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

export async function POST(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  const corpoTexto = await request.text();

  let body: Record<string, unknown>;
  try {
    body = corpoTexto ? JSON.parse(corpoTexto) : {};
  } catch {
    return respostaErro(400, 'bad_request', 'JSON inválido', 'Corpo malformado.', instancia);
  }

  const supabase = await criarClienteSupabaseServidor();

  return executarComIdempotencia({
    supabase,
    request,
    corpoTexto,
    entidade: 'itens',
    acao: 'cadastrar_item',
    handler: async () => {
      const { data, error } = await supabase.rpc('rpc_cadastrar_item', {
        p_nome: String(body.nome ?? ''),
        p_tipo: String(body.tipo ?? ''),
        p_identificador: String(body.identificador ?? ''),
        p_ambiente: body.ambiente ? String(body.ambiente) : null,
        p_descricao: body.descricao ? String(body.descricao) : null,
      });

      if (error) {
        const resp = mapearErroSupabase(error, instancia);
        return { status: resp.status, body: await resp.json() };
      }

      return { status: 201, body: data, entidadeId: data?.id ?? null };
    },
  });
}
