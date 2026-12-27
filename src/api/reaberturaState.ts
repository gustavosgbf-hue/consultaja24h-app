export type ReaberturaStatus = 'disponivel' | 'pendente' | 'aceita' | 'recusada' | 'expirada' | 'indisponivel';
export type ReaberturaPaciente = {
  status: ReaberturaStatus;
  pode_solicitar: boolean;
  chat_aberto: boolean;
  solicitada_em?: string | null;
  decidida_em?: string | null;
  prazo_em?: string | null;
};
const estados = new Set<ReaberturaStatus>(['disponivel', 'pendente', 'aceita', 'recusada', 'expirada', 'indisponivel']);
export function parseReabertura(data: unknown): ReaberturaPaciente | null {
  if (!data || typeof data !== 'object') return null;
  const raw = data as { ok?: unknown; reabertura?: unknown };
  if (raw.ok !== true || !raw.reabertura || typeof raw.reabertura !== 'object') return null;
  const item = raw.reabertura as Partial<ReaberturaPaciente>;
  if (!estados.has(item.status as ReaberturaStatus)
      || typeof item.pode_solicitar !== 'boolean'
      || typeof item.chat_aberto !== 'boolean') return null;
  return {
    status: item.status as ReaberturaStatus,
    pode_solicitar: item.status === 'disponivel' && item.pode_solicitar === true && !item.chat_aberto,
    chat_aberto: item.status === 'aceita' && item.chat_aberto === true,
    solicitada_em: typeof item.solicitada_em === 'string' ? item.solicitada_em : null,
    decidida_em: typeof item.decidida_em === 'string' ? item.decidida_em : null,
    prazo_em: typeof item.prazo_em === 'string' ? item.prazo_em : null,
  };
}
export function chatSomenteLeitura(estado: ReaberturaPaciente | null, historico: boolean): boolean {
  return historico && estado?.chat_aberto !== true;
}
export function idPushReabertura(data: Record<string, unknown>): number | null {
  const raw = data.atendimentoId;
  if (data.kind !== 'reabertura' || (typeof raw !== 'number' && typeof raw !== 'string')) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// Canonical attendance status remains closed throughout an accepted reopening.
// Explicit old API unsupported (null) retains original closure behavior.
// A transient error is not proof of an original closure: do not repeat optional prompts.
export async function classificarEncerramento(
  atendimentoId: number,
  carregar: (id: number) => Promise<ReaberturaPaciente | null>,
  timeoutMs = 2500,
): Promise<'original' | 'reabertura' | 'incerto'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const estado = await Promise.race([
      carregar(atendimentoId),
      new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), timeoutMs); }),
    ]);
    if (estado === undefined) return 'incerto';
    return estado?.status === 'aceita' ? 'reabertura' : 'original';
  } catch {
    return 'incerto';
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
