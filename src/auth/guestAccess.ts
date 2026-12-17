// Acesso do visitante (sem login) a UMA consulta: a chave que o servidor emite
// quando o atendimento é criado. Ela só abre aquele atendimento (status, triagem
// e chat), nunca o histórico. Fica no armazenamento seguro do aparelho para o
// paciente conseguir voltar à consulta se o app fechar durante o Pix.
// Não guarda sintomas: a queixa só existe na memória até ir para a triagem.
import * as SecureStore from 'expo-secure-store';

const KEY = 'cj24h_guest_access';
const VALIDADE_MS = 48 * 60 * 60 * 1000;

export type AcessoVisitante = {
  atendimentoId: number;
  chave: string;
  criadoEm: number;
  // Titular (quem paga) e paciente, para retomar a consulta sem pedir de novo.
  nome?: string;
  cpf?: string;
  tel?: string;
  email?: string;
  nascimento?: string;
  paraTerceiro?: boolean;
  pacienteNome?: string;
  pacienteCpf?: string;
  pacienteNascimento?: string;
};

let memoria: AcessoVisitante | null = null;
let carregado = false;

async function gravar(a: AcessoVisitante | null) {
  memoria = a;
  carregado = true;
  try {
    if (a) {
      await SecureStore.setItemAsync(KEY, JSON.stringify(a), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    } else {
      await SecureStore.deleteItemAsync(KEY);
    }
  } catch {
    // Sem armazenamento seguro, a chave continua valendo enquanto o app estiver aberto.
  }
}

export async function lerAcessoVisitante(): Promise<AcessoVisitante | null> {
  if (!carregado) {
    carregado = true;
    try {
      const raw = await SecureStore.getItemAsync(KEY);
      const a = raw ? JSON.parse(raw) as AcessoVisitante : null;
      memoria = a && a.atendimentoId && a.chave ? a : null;
    } catch {
      memoria = null;
    }
  }
  if (memoria && Date.now() - memoria.criadoEm > VALIDADE_MS) {
    await gravar(null);
  }
  return memoria;
}

// Dados informados antes de o atendimento existir; entram junto com a chave.
let dadosPendentes: Partial<AcessoVisitante> = {};
export function prepararAcessoVisitante(dados: Partial<AcessoVisitante>) {
  dadosPendentes = dados;
}

// Chamado quando o servidor devolve a chave de um atendimento novo.
export async function registrarChaveVisitante(atendimentoId: number, chave: string) {
  if (!atendimentoId || !/^[A-Za-z0-9_-]{20,100}$/.test(chave)) return;
  const atual = await lerAcessoVisitante();
  const base = atual && atual.atendimentoId === atendimentoId ? atual : {};
  await gravar({ ...base, ...dadosPendentes, atendimentoId, chave, criadoEm: Date.now() } as AcessoVisitante);
}

export async function completarAcessoVisitante(dados: Partial<AcessoVisitante>) {
  const atual = await lerAcessoVisitante();
  if (!atual) return;
  await gravar({ ...atual, ...dados, atendimentoId: atual.atendimentoId, chave: atual.chave });
}

export async function chaveDoAtendimento(atendimentoId: number) {
  const a = await lerAcessoVisitante();
  return a && a.atendimentoId === atendimentoId ? a.chave : null;
}

export async function limparAcessoVisitante() {
  await gravar(null);
}
