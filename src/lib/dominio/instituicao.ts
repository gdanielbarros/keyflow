import { formatarCpfCompleto, validarCpf } from './cpf';
import type { ResultadoValidacaoRegra } from './regras';

export const TIMEZONES_BRASIL = [
  { valor: 'America/Sao_Paulo', rotulo: 'Brasília / São Paulo (UTC-03:00)' },
  { valor: 'America/Recife', rotulo: 'Recife (UTC-03:00)' },
  { valor: 'America/Fortaleza', rotulo: 'Fortaleza (UTC-03:00)' },
  { valor: 'America/Maceio', rotulo: 'Maceió (UTC-03:00)' },
  { valor: 'America/Belem', rotulo: 'Belém (UTC-03:00)' },
  { valor: 'America/Araguaina', rotulo: 'Araguaína (UTC-03:00)' },
  { valor: 'America/Santarem', rotulo: 'Santarém (UTC-03:00)' },
  { valor: 'America/Manaus', rotulo: 'Manaus (UTC-04:00)' },
  { valor: 'America/Boa_Vista', rotulo: 'Boa Vista (UTC-04:00)' },
  { valor: 'America/Porto_Velho', rotulo: 'Porto Velho (UTC-04:00)' },
  { valor: 'America/Rio_Branco', rotulo: 'Rio Branco (UTC-05:00)' },
  { valor: 'America/Noronha', rotulo: 'Fernando de Noronha (UTC-02:00)' },
] as const;

export const UFS_BRASIL = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export const SLUGS_RESERVADOS = new Set([
  'v1',
  'api',
  'login',
  'dashboard',
  'admin',
  'emprestimos',
  'pessoas',
  'itens',
  'auditoria',
  'configuracoes',
  'perfil',
  'cadastrar-instituicao',
  'operadores',
  'relatorios',
  'publico',
  'aceitar-convite',
]);

const CAMPOS_EDITAVEIS_INSTITUICAO = new Set([
  'nome',
  'cep',
  'logradouro',
  'numero',
  'complemento',
  'bairro',
  'cidade',
  'uf',
  'timezone',
]);

const CAMPOS_PROIBIDOS_PATCH_INSTITUICAO = new Set([
  'id',
  'slug',
  'documento',
  'tipo_plano',
  'situacao_assinatura',
  'estado_instituicao',
  'acesso_operacional',
  'isento',
  'isento_ate',
  'motivo_isencao',
  'prazo_teste_expira_em',
  'criado_em',
  'excluido_em',
]);

