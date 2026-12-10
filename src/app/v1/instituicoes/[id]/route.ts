import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import {
  executarComIdempotencia,
  mapearErroSupabase,
  respostaErro,
} from '@/lib/api/http';
import {
  normalizarCep,
  validarPatchInstituicao,
} from '@/lib/dominio/instituicao';

const COLUNAS_INSTITUICAO = `
  id,
  nome,
  slug,
  documento,
  cep,
  logradouro,
  numero,
  complemento,
  bairro,
  cidade,
  uf,
  tipo_plano,
  situacao_assinatura,
  estado_instituicao,
  acesso_operacional,
  isento,
  isento_ate,
  motivo_isencao,
  prazo_teste_expira_em,
  timezone,
  criado_em,
  atualizado_em
`;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (!userId) {
    return respostaErro(
      401,
      'unauthorized',
      'Não autenticado',
      'Faça login para consultar os dados da instituição.',
      instancia
    );
  }

  const { data: perfil, error: erroPerfil } = await supabase
    .from('perfis')
    .select('id, tenant_id, funcao')
    .eq('usuario_auth_id', userId)
    .eq('ativo', true)
    .is('excluido_em', null)
    .maybeSingle();

  if (erroPerfil) {
    return mapearErroSupabase(erroPerfil, instancia);
  }

  if (!perfil) {
    return respostaErro(
      403,
      'forbidden',
      'Acesso negado',
      'Perfil operacional não encontrado ou inativo.',
      instancia
    );
  }

  if (perfil.tenant_id !== id) {
    return respostaErro(
      403,
      'forbidden',
      'Isolamento multi-tenant',
      'Você só pode consultar os dados da instituição vinculada ao seu perfil.',
      instancia
    );
  }

  const { data: instituicao, error } = await supabase
    .from('instituicoes')
    .select(COLUNAS_INSTITUICAO)
    .eq('id', id)
    .is('excluido_em', null)
    .maybeSingle();

  if (error) {
    return mapearErroSupabase(error, instancia);
  }

  if (!instituicao) {
    return respostaErro(
      404,
      'not_found',
      'Instituição não encontrada',
      'Instituição não localizada.',
      instancia
    );
  }

  return NextResponse.json(instituicao, { status: 200 });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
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

  const validacao = validarPatchInstituicao(body);
  if (!validacao.valido) {
    return respostaErro(
      422,
      'validation_error',
      'Dados cadastrais inválidos',
      validacao.erro ?? 'Verifique os campos enviados.',
      instancia
    );
  }

  const camposSanitizados: Record<string, unknown> = {};
  if ('nome' in body) camposSanitizados.nome = String(body.nome ?? '').trim();
  if ('cep' in body) {
    const cep = normalizarCep(String(body.cep ?? ''));
    camposSanitizados.cep = cep || null;
  }
  if ('logradouro' in body) {
    camposSanitizados.logradouro = String(body.logradouro ?? '').trim() || null;
  }
  if ('numero' in body) {
    camposSanitizados.numero = String(body.numero ?? '').trim() || null;
  }
  if ('complemento' in body) {
    camposSanitizados.complemento = String(body.complemento ?? '').trim() || null;
  }
  if ('bairro' in body) {
    camposSanitizados.bairro = String(body.bairro ?? '').trim() || null;
  }
  if ('cidade' in body) {
    camposSanitizados.cidade = String(body.cidade ?? '').trim() || null;
  }
  if ('uf' in body) {
    camposSanitizados.uf = String(body.uf ?? '').trim().toUpperCase() || null;
  }
  if ('timezone' in body) {
    camposSanitizados.timezone = String(body.timezone ?? '').trim();
  }

  const supabase = await criarClienteSupabaseServidor();

  return executarComIdempotencia({
    supabase,
    request,
    corpoTexto,
    entidade: 'instituicoes',
    acao: 'atualizar_instituicao',
    handler: async () => {
      const { data, error } = await supabase.rpc('rpc_atualizar_instituicao', {
        p_instituicao_id: id,
        p_campos: camposSanitizados,
      });

      if (error?.code === 'PGRST202') {
        const { data: claimsData } = await supabase.auth.getClaims();
        const userId = claimsData?.claims?.sub;
        if (!userId) {
          const resp = respostaErro(401, 'unauthorized', 'Não autenticado', 'Faça login.', instancia);
          return { status: resp.status, body: await resp.json() };
        }

        const { data: perfil } = await supabase
          .from('perfis')
          .select('tenant_id, funcao, instituicao:instituicoes(acesso_operacional)')
          .eq('usuario_auth_id', userId)
          .eq('ativo', true)
          .is('excluido_em', null)
          .maybeSingle();

        const instVinc = Array.isArray(perfil?.instituicao)
          ? perfil?.instituicao[0]
          : perfil?.instituicao;

        if (!perfil || perfil.tenant_id !== id || perfil.funcao !== 'administrador') {
          const resp = respostaErro(
            403,
            'forbidden',
            'Acesso restrito',
            'Apenas administradores da própria instituição podem alterar configurações.',
            instancia
          );
          return { status: resp.status, body: await resp.json() };
        }

        if (!instVinc?.acesso_operacional) {
          const resp = respostaErro(
            403,
            'forbidden',
            'Modo somente leitura',
            'Instituição sem acesso operacional ativo para escrita.',
            instancia
          );
          return { status: resp.status, body: await resp.json() };
        }

        const { data: atualizado, error: erroUpdate } = await supabase
          .from('instituicoes')
          .update(camposSanitizados)
          .eq('id', id)
          .is('excluido_em', null)
          .select(COLUNAS_INSTITUICAO)
          .maybeSingle();

        if (erroUpdate || !atualizado) {
          const resp = mapearErroSupabase(erroUpdate, instancia);
          return { status: resp.status, body: await resp.json() };
        }

        return { status: 200, body: atualizado, entidadeId: id };
      }

      if (error) {
        const resp = mapearErroSupabase(error, instancia);
        return { status: resp.status, body: await resp.json() };
      }

      return { status: 200, body: data, entidadeId: id };
    },
  });
}
