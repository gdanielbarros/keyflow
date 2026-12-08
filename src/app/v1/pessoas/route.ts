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
  const sp = request.nextUrl.searchParams;

  // Regra LGPD (Doc 04 §2.7): proibido enviar CPF em query string
  if (sp.has('filter[cpf]') || sp.has('cpf')) {
    return respostaErro(
      400,
      'bad_request',
      'Filtro de CPF em URL não permitido (LGPD)',
      'Utilize POST /v1/pessoas/buscar para localizar pessoas por CPF sem expor PII na URL.',
      instancia
    );
  }

  const supabase = await criarClienteSupabaseServidor();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    return respostaErro(401, 'unauthorized', 'Não autenticado', 'Autenticação obrigatória.', instancia);
  }

  const { page, perPage, from, to } = extrairPaginacao(request);
  const situacao = sp.get('filter[situacao_cadastral]');
  const bloqueada = sp.get('filter[esta_bloqueada]');
  const nome = sp.get('filter[nome]');

  let query = supabase
    .from('pessoas')
    .select(
      'id, nome, cpf_mascarado, situacao_cadastral, quantidade_atrasos, esta_bloqueada, motivo_bloqueio, bloqueado_em, confirmado_em, versao, criado_em, atualizado_em',
      { count: 'exact' }
    )
    .order('criado_em', { ascending: false })
    .range(from, to);

  if (situacao) query = query.eq('situacao_cadastral', situacao);
  if (bloqueada === 'true') query = query.eq('esta_bloqueada', true);
  if (bloqueada === 'false') query = query.eq('esta_bloqueada', false);
  if (nome && nome.trim()) query = query.ilike('nome', `%${nome.trim()}%`);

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
    return respostaErro(400, 'bad_request', 'JSON inválido', 'Corpo da requisição malformado.', instancia);
  }

  const supabase = await criarClienteSupabaseServidor();

  return executarComIdempotencia({
    supabase,
    request,
    corpoTexto,
    entidade: 'pessoas',
    acao: slugPublico ? 'auto_cadastro_publico' : 'cadastrar_pessoa',
    slugPublico,
    handler: async () => {
      if (slugPublico) {
        const { data, error } = await supabase.rpc(
          'rpc_publico_identificar_ou_cadastrar_pessoa',
          {
            p_slug: slugPublico,
            p_cpf: String(body.cpf ?? ''),
            p_nome: body.nome ? String(body.nome) : null,
            p_termo_aceito: Boolean(body.termo_aceito),
            p_termo_versao: body.termo_versao ? String(body.termo_versao) : '1.0',
          }
        );

        if (error) {
          const resp = mapearErroSupabase(error, instancia);
          return { status: resp.status, body: await resp.json() };
        }

        const criadoAgora = Boolean(data?.criado_agora);
        const { criado_agora: _ignorado, ...payloadSanitizado } = data ?? {};
        return {
          status: criadoAgora ? 201 : 200,
          body: payloadSanitizado,
          entidadeId: payloadSanitizado?.id ?? null,
        };
      }

      const { data, error } = await supabase.rpc('rpc_cadastrar_pessoa_operador', {
        p_cpf: String(body.cpf ?? ''),
        p_nome: String(body.nome ?? ''),
      });

      if (error) {
        const resp = mapearErroSupabase(error, instancia);
        return { status: resp.status, body: await resp.json() };
      }

      return { status: 201, body: data, entidadeId: data?.id ?? null };
    },
  });
}
