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

export function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