export function gerarSlugInstituicao(nome: string): string {
  return (nome ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

export function validarSlugInstituicao(slug: string): ResultadoValidacaoRegra {
  const limpo = (slug ?? '').trim();
  if (limpo.length < 3 || limpo.length > 100) {
    return {
      valido: false,
      erro: 'O slug deve ter entre 3 e 100 caracteres.',
    };
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(limpo)) {
    return {
      valido: false,
      erro: 'Use apenas letras minúsculas, números e hífens simples no slug.',
    };
  }
  if (SLUGS_RESERVADOS.has(limpo)) {
    return {
      valido: false,
      erro: 'Este identificador (slug) é reservado pelo sistema. Escolha outro.',
    };
  }
  return { valido: true };
}

export function normalizarDocumentoInstitucional(valor: string): string {
  return (valor ?? '').replace(/\D/g, '');
}

export function validarCnpj(valor: string): boolean {
  const cnpj = normalizarDocumentoInstitucional(valor);
  if (!/^\d{14}$/.test(cnpj)) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let soma = 0;
  for (let i = 0; i < 12; i++) {
    soma += Number(cnpj[i]) * pesos1[i];
  }
  let resto = soma % 11;
  const d1 = resto < 2 ? 0 : 11 - resto;
  if (d1 !== Number(cnpj[12])) return false;

  soma = 0;
  for (let i = 0; i < 13; i++) {
    soma += Number(cnpj[i]) * pesos2[i];
  }
  resto = soma % 11;
  const d2 = resto < 2 ? 0 : 11 - resto;

  return d2 === Number(cnpj[13]);
}

export function validarDocumentoInstitucional(valor: string): ResultadoValidacaoRegra {
  const doc = normalizarDocumentoInstitucional(valor);
  if (doc.length === 14 && validarCnpj(doc)) {
    return { valido: true };
  }
  if (doc.length === 11 && validarCpf(doc)) {
    return { valido: true };
  }
  return {
    valido: false,
    erro: 'Informe um CNPJ (14 dígitos) ou CPF (11 dígitos) válido.',
  };
}

export function formatarDocumentoInstitucional(valor: string | null | undefined): string {
  if (!valor) return '';
  const doc = normalizarDocumentoInstitucional(valor);
  if (doc.length === 14) {
    return `${doc.slice(0, 2)}.${doc.slice(2, 5)}.${doc.slice(5, 8)}/${doc.slice(8, 12)}-${doc.slice(12, 14)}`;
  }
  if (doc.length === 11) {
    return formatarCpfCompleto(doc);
  }
  return valor;
}

export function normalizarCep(valor: string): string {
  return (valor ?? '').replace(/\D/g, '');
}

export function validarCep(valor: string): boolean {
  return /^\d{8}$/.test(normalizarCep(valor));
}

export function formatarCep(valor: string | null | undefined): string {
  if (!valor) return '';
  const cep = normalizarCep(valor);
  if (cep.length !== 8) return valor;
  return `${cep.slice(0, 5)}-${cep.slice(5, 8)}`;
}

export function timezoneBrasilValido(timezone: string): boolean {
  return TIMEZONES_BRASIL.some((t) => t.valor === timezone);
}

export function ufBrasilValida(uf: string): boolean {
  return (UFS_BRASIL as readonly string[]).includes(uf.trim().toUpperCase());
}

/**
 * Doc 04 §4.1: PATCH /v1/instituicoes/{id} permite atualizar somente campos cadastrais
 * e timezone. Não permite alterar slug, documento, plano, assinatura ou isenção.
 */
export function validarPatchInstituicao(
  payload: Record<string, unknown> | null | undefined
): ResultadoValidacaoRegra {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valido: false, erro: 'Corpo de atualização inválido.' };
  }

  const chaves = Object.keys(payload);
  if (chaves.length === 0) {
    return { valido: false, erro: 'Informe ao menos um campo cadastral para atualizar.' };
  }

  for (const chave of chaves) {
    if (CAMPOS_PROIBIDOS_PATCH_INSTITUICAO.has(chave)) {
      return {
        valido: false,
        erro: `O campo '${chave}' é imutável ou restrito à governança da assinatura.`,
      };
    }
    if (!CAMPOS_EDITAVEIS_INSTITUICAO.has(chave)) {
      return {
        valido: false,
        erro: `Campo desconhecido '${chave}' na atualização cadastral.`,
      };
    }
  }

  if ('nome' in payload) {
    const nome = typeof payload.nome === 'string' ? payload.nome.trim() : '';
    if (nome.length < 3 || nome.length > 200) {
      return {
        valido: false,
        erro: 'O nome da instituição deve ter entre 3 e 200 caracteres.',
      };
    }
  }

  if ('cep' in payload && payload.cep !== null && payload.cep !== '') {
    if (typeof payload.cep !== 'string' || !validarCep(payload.cep)) {
      return { valido: false, erro: 'O CEP deve conter 8 dígitos numéricos.' };
    }
  }

  if ('uf' in payload && payload.uf !== null && payload.uf !== '') {
    if (typeof payload.uf !== 'string' || !ufBrasilValida(payload.uf)) {
      return { valido: false, erro: 'Informe uma UF brasileira válida (ex.: PE, SP).' };
    }
  }

  if ('timezone' in payload) {
    if (typeof payload.timezone !== 'string' || !timezoneBrasilValido(payload.timezone)) {
      return { valido: false, erro: 'Selecione um fuso horário brasileiro suportado.' };
    }
  }

  return { valido: true };
}

/**
 * Doc 03 §10.2 e §10.3: Administrador só pode ativar o plano profissional
 * quando a instituição está ativa e em período de teste ('em_teste').
 */
export function podeAtivarPlanoInstituicao(
  situacaoAssinatura: string,
  estadoInstituicao: string
): ResultadoValidacaoRegra {
  if (situacaoAssinatura === 'ativa') {
    return { valido: false, erro: 'O Plano Profissional já está ativo nesta instituição.' };
  }
  if (situacaoAssinatura !== 'em_teste' || estadoInstituicao !== 'ativa') {
    return {
      valido: false,
      erro: 'A ativação direta só é permitida para instituições ativas em período de teste. Contate o suporte para reativação.',
    };
  }
  return { valido: true };
}
