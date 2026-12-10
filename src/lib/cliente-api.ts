export function gerarIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function requisicaoApi<T = unknown>(
  caminho: string,
  opcoes: {
    metodo?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    slugPublico?: string;
    ifMatch?: number;
  } = {}
): Promise<T> {
  const metodo = opcoes.metodo ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/vnd.keyflow.v1+json',
  };

  if (metodo !== 'GET') {
    headers['Idempotency-Key'] = gerarIdempotencyKey();
  }
  if (opcoes.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (opcoes.slugPublico) {
    headers['X-Institution-Slug'] = opcoes.slugPublico;
  }
  if (typeof opcoes.ifMatch === 'number') {
    headers['If-Match'] = String(opcoes.ifMatch);
  }

  const resposta = await fetch(caminho, {
    method: metodo,
    headers,
    body: opcoes.body !== undefined ? JSON.stringify(opcoes.body) : undefined,
    cache: 'no-store',
  });

  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const mensagem =
      dados?.detail || dados?.title || `Falha na requisição (${resposta.status})`;
    throw new Error(mensagem);
  }

  return dados as T;
}

export function formatarDataHora(
  iso: string | null | undefined,
  timezone = 'America/Sao_Paulo'
): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: timezone || 'America/Sao_Paulo',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export interface EnderecoBrasilApi {
  cep: string;
  logradouro: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export interface CnpjBrasilApi {
  nome: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

/**
 * RN003: Autopreenchimento via BrasilAPI (CEP v2) com timeout curto e fallback manual seguro.
 */
export async function consultarCepBrasilApi(cep: string): Promise<EnderecoBrasilApi | null> {
  const limpo = (cep ?? '').replace(/\D/g, '');
  if (limpo.length !== 8) return null;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cep/v2/${limpo}`, {
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const dados = await res.json();
    return {
      cep: limpo,
      logradouro: String(dados.street ?? ''),
      bairro: String(dados.neighborhood ?? ''),
      cidade: String(dados.city ?? ''),
      uf: String(dados.state ?? '').toUpperCase(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * RN003: Autopreenchimento opcional via BrasilAPI (CNPJ v1) com fallback manual seguro.
 */
export async function consultarCnpjBrasilApi(cnpj: string): Promise<CnpjBrasilApi | null> {
  const limpo = (cnpj ?? '').replace(/\D/g, '');
  if (limpo.length !== 14) return null;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${limpo}`, {
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const dados = await res.json();
    return {
      nome: String(dados.nome_fantasia || dados.razao_social || '').trim(),
      cep: String(dados.cep ?? '').replace(/\D/g, ''),
      logradouro: String(dados.logradouro ?? '').trim(),
      numero: String(dados.numero ?? '').trim(),
      complemento: String(dados.complemento ?? '').trim(),
      bairro: String(dados.bairro ?? '').trim(),
      cidade: String(dados.municipio ?? '').trim(),
      uf: String(dados.uf ?? '').trim().toUpperCase(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
