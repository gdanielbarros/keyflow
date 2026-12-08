# KeyFlow

Plataforma SaaS multi-tenant para controle operacional de retirada e devolução de chaves de laboratórios e periféricos institucionais.

## Tecnologias

- **Frontend e API:** Next.js 15 (App Router) + TypeScript + Tailwind CSS
- **Banco de Dados e Auth:** PostgreSQL 17 (Supabase) com Row-Level Security (RLS), chaves estrangeiras compostas multi-tenant e funções transacionais PL/pgSQL
- **Testes:** Vitest

## Como executar localmente

1. Copie `.env.example` para `.env.local` e preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
2. Instale as dependências:
   ```bash
   npm install
   ```
3. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```
4. Acesse:
   - Painel do Operador: `http://localhost:3000/login` e `http://localhost:3000/dashboard`
   - Autoatendimento Público (exemplo de instituição demo): `http://localhost:3000/upe-caruaru/retirada`

## Scripts

- `npm run dev` — servidor de desenvolvimento
- `npm test` — suíte de testes unitários e de regras de negócio
- `npm run typecheck` — verificação estática TypeScript
- `npm run build` — build de produção

## Banco de dados

As migrations SQL estão em [`supabase/migrations/`](./supabase/migrations) e os dados fictícios de demonstração em [`supabase/seed_demo.sql`](./supabase/seed_demo.sql).
