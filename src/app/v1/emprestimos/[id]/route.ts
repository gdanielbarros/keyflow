import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import { mapearErroSupabase, respostaErro } from '@/lib/api/http';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();
  const { data: claimsData } = await supabase.auth.getClaims();

  if (!claimsData?.claims?.sub) {
    return respostaErro(401, 'unauthorized', 'Não autenticado', 'Autenticação obrigatória.', instancia);
  }

  const { data, error } = await supabase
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
      criado_em,
      atualizado_em,
      pessoa:pessoas!fk_emprestimos_pessoa(
        id,
        nome,
        cpf_mascarado,
        situacao_cadastral,
        quantidade_atrasos,
        esta_bloqueada,
        motivo_bloqueio
      ),
      operador_retirada:perfis!fk_emprestimos_atendido_por(id, nome, funcao),
      emprestimo_itens!fk_emprestimo_itens_emprestimo(
        id,
        situacao,
        versao,
        devolvido_em,
        regularizado_em,
        item:itens!fk_emprestimo_itens_item(id, nome, tipo, identificador, ambiente, situacao),
        ocorrencia:ocorrencias_item_faltando!fk_ocorrencias_emprestimo_item(
          id,
          status,
          registrado_em,
          prazo_regularizacao_em,
          tipo_regularizacao,
          justificativa_regularizacao,
          explicacao_pessoa,
          observacao,
          regularizado_em,
          versao
        )
      )
      `
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    return mapearErroSupabase(error, instancia);
  }

  if (!data) {
    return respostaErro(404, 'not_found', 'Empréstimo não encontrado', 'Operação não localizada nesta instituição.', instancia);
  }

  return NextResponse.json(data, { status: 200 });
}
