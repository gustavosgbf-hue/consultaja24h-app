/** Slug from the published specialty catalog; backend validates the published area. */
export type Specialty = string;
export type Modality = 'chat' | 'video';
export type Period = 'manha' | 'tarde' | 'noite' | 'qualquer';
export type RequestBody = { especialidade: Specialty; modalidade: Modality; nome: string; contato: string; preferencia: Period; consentimento: true; request_id: string; especialista_id?: number };
const API = 'https://triagem-api.onrender.com/api/especialistas/solicitacoes';

export function validContact(contact: string) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return contact.length <= 254;
  if (!/^\+?[\d ().-]+$/.test(contact)) return false;
  const n = contact.replace(/\D/g, '');
  const local = n.startsWith('55') && (n.length === 12 || n.length === 13) ? n.slice(2) : n;
  return /^[1-9][0-9][2-9][0-9]{7,8}$/.test(local);
}

export async function submitRequest(body: RequestBody): Promise<'ok' | 'invalid' | 'retry' | 'unavailable'> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch(API, {method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:controller.signal});
    const data = await response.json();
    if (response.ok && data?.ok === true && data.id === body.request_id && data.status === 'pendente') return 'ok';
    if (response.status === 409 && data?.code === 'ESPECIALISTA_INDISPONIVEL') return 'unavailable';
    return response.status === 400 || response.status === 422 ? 'invalid' : 'retry';
  } catch { return 'retry'; }
  finally { clearTimeout(timeout); }
}

