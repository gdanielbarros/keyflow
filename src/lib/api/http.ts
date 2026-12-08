import { createHash, randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ProblemaRfc7807 {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  errors?: Array<{ field?: string; code: string; message: string }>;
  request_id: string;
}

export function respostaErro(
  status: number,
  codigoTipo: string,
  titulo: string,
  detalhe: string,
  instancia: string,
  erros?: Array<{ field?: string; code: string; message: string }>
) {
  const payload: ProblemaRfc7807 = {
    type: `https://api.keyflow.app/errors/${codigoTipo}`,
    title: titulo,
    status,
    detail: detalhe,
    instance: instancia,
    ...(erros ? { errors: erros } : {}),
    request_id: `req_${randomUUID().slice(0, 12)}`,
  };
  return NextResponse.json(payload, { status });
}

export function mapearErroSupabase(
  erro: { code?: string; message?: string; details?: string } | null | undefined,
  instancia: string
) {
  const codigo = erro?.code ?? '';
  const mensagem = erro?.message ?? 'Erro inesperado ao processar operação.';

  if (codigo === '28000' || codigo === 'PGRST301') {
    return respostaErro(401, 'unauthorized', 'Não autenticado', mensagem, instancia);
  }
  if (codigo === '42501') {
    return respostaErro(403, 'forbidden', 'Acesso negado', mensagem, instancia);
  }
  if (codigo === 'P0002' || codigo === 'PGRST116') {
    return respostaErro(404, 'not_found', 'Recurso não encontrado', mensagem, instancia);
  }
  if (codigo === '23505' || codigo === '40001' || codigo === '23514') {
    return respostaErro(409, 'conflict', 'Conflito de estado ou concorrência', mensagem, instancia);
  }
  if (codigo === '22023' || codigo === '22P02') {
    return respostaErro(422, 'validation_error', 'Erro de validação', mensagem, instancia);
  }

  return respostaErro(500, 'internal_error', 'Erro interno do servidor', mensagem, instancia);
}

const REGEX_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function extrairIdempotencyKey(request: NextRequest): string | null {
  const chave = request.headers.get('idempotency-key')?.trim() ?? '';
  return REGEX_UUID.test(chave) ? chave : null;
}

export function extrairVersaoConcorrencia(
  request: NextRequest,
  body?: Record<string, unknown> | null
): number | null {
  const ifMatch = request.headers.get('if-match')?.replace(/"/g, '').trim();
  if (ifMatch && /^\d+$/.test(ifMatch)) {
    return Number(ifMatch);
  }
  if (body && typeof body.versao === 'number' && Number.isInteger(body.versao)) {
    return body.versao;
  }
  if (body && typeof body.versao === 'string' && /^\d+$/.test(body.versao)) {
    return Number(body.versao);
  }
  return null;
}

export function calcularHashRequisicao(
  metodo: string,
  caminho: string,
  corpoTexto: string
): string {
  return createHash('sha256')
    .update(`${metodo.toUpperCase()}:${caminho}:${corpoTexto}`)
    .digest('hex');
}

export async function executarComIdempotencia(params: {
  supabase: SupabaseClient;
  request: NextRequest;
  corpoTexto: string;
  entidade: string;
  acao: string;
  slugPublico?: string | null;
  handler: () => Promise<{ status: number; body: unknown; entidadeId?: string | null }>;
}): Promise<NextResponse> {
  const instancia = params.request.nextUrl.pathname;
  const chave = extrairIdempotencyKey(params.request);
  if (!chave) {
    return respostaErro(
      400,
      'bad_request',
      'Header Idempotency-Key ausente ou inválido',
      'Informe um UUID válido no header Idempotency-Key em todas as mutações.',
      instancia
    );
  }

  const hash = calcularHashRequisicao(
    params.request.method,
    instancia,
    params.corpoTexto
  );

  const { data: inicio, error: erroInicio } = await params.supabase.rpc(
    'rpc_idempotencia_iniciar',
    {
      p_chave: chave,
      p_request_hash: hash,
      p_entidade: params.entidade,
      p_acao: params.acao,
      p_slug: params.slugPublico ?? null,
    }
  );

  if (erroInicio) {
    return mapearErroSupabase(erroInicio, instancia);
  }

  if (!inicio?.novo) {
    if (inicio?.conflito_hash) {
      return respostaErro(
        409,
        'conflict',
        'Conflito de Idempotency-Key',
        'A mesma Idempotency-Key já foi utilizada com outro payload.',
        instancia
      );
    }
    if (inicio?.em_andamento) {
      return respostaErro(
        409,
        'conflict',
        'Requisição em processamento',
        'Já existe uma requisição concorrente em andamento com esta Idempotency-Key.',
        instancia
      );
    }
    return NextResponse.json(inicio.response_body, {
      status: inicio.response_status ?? 200,
      headers: { 'X-Idempotent-Replay': 'true' },
    });
  }

  const resultado = await params.handler();

  await params.supabase.rpc('rpc_idempotencia_finalizar', {
    p_chave: chave,
    p_response_status: resultado.status,
    p_response_body: resultado.body,
    p_entidade_id: resultado.entidadeId ?? null,
    p_slug: params.slugPublico ?? null,
  });

  return NextResponse.json(resultado.body, { status: resultado.status });
}

export function extrairPaginacao(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get('page') ?? '1') || 1);
  const perPage = Math.min(100, Math.max(1, Number(sp.get('per_page') ?? '20') || 20));
  const from = (page - 1) * perPage;
  const to = from + perPage - 1;
  return { page, perPage, from, to };
}
