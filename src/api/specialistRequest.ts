export type Specialty = 'endocrinologia' | 'psiquiatria' | 'ginecologia';
export type Modality = 'chat' | 'video';
export type Period = 'manha' | 'tarde' | 'noite' | 'qualquer';
export type RequestBody = { especialidade: Specialty; modalidade: Modality; nome: string; contato: string; preferencia: Period; consentimento: true; request_id: string };
const API = 'https://triagem-api.onrender.com/api/especialistas/solicitacoes';

export function validContact(contact: string) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return contact.length <= 254;
  if (!/^\+?[\d ().-]+$/.test(contact)) return false;
  const n = contact.replace(/\D/g, '');
  return n.length === 10 || n.length === 11 || (n.startsWith('55') && (n.length === 12 || n.length === 13));
}

export async function submitRequest(body: RequestBody): Promise<'ok' | 'invalid' | 'retry'> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch(API, {method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:controller.signal});
    const data = await response.json();
    if (response.ok && data?.ok === true && data.id && data.status === 'pendente') return 'ok';
    return response.status === 400 || response.status === 422 ? 'invalid' : 'retry';
  } catch { return 'retry'; }
  finally { clearTimeout(timeout); }
}

