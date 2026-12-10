import Link from 'next/link';
import { ArrowRight, KeyRound, QrCode } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col items-center gap-3">
          <img
            src="/logo-keyflow.jpg"
            alt="Logo KeyFlow"
            className="h-20 w-20 rounded-xl object-cover border border-slate-200"
          />
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/upe-caruaru/retirada"
              className="text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-2"
            >
              Totem de Autoatendimento
            </Link>
            <Link
              href="/cadastrar-instituicao"
              className="text-sm font-medium text-blue-700 hover:text-blue-900 px-3 py-2"
            >
              Cadastrar Instituição
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
            >
              <span>Painel do Operador</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="space-y-6 text-center">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
            Controle institucional de retirada e devolução de chaves de laboratórios e periféricos.
          </h1>

          <p className="text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
            Rastreabilidade completa desde a solicitação por CPF no balcão até a confirmação
            presencial, controle individual de cabos e controles, bloqueio/desbloqueio automático
            por atraso e trilha de auditoria imutável.
          </p>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              <KeyRound className="h-4 w-4" />
              <span>Acessar Painel Operacional</span>
            </Link>
            <Link
              href="/upe-caruaru/retirada"
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <QrCode className="h-4 w-4 text-blue-600" />
              <span>Abrir Autoatendimento (UPE Caruaru)</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
