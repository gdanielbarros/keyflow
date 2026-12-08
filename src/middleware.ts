import { type NextRequest } from 'next/server';
import { atualizarSessaoSupabase } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return await atualizarSessaoSupabase(request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
