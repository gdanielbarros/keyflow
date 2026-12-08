import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import {
  calcularHashRequisicao,
  extrairIdempotencyKey,
  extrairVersaoConcorrencia,
  mapearErroSupabase,
} from '@/lib/api/http';

describe('Convenções HTTP /v1 (Idempotência, Concorrência e RFC 7807)', () => {
  it('valida UUID no header Idempotency-Key', () => {
    const reqValida = new NextRequest('http://localhost:3000/v1/itens', {
      method: 'POST',
      headers: { 'Idempotency-Key': '550e8400-e29b-41d4-a716-446655440000' },
    });
    const reqInvalida = new NextRequest('http://localhost:3000/v1/itens', {
      method: 'POST',
      headers: { 'Idempotency-Key': 'nao-eh-uuid' },
    });

    expect(extrairIdempotencyKey(reqValida)).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect(extrairIdempotencyKey(reqInvalida)).toBeNull();
  });

  it('extrai versão otimista de If-Match ou do corpo JSON', () => {
    const reqHeader = new NextRequest('http://localhost:3000/v1/pessoas/1/confirmar', {
      method: 'POST',
      headers: { 'If-Match': '"3"' },
    });
    const reqBody = new NextRequest('http://localhost:3000/v1/pessoas/1/confirmar', {
      method: 'POST',
    });

    expect(extrairVersaoConcorrencia(reqHeader, { versao: 1 })).toBe(3);
    expect(extrairVersaoConcorrencia(reqBody, { versao: 4 })).toBe(4);
  });

  it('gera hash SHA-256 determinístico para detecção de conflito de Idempotency-Key', () => {
    const h1 = calcularHashRequisicao('POST', '/v1/itens', '{"nome":"A"}');
    const h2 = calcularHashRequisicao('post', '/v1/itens', '{"nome":"A"}');
    const h3 = calcularHashRequisicao('POST', '/v1/itens', '{"nome":"B"}');

    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(64);
  });

  it('mapeia SQLSTATEs do PostgreSQL para respostas RFC 7807 padronizadas', async () => {
    const r404 = mapearErroSupabase(
      { code: 'P0002', message: 'Pessoa nao encontrada' },
      '/v1/pessoas/1'
    );
    expect(r404.status).toBe(404);
    const j404 = await r404.json();
    expect(j404.type).toBe('https://api.keyflow.app/errors/not_found');

    const r409 = mapearErroSupabase(
      { code: '40001', message: 'Conflito de versao' },
      '/v1/pessoas/1'
    );
    expect(r409.status).toBe(409);

    const r422 = mapearErroSupabase(
      { code: '22023', message: 'CPF invalido' },
      '/v1/pessoas'
    );
    expect(r422.status).toBe(422);
  });
});
