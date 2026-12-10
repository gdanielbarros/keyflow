import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const ROTAS_PROTEGIDAS_PREFIXOS = [
  '/dashboard',
  '/emprestimos',
  '/pessoas',
  '/itens',
  '/auditoria',
  '/configuracoes',
  '/perfil',
];

export async function atualizarSessaoSupabase(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data } = await supabase.auth.getClaims();
  const autenticado = Boolean(data?.claims?.sub);
  const pathname = request.nextUrl.pathname;

  const ehRotaProtegida = ROTAS_PROTEGIDAS_PREFIXOS.some(
    (prefixo) => pathname === prefixo || pathname.startsWith(`${prefixo}/`)
  );

  if (ehRotaProtegida && !autenticado) {
    const urlLogin = request.nextUrl.clone();
    urlLogin.pathname = '/login';
    urlLogin.searchParams.set('retorno', pathname);
    return NextResponse.redirect(urlLogin);
  }

  if (pathname === '/login' && autenticado) {
    const urlDashboard = request.nextUrl.clone();
    urlDashboard.pathname = '/dashboard';
    return NextResponse.redirect(urlDashboard);
  }

  return supabaseResponse;
}
