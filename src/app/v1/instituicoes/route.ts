import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import {
  extrairIdempotencyKey,
  mapearErroSupabase,
  respostaErro,
} from '@/lib/api/http';
import {
  normalizarCep,
  normalizarDocumentoInstitucional,
  timezoneBrasilValido,
  ufBrasilValida,
  validarCep,
  validarDocumentoInstitucional,
  validarSlugInstituicao,
} from '@/lib/dominio/instituicao';

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  const chaveIdempotencia = extrairIdempotencyKey(request);

  if (!chaveIdempotencia) {
    return respostaErro(
      400,
      'bad_request',
      'Header Idempotency-Key ausente ou inválido',
      'Informe um UUID válido no header Idempotency-Key para cadastrar a instituição.',
      instancia
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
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
  const slug = String(body.slug ?? '').trim().toLowerCase();
  const documento = normalizarDocumentoInstitucional(String(body.documento ?? ''));
  const cepRaw = body.cep ? normalizarCep(String(body.cep)) : '';
  const logradouro = body.logradouro ? String(body.logradouro).trim() : null;
  const numero = body.numero ? String(body.numero).trim() : null;
  const complemento = body.complemento ? String(body.complemento).trim() : null;
  const bairro = body.bairro ? String(body.bairro).trim() : null;
  const cidade = body.cidade ? String(body.cidade).trim() : null;
  const uf = body.uf ? String(body.uf).trim().toUpperCase() : null;
  const timezone = body.timezone ? String(body.timezone).trim() : 'America/Sao_Paulo';
  const tipoPlano = body.tipo_plano ? String(body.tipo_plano).trim() : 'teste_gratis';
  const nomeOperador = String(body.nome_operador ?? 'Administrador').trim() || 'Administrador';

  if (nome.length < 3 || nome.length > 200) {
    return respostaErro(
      422,
      'validation_error',
      'Nome inválido',
      'O nome da instituição deve ter entre 3 e 200 caracteres.',
      instancia,
      [{ field: 'nome', code: 'invalid_length', message: 'Informe entre 3 e 200 caracteres.' }]
    );
  }

  const validacaoSlug = validarSlugInstituicao(slug);
  if (!validacaoSlug.valido) {
    return respostaErro(
      422,
      'validation_error',
      'Slug inválido',
      validacaoSlug.erro ?? 'Slug inválido.',
      instancia,
      [{ field: 'slug', code: 'invalid_slug', message: validacaoSlug.erro ?? 'Slug inválido.' }]
    );
  }

  const validacaoDoc = validarDocumentoInstitucional(documento);
  if (!validacaoDoc.valido) {
    return respostaErro(
      422,
      'validation_error',
      'Documento inválido',
      validacaoDoc.erro ?? 'CNPJ ou CPF inválido.',
      instancia,
      [{ field: 'documento', code: 'invalid_document', message: validacaoDoc.erro ?? 'Documento inválido.' }]
    );
  }

  if (cepRaw && !validarCep(cepRaw)) {
    return respostaErro(
      422,
      'validation_error',
      'CEP inválido',
      'O CEP deve conter 8 dígitos numéricos.',
      instancia,
      [{ field: 'cep', code: 'invalid_format', message: 'Informe 8 dígitos numéricos.' }]
    );
  }

  if (uf && !ufBrasilValida(uf)) {
    return respostaErro(
      422,
      'validation_error',
      'UF inválida',
      'Informe uma unidade federativa válida (ex.: PE, SP).',
      instancia,
      [{ field: 'uf', code: 'invalid_uf', message: 'UF brasileira inválida.' }]
    );
  }

  if (!timezoneBrasilValido(timezone)) {
    return respostaErro(
      422,
      'validation_error',
      'Fuso horário inválido',
      'Selecione um fuso horário brasileiro suportado.',
      instancia,
      [{ field: 'timezone', code: 'invalid_timezone', message: 'Timezone não suportado.' }]
    );
  }

  if (tipoPlano !== 'teste_gratis') {
    return respostaErro(
      422,
      'validation_error',
      'Plano inicial inválido',
      'O onboarding público inicia sempre no plano teste_gratis (14 dias).',
      instancia,
      [{ field: 'tipo_plano', code: 'invalid_plan', message: 'Use teste_gratis no cadastro inicial.' }]
    );
  }

  const supabase = await criarClienteSupabaseServidor();

  // Pré-verifica unicidade de slug e documento antes de criar conta no Supabase Auth
  const { error: erroDisp } = await supabase.rpc(
    'rpc_publico_verificar_disponibilidade_instituicao',
    {
      p_slug: slug,
      p_documento: documento,
    }
  );

  if (erroDisp && erroDisp.code !== 'PGRST202') {
    return mapearErroSupabase(erroDisp, instancia);
  }

  const { data: claimsData } = await supabase.auth.getClaims();
  const jaAutenticado = Boolean(claimsData?.claims?.sub);

  if (!jaAutenticado) {
    const email = String(body.email ?? '').trim().toLowerCase();
    const senha = String(body.senha ?? '');

    if (!REGEX_EMAIL.test(email)) {
      return respostaErro(
        422,
        'validation_error',
        'E-mail inválido',
        'Informe um e-mail institucional válido para o primeiro administrador.',
        instancia,
        [{ field: 'email', code: 'invalid_email', message: 'Formato de e-mail inválido.' }]
      );
    }

    if (senha.length < 8) {
      return respostaErro(
        422,
        'validation_error',
        'Senha fraca',
        'A senha do administrador deve conter pelo menos 8 caracteres.',
        instancia,
        [{ field: 'senha', code: 'weak_password', message: 'Mínimo de 8 caracteres.' }]
      );
    }

    if (nomeOperador.length < 3) {
      return respostaErro(
        422,
        'validation_error',
        'Nome do administrador inválido',
        'Informe o nome completo do primeiro administrador (mínimo 3 caracteres).',
        instancia,
        [{ field: 'nome_operador', code: 'invalid_length', message: 'Mínimo de 3 caracteres.' }]
      );
    }

    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email,
      password: senha,
    });

    if (signUpError) {
      const msg = signUpError.message?.toLowerCase() ?? '';
      if (msg.includes('already registered') || msg.includes('already exists')) {
        return respostaErro(
          409,
          'conflict',
          'E-mail já cadastrado',
          'Este e-mail já possui conta no KeyFlow. Faça login para concluir o vínculo ou utilize outro e-mail.',
          instancia
        );
      }
      return respostaErro(
        422,
        'validation_error',
        'Não foi possível criar a conta do administrador',
        signUpError.message || 'Falha ao registrar credenciais no serviço de autenticação.',
        instancia
      );
    }

    if (!signUpData.session) {
      return NextResponse.json(
        {
          requer_confirmacao_email: true,
          email,
          slug,
          mensagem:
            'Conta criada! Verifique seu e-mail para confirmar o acesso e, após entrar, finalize a ativação da instituição.',
        },
        { status: 202 }
      );
    }
  }

  let { data, error } = await supabase.rpc('rpc_cadastrar_instituicao_onboarding', {
    p_nome: nome,
    p_slug: slug,
    p_documento: documento,
    p_nome_operador: nomeOperador,
    p_cidade: cidade,
    p_uf: uf,
    p_timezone: timezone,
    p_cep: cepRaw || null,
    p_logradouro: logradouro,
    p_numero: numero,
    p_complemento: complemento,
    p_bairro: bairro,
  });

  // Fallback compatível caso o banco remoto ainda esteja com a assinatura de 7 argumentos (migration 014)
  if (error?.code === 'PGRST202') {
    const tentativaLegada = await supabase.rpc('rpc_criar_instituicao_onboarding', {
      p_nome: nome,
      p_slug: slug,
      p_documento: documento,
      p_nome_operador: nomeOperador,
      p_cidade: cidade,
      p_uf: uf,
      p_timezone: timezone,
    });
    data = tentativaLegada.data;
    error = tentativaLegada.error;

    if (!error && data?.id && (cepRaw || logradouro || numero || complemento || bairro)) {
      const { data: instComEndereco } = await supabase
        .from('instituicoes')
        .update({
          cep: cepRaw || null,
          logradouro,
          numero,
          complemento,
          bairro,
        })
        .eq('id', data.id)
        .select('*')
        .maybeSingle();

      if (instComEndereco) {
        data = instComEndereco;
      }
    }
  }

  if (error) {
    return mapearErroSupabase(error, instancia);
  }

  return NextResponse.json(data, { status: 201 });
}
