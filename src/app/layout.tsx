import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'KeyFlow — Gestão de Chaves e Periféricos Institucionais',
  description:
    'Plataforma SaaS multi-tenant para controle operacional de retirada e devolução de chaves de laboratórios e periféricos institucionais.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
