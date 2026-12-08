export function normalizarCpf(cpf: string | null | undefined): string {
  return (cpf ?? '').replace(/\D/g, '');
}

export function validarCpf(cpfBruto: string | null | undefined): boolean {
  const cpf = normalizarCpf(cpfBruto);
  if (!/^\d{11}$/.test(cpf)) {
    return false;
  }

  if (/^(\d)\1{10}$/.test(cpf)) {
    return false;
  }

  let soma = 0;
  for (let i = 0; i < 9; i++) {
    soma += Number(cpf[i]) * (10 - i);
  }
  let resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  if (resto !== Number(cpf[9])) {
    return false;
  }

  soma = 0;
  for (let i = 0; i < 10; i++) {
    soma += Number(cpf[i]) * (11 - i);
  }
  resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;

  return resto === Number(cpf[10]);
}

export function mascararCpf(cpfBruto: string | null | undefined): string {
  const cpf = normalizarCpf(cpfBruto);
  if (cpf.length !== 11) {
    return 'ANONIMIZADO';
  }
  return `***.***.***-${cpf.slice(-2)}`;
}

export function formatarCpfCompleto(cpfBruto: string | null | undefined): string {
  const cpf = normalizarCpf(cpfBruto);
  if (cpf.length !== 11) {
    return 'ANONIMIZADO';
  }
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9, 11)}`;
}

export function mascararNomePublico(nome: string | null | undefined): string {
  const limpo = (nome ?? '').trim();
  if (!limpo) return 'Usuário';
  const partes = limpo.split(/\s+/);
  if (partes.length === 1) return partes[0];
  const ultimo = partes[partes.length - 1];
  return `${partes[0]} ${ultimo[0].toUpperCase()}.`;
}
