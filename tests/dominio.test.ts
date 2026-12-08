import { describe, expect, it } from 'vitest';
import {
  formatarCpfCompleto,
  mascararCpf,
  mascararNomePublico,
  normalizarCpf,
  validarCpf,
} from '@/lib/dominio/cpf';
import {
  calcularSituacaoItemPosRegularizacao,
  deveDesbloquearAutomaticamente,
  podeRegularizarOcorrencia,
  podeTransitarEmprestimo,
  sanitizarCelulaPlanilha,
  validarComposicaoItensEmprestimo,
} from '@/lib/dominio/regras';

describe('CPF e LGPD (RN017, RN076)', () => {
  it('valida CPFs com dígitos verificadores válidos e rejeita sequências inválidas', () => {
    expect(validarCpf('52998224725')).toBe(true);
    expect(validarCpf('529.982.247-25')).toBe(true);
    expect(validarCpf('111.111.111-11')).toBe(false);
    expect(validarCpf('00000000000')).toBe(false);
    expect(validarCpf('52998224720')).toBe(false);
    expect(validarCpf('123')).toBe(false);
  });

  it('normaliza, mascara (LGPD) e formata CPF corretamente', () => {
    expect(normalizarCpf('529.982.247-25')).toBe('52998224725');
    expect(mascararCpf('529.982.247-25')).toBe('***.***.***-25');
    expect(mascararCpf(null)).toBe('ANONIMIZADO');
    expect(formatarCpfCompleto('52998224725')).toBe('529.982.247-25');
  });

  it('mascara nome público contra enumeração de PII no autoatendimento', () => {
    expect(mascararNomePublico('João Pedro Santos')).toBe('João S.');
    expect(mascararNomePublico('Maria')).toBe('Maria');
    expect(mascararNomePublico('')).toBe('Usuário');
  });
});

describe('Composição de Empréstimo — Regra de 1 Chave (RN030)', () => {
  it('aceita exatamente 1 chave sem periféricos ou com múltiplos periféricos', () => {
    expect(
      validarComposicaoItensEmprestimo([{ id: 'k1', tipo: 'chave' }])
    ).toEqual({ valido: true });

    expect(
      validarComposicaoItensEmprestimo([
        { id: 'k1', tipo: 'chave' },
        { id: 'p1', tipo: 'cabo_hdmi' },
        { id: 'p2', tipo: 'controle_tv' },
      ])
    ).toEqual({ valido: true });
  });

  it('rejeita solicitação sem chave, com 2 chaves ou com item duplicado', () => {
    expect(
      validarComposicaoItensEmprestimo([{ id: 'p1', tipo: 'cabo_hdmi' }]).valido
    ).toBe(false);

    expect(
      validarComposicaoItensEmprestimo([
        { id: 'k1', tipo: 'chave' },
        { id: 'k2', tipo: 'chave' },
      ]).valido
    ).toBe(false);

    expect(
      validarComposicaoItensEmprestimo([
        { id: 'k1', tipo: 'chave' },
        { id: 'k1', tipo: 'chave' },
      ]).valido
    ).toBe(false);
  });
});

describe('Máquinas de Estado e Desbloqueio Automático (Doc 03, RN021, RN039, PEND004)', () => {
  it('impõe transições estritas de empréstimo (impede cancelar empréstimo ativo)', () => {
    expect(podeTransitarEmprestimo('aguardando_confirmacao', 'ativo')).toBe(true);
    expect(podeTransitarEmprestimo('aguardando_confirmacao', 'cancelado')).toBe(true);
    expect(podeTransitarEmprestimo('ativo', 'cancelado')).toBe(false);
    expect(podeTransitarEmprestimo('atraso_marcado', 'cancelado')).toBe(false);
    expect(podeTransitarEmprestimo('atraso_marcado', 'devolvido')).toBe(true);
    expect(podeTransitarEmprestimo('devolvido', 'ativo')).toBe(false);
  });

  it('define situação final do item após regularização conforme PEND004', () => {
    expect(calcularSituacaoItemPosRegularizacao('devolvido')).toBe('disponivel');
    expect(calcularSituacaoItemPosRegularizacao('explicacao_aceita')).toBe('perdido');
    expect(calcularSituacaoItemPosRegularizacao('ressarcido')).toBe('perdido');
  });

  it('exige explicação da pessoa quando regularização é explicacao_aceita', () => {
    expect(
      podeRegularizarOcorrencia('aberta', 'explicacao_aceita', 'Aceito pela coordenação', null)
        .valido
    ).toBe(false);
    expect(
      podeRegularizarOcorrencia(
        'vencida_bloqueio',
        'explicacao_aceita',
        'Aceito pela coordenação',
        'Chave ficou retida na manutenção predial'
      ).valido
    ).toBe(true);
  });

  it('desbloqueia automaticamente apenas motivos automáticos sem pendências vencidas e preserva manual', () => {
    expect(
      deveDesbloquearAutomaticamente({
        estaBloqueada: true,
        motivoBloqueio: 'atraso',
        qtdEmprestimosAtrasoMarcado: 0,
        qtdOcorrenciasVencidasBloqueio: 0,
      })
    ).toBe(true);

    expect(
      deveDesbloquearAutomaticamente({
        estaBloqueada: true,
        motivoBloqueio: 'manual',
        qtdEmprestimosAtrasoMarcado: 0,
        qtdOcorrenciasVencidasBloqueio: 0,
      })
    ).toBe(false);

    expect(
      deveDesbloquearAutomaticamente({
        estaBloqueada: true,
        motivoBloqueio: 'item_faltando',
        qtdEmprestimosAtrasoMarcado: 0,
        qtdOcorrenciasVencidasBloqueio: 1,
      })
    ).toBe(false);
  });

  it('sanitiza células contra CSV/XLSX Formula Injection', () => {
    expect(sanitizarCelulaPlanilha('=CMD()')).toBe("'=CMD()");
    expect(sanitizarCelulaPlanilha('+12345')).toBe("'+12345");
    expect(sanitizarCelulaPlanilha('Lab Informática 01')).toBe('Lab Informática 01');
  });
});
