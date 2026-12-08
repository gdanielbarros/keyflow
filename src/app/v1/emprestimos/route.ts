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
  const situacao = sp.get('filter[situacao]');
  const pessoaId = sp.get('filter[pessoa_id]');

  let query = supabase
    .from('emprestimos')
    .select(
      `
      id,
      situacao,
      solicitado_em,
      retirado_em,
      atraso_marcado_em,
      prazo_regularizacao_em,
      devolvido_em,
      pessoa:pessoas!fk_emprestimos_pessoa(id, nome, cpf_mascarado, esta_bloqueada, motivo_bloqueio),
      emprestimo_itens!fk_emprestimo_itens_emprestimo(
        id,
        situacao,
        versao,
        devolvido_em,
        regularizado_em,
        item:itens!fk_emprestimo_itens_item(id, nome, tipo, identificador, ambiente)
      )
      `,
      { count: 'exact' }
    )
    .order('solicitado_em', { ascending: false })
    .range(from, to);

  if (situacao) query = query.eq('situacao', situacao);
  if (pessoaId) query = query.eq('pessoa_id', pessoaId);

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
  const slugPublico = request.headers.get('x-institution-slug')?.trim() || null;
  const corpoTexto = await request.text();

  let body: Record<string, unknown>;
  try {
    body = corpoTexto ? JSON.parse(corpoTexto) : {};
  } catch {
    return respostaErro(400, 'bad_request', 'JSON inválido', 'Corpo malformado.', instancia);
  }

  const listaBruta = Array.isArray(body.itens) ? body.itens : [];
  const itensIds = listaBruta
    .map((x) => {
      if (typeof x === 'string') return x;
      if (x && typeof x === 'object' && 'item_id' in x) return String((x as { item_id: unknown }).item_id);
      return '';
    })
    .filter(Boolean);

  const supabase = await criarClienteSupabaseServidor();

  return executarComIdempotencia({
    supabase,
    request,
    corpoTexto,
    entidade: 'emprestimos',
    acao: 'solicitar_retirada',
    slugPublico,
    handler: async () => {
      const { data, error } = await supabase.rpc('rpc_solicitar_emprestimo', {
        p_cpf: String(body.pessoa_cpf ?? body.cpf ?? ''),
        p_itens_ids: itensIds,
        p_slug: slugPublico,
      });

      if (error) {
        const resp = mapearErroSupabase(error, instancia);
        return { status: resp.status, body: await resp.json() };
      }

      return { status: 201, body: data, entidadeId: data?.id ?? null };
    },
  });
}
