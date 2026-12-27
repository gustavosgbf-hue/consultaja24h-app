import { getSessionToken } from '../auth/session';
import { chaveDoAtendimento } from '../auth/guestAccess';
import * as FileSystem from 'expo-file-system/legacy';
import { parseReabertura, type ReaberturaPaciente } from './reaberturaState';

const API_BASE_URL = 'https://triagem-api.onrender.com';

export type MensagemChatV2 = {
  id: number;
  atendimento_id: number;
  autor: 'paciente' | 'medico';
  texto: string;
  arquivo_url?: string | null;
  arquivo_tipo?: string | null;
  arquivo_nome?: string | null;
  criado_em: string;
  reply_to_id?: number | null;
  lido_paciente_em?: string | null;
  lido_medico_em?: string | null;
};

export type UploadChatPaciente = {
  uri: string;
  name: string;
  type: string;
};

// Paciente logado: sessão. Visitante que pagou: chave do próprio atendimento.
async function credenciais(atendimentoId: number): Promise<Record<string, string>> {
  const value = await getSessionToken();
  if (value) return { Authorization: `Bearer ${value}` };
  const chave = await chaveDoAtendimento(atendimentoId);
  if (chave) return { 'X-Atendimento-Chave': chave };
  throw new Error('Sessão não encontrada');
}

async function parseJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Erro ao acessar o servidor');
  }
  return data as T;
}

function urlReabertura(atendimentoId: number) {
  return API_BASE_URL + '/api/atendimento/' + encodeURIComponent(String(atendimentoId)) + '/reabertura';
}

export async function carregarReaberturaPaciente(atendimentoId: number): Promise<ReaberturaPaciente | null> {
  const auth = await credenciais(atendimentoId);
  const response = await fetch(urlReabertura(atendimentoId), { headers: auth });
  // Compatível com a API anterior: não mostrar opção sem suporte explícito.
  if ([404, 405, 501].includes(response.status)) return null;
  const estado = parseReabertura(await parseJson<unknown>(response));
  if (!estado) throw new Error('Estado de reabertura inválido.');
  return estado;
}

export async function solicitarReaberturaPaciente(atendimentoId: number): Promise<ReaberturaPaciente> {
  const auth = await credenciais(atendimentoId);
  const response = await fetch(urlReabertura(atendimentoId), {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ motivo: 'falha_comunicacao' }),
  });
  const estado = parseReabertura(await parseJson<unknown>(response));
  if (!estado) throw new Error('Não foi possível confirmar a solicitação. Atualize a conversa antes de tentar novamente.');
  return estado;
}

export async function carregarChatPacienteV2(atendimentoId: number) {
  const auth = await credenciais(atendimentoId);
  const response = await fetch(
    `${API_BASE_URL}/api/paciente/atendimento/${encodeURIComponent(String(atendimentoId))}/chat-v2`,
    { headers: auth },
  );
  if (response.status === 401) throw new Error('Sessão expirada');
  return parseJson<{
    ok: boolean;
    atendimento: { id: number; status?: string | null; medico_nome?: string | null };
    mensagens: MensagemChatV2[];
  }>(response);
}

export async function enviarMensagemChatPacienteV2(
  atendimentoId: number,
  texto: string,
  replyToId?: number | null,
) {
  const auth = await credenciais(atendimentoId);
  const response = await fetch(
    `${API_BASE_URL}/api/paciente/atendimento/${encodeURIComponent(String(atendimentoId))}/chat-v2`,
    {
      method: 'POST',
      headers: {
        ...auth,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        texto,
        reply_to_id: replyToId || null,
      }),
    },
  );
  if (response.status === 401) throw new Error('Sessão expirada');
  return parseJson<{ ok: boolean; mensagem: MensagemChatV2 }>(response);
}

export async function enviarAnexoChatPacienteV2(
  atendimentoId: number,
  arquivo: UploadChatPaciente,
  replyToId?: number | null,
) {
  const auth = await credenciais(atendimentoId);
  const result = await FileSystem.uploadAsync(
    `${API_BASE_URL}/api/paciente/atendimento/${encodeURIComponent(String(atendimentoId))}/upload-v2`,
    arquivo.uri,
    {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: 'arquivo',
      mimeType: arquivo.type || 'application/octet-stream',
      headers: auth,
      parameters: replyToId ? { reply_to_id: String(replyToId) } : {},
    },
  );

  let data: any = {};
  try {
    data = result.body ? JSON.parse(result.body) : {};
  } catch {
    data = {};
  }

  if (result.status === 401) throw new Error('Sessão expirada');
  if (result.status < 200 || result.status >= 300) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Não foi possível enviar o arquivo.');
  }

  return data as { ok: boolean; mensagem: MensagemChatV2 };
}
