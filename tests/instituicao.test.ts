import { describe, expect, it } from 'vitest';
import {
  TIMEZONES_BRASIL,
  formatarCep,
  formatarDocumentoInstitucional,
  gerarSlugInstituicao,
  normalizarCep,
  normalizarDocumentoInstitucional,
  podeAtivarPlanoInstituicao,
  validarCep,
  validarCnpj,
  validarDocumentoInstitucional,
  validarPatchInstituicao,
  validarSlugInstituicao,
} from '@/lib/dominio/instituicao';

describe('Slug e Identificação de Instituição (RN001, RN002)', () => {
  it('gera slug limpo em kebab-case removendo acentos e caracteres especiais', () => {
    expect(gerarSlugInstituicao('UPE — Campus Caruaru!')).toBe('upe-campus-caruaru');
    expect(gerarSlugInstituicao('  Instituto São José 01  ')).toBe('instituto-sao-jose-01');
  });

  it('aceita slugs válidos e rejeita slugs reservados ou malformados', () => {
    expect(validarSlugInstituicao('upe-caruaru')).toEqual({ valido: true });
    expect(validarSlugInstituicao('ifpe-campus-recife-2')).toEqual({ valido: true });

    expect(validarSlugInstituicao('ab').valido).toBe(false);
    expect(validarSlugInstituicao('UPE-Caruaru').valido).toBe(false);
    expect(validarSlugInstituicao('-upe').valido).toBe(false);
    expect(validarSlugInstituicao('dashboard').valido).toBe(false);
    expect(validarSlugInstituicao('configuracoes').valido).toBe(false);
    expect(validarSlugInstituicao('cadastrar-instituicao').valido).toBe(false);
    expect(validarSlugInstituicao('perfil').valido).toBe(false);
    expect(validarSlugInstituicao('v1').valido).toBe(false);
  });
});

describe('Documento Institucional CNPJ/CPF e CEP (RN001, RN003)', () => {
  it('valida dígitos verificadores de CNPJ e rejeita sequências inválidas', () => {
    expect(validarCnpj('11.222.333/0001-81')).toBe(true);
    expect(validarCnpj('11222333000181')).toBe(true);
    expect(validarCnpj('11.222.333/0001-80')).toBe(false);
    expect(validarCnpj('00000000000000')).toBe(false);
    expect(validarCnpj('11111111111111')).toBe(false);
  });

  it('aceita tanto CNPJ (14 dígitos) quanto CPF (11 dígitos) válidos como documento institucional', () => {
    expect(validarDocumentoInstitucional('11.222.333/0001-81')).toEqual({ valido: true });
    expect(validarDocumentoInstitucional('529.982.247-25')).toEqual({ valido: true });
    expect(validarDocumentoInstitucional('11.222.333/0001-00').valido).toBe(false);
    expect(validarDocumentoInstitucional('12345').valido).toBe(false);
  });

  it('normaliza e formata documento institucional e CEP', () => {
    expect(normalizarDocumentoInstitucional('11.222.333/0001-81')).toBe('11222333000181');
    expect(formatarDocumentoInstitucional('11222333000181')).toBe('11.222.333/0001-81');
    expect(formatarDocumentoInstitucional('52998224725')).toBe('529.982.247-25');

    expect(normalizarCep('55014-900')).toBe('55014900');
    expect(validarCep('55014-900')).toBe(true);
    expect(validarCep('5501490')).toBe(false);
    expect(formatarCep('55014900')).toBe('55014-900');
  });
});

describe('Configurações e Ativação de Plano (Doc 03 §10, Doc 04 §4.1, Doc 05 §11)', () => {
  it('inclui os 12 fusos horários brasileiros oficiais com America/Sao_Paulo como padrão', () => {
    expect(TIMEZONES_BRASIL).toHaveLength(12);
    expect(TIMEZONES_BRASIL[0].valor).toBe('America/Sao_Paulo');
  });

  it('valida PATCH /instituicoes/{id} aceitando apenas campos cadastrais editáveis', () => {
    expect(
      validarPatchInstituicao({
        nome: 'UPE Campus Caruaru Atualizado',
        cep: '55014-900',
        cidade: 'Caruaru',
        uf: 'PE',
        timezone: 'America/Recife',
      })
    ).toEqual({ valido: true });
  });

  it('rejeita PATCH com campos imutáveis ou exclusivos de super_admin (slug, documento, plano, isento)', () => {
    expect(validarPatchInstituicao({ slug: 'novo-slug' }).valido).toBe(false);
    expect(validarPatchInstituicao({ documento: '11222333000181' }).valido).toBe(false);
    expect(validarPatchInstituicao({ tipo_plano: 'profissional' }).valido).toBe(false);
    expect(validarPatchInstituicao({ situacao_assinatura: 'ativa' }).valido).toBe(false);
    expect(validarPatchInstituicao({ isento: true }).valido).toBe(false);
    expect(validarPatchInstituicao({ timezone: 'Mars/Olympus' }).valido).toBe(false);
    expect(validarPatchInstituicao({ uf: 'XX' }).valido).toBe(false);
    expect(validarPatchInstituicao({}).valido).toBe(false);
  });

  it('permite ativar plano profissional somente a partir de em_teste com instituição ativa', () => {
    expect(podeAtivarPlanoInstituicao('em_teste', 'ativa')).toEqual({ valido: true });
    expect(podeAtivarPlanoInstituicao('ativa', 'ativa').valido).toBe(false);
    expect(podeAtivarPlanoInstituicao('suspensa', 'suspensa').valido).toBe(false);
    expect(podeAtivarPlanoInstituicao('cancelada', 'cancelada').valido).toBe(false);
  });
});
