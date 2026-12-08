import { NextResponse, type NextRequest } from 'next/server';
import { criarClienteSupabaseServidor } from '@/lib/supabase/server';
import { mapearErroSupabase } from '@/lib/api/http';

export async function GET(request: NextRequest) {
  const instancia = request.nextUrl.pathname;
  const supabase = await criarClienteSupabaseServidor();
  const { data, error } = await supabase.rpc('rpc_dashboard_resumo');

  if (error) {
    return mapearErroSupabase(error, instancia);
  }

  return NextResponse.json(data, { status: 200 });
}
