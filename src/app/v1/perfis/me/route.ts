import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import {
  executarComIdempotencia,
  mapearErroSupabase,
  respostaErro,
} from '@/lib/api/http';

export async function GET(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  const emailToken =
    typeof claimsData?.claims?.email === 'string' ? claimsData.claims.email : null;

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
      `
      id,
      nome,
      funcao,
      ativo,
      tenant_id,
      criado_em,
      instituicao:instituicoes(
        id,
        nome,
        slug,
        timezone,
        tipo_plano,
        situacao_assinatura,
        estado_instituicao,
        acesso_operacional,
        isento,
        isento_ate,
        prazo_teste_expira_em
      )
      `
    )
    .eq('usuario_auth_id', userId)
    .eq('ativo', true)
    .is('excluido_em', null)
    .maybeSingle();

  if (error) {
    return respostaErro(
      500,
      'internal_error',
      'Erro ao consultar perfil',
      error.message,
      instancia
    );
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

  return NextResponse.json({ ...perfil, email: emailToken }, { status: 200 });
}

export async function PATCH(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  const corpoTexto = await request.text();

  let body: Record<string, unknown>;
  try {
    body = corpoTexto ? JSON.parse(corpoTexto) : {};
  } catch {
    return respostaErro(
      400,
      'bad_request',
      'JSON inválido',
      'Corpo da requisição malformado.',
      instancia
    );
  }

  const nome = String(body.nome ?? '').trim();
  if (nome.length < 3 || nome.length > 200) {
    return respostaErro(
      422,
      'validation_error',
      'Nome inválido',
      'O nome de exibição deve conter entre 3 e 200 caracteres.',
      instancia,
      [{ field: 'nome', code: 'invalid_length', message: 'Informe entre 3 e 200 caracteres.' }]
    );
  }

  const supabase = await criarClienteSupabaseServidor();

  return executarComIdempotencia({
    supabase,
    request,
    corpoTexto,
    entidade: 'perfis',
    acao: 'atualizar_perfil_proprio',
    handler: async () => {
      const { data, error } = await supabase.rpc('rpc_atualizar_meu_perfil', {
        p_nome: nome,
      });

      if (error?.code === 'PGRST202') {
        const { data: claimsData } = await supabase.auth.getClaims();
        const userId = claimsData?.claims?.sub;
        if (!userId) {
          const resp = respostaErro(401, 'unauthorized', 'Não autenticado', 'Faça login.', instancia);
          return { status: resp.status, body: await resp.json() };
        }

        const { data: atualizado, error: erroUpdate } = await supabase
          .from('perfis')
          .update({ nome })
          .eq('usuario_auth_id', userId)
          .eq('ativo', true)
          .is('excluido_em', null)
          .select('id, nome, funcao, ativo, tenant_id, criado_em, atualizado_em')
          .maybeSingle();

        if (erroUpdate || !atualizado) {
          const resp = mapearErroSupabase(erroUpdate, instancia);
          return { status: resp.status, body: await resp.json() };
        }

        return { status: 200, body: atualizado, entidadeId: atualizado.id };
      }

      if (error) {
        const resp = mapearErroSupabase(error, instancia);
        return { status: resp.status, body: await resp.json() };
      }

      return {
        status: 200,
        body: data,
        entidadeId: typeof data?.id === 'string' ? data.id : null,
      };
    },
  });
}
