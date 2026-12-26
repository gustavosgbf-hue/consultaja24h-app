import type { Specialty, Modality } from './specialistRequest';

export type CatalogModality = { id: Modality; valor_centavos: number };
export type Specialist = {
  id: number; especialidade: Specialty; nome_exibicao: string;
  crm: string; uf: string; rqe: string; bio?: string; foto_url?: string;
  modalidades: CatalogModality[];
};

const API = 'https://triagem-api.onrender.com/api/especialistas/v4/catalogo';
const SPECIALTIES: Specialty[] = ['endocrinologia', 'psiquiatria', 'ginecologia', 'ortopedia'];
function boundedString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Accept only the dedicated V4 response, never infer V4 status from legacy profiles. */
export function parseCatalog(data: unknown): Specialist[] {
  if (!data || typeof data !== 'object' || (data as {ok?: unknown}).ok !== true ||
      !Array.isArray((data as {especialistas?: unknown}).especialistas)) throw new Error('Catálogo inválido');
  const videoLiberado = (data as {video_liberado?: unknown}).video_liberado === true;
  const out: Specialist[] = [], seen = new Set<number>();
  const list = (data as {especialistas: unknown[]}).especialistas;
  for (const raw of list.slice(0, 250)) {
    if (!raw || typeof raw !== 'object') continue;
    const d = raw as Record<string, unknown>;
    const id = d.id, specialty = d.especialidade;
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || seen.has(id) ||
        !SPECIALTIES.includes(specialty as Specialty)) continue;
    const nome_exibicao = boundedString(d.nome_exibicao, 160);
    const crm = boundedString(d.crm, 30);
    const uf = boundedString(d.uf, 2).toUpperCase();
    const rqe = boundedString(d.rqe, 30);
    if (!nome_exibicao || !crm || !/^[A-Z]{2}$/.test(uf) || !rqe) continue;
    const modalidades: CatalogModality[] = [];
    if (Array.isArray(d.modalidades)) {
      for (const item of d.modalidades) {
        if (!item || typeof item !== 'object') continue;
        const m = item as Record<string, unknown>;
        if ((m.id !== 'chat' && m.id !== 'video') || m.disponivel === false || (m.id === 'video' && !videoLiberado) ||
            typeof m.valor_centavos !== 'number' || !Number.isSafeInteger(m.valor_centavos) ||
            m.valor_centavos <= 0 || modalidades.some(x => x.id === m.id)) continue;
        modalidades.push({id:m.id,valor_centavos:m.valor_centavos});
      }
    }
    const rawPhoto = boundedString(d.foto_url, 1500);
    // Never load arbitrary URLs supplied by a profile. Only first-party HTTPS photos.
    const photoMatch = /^https:\/\/arquivos\.consultaja24h\.com\.br\/especialistas\/(\d+)_\d+\.(jpg|jpeg|png|webp)$/i.exec(rawPhoto);
    const foto_url = photoMatch && Number(photoMatch[1]) === id
      ? rawPhoto : undefined;
    out.push({id, especialidade:specialty as Specialty, nome_exibicao, crm, uf, rqe,
      bio:boundedString(d.bio, 1200)||undefined, foto_url, modalidades});
    seen.add(id);
  }
  return out;
}

export async function fetchSpecialistCatalog(): Promise<Specialist[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(API, {headers:{Accept:'application/json'},signal:controller.signal});
    if (!response.ok) throw new Error('Catálogo indisponível');
    return parseCatalog(await response.json());
  } finally { clearTimeout(timeout); }
}
export function formatCentavos(value: number): string {
  return 'R$ ' + (value / 100).toFixed(2).replace('.', ',');
}
