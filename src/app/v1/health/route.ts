import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      servico: 'keyflow-api-v1',
      versao: '2.1.0',
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
