import type { Specialty, Modality } from './specialistRequest';

export type CatalogModality = { id: Modality; valor_centavos: number };
export type Specialist = {
  key: string; especialidade: Specialty; specialtyLabel: string; specialtyDescription?: string; nome_exibicao: string;
  credentials: string; initials: string; bio?: string; foto_url?: string; micro?: string;
  id?: number; agendavel: boolean; modalidades: CatalogModality[];
  /** Horários reais abertos pelo profissional (ISO, UTC), quando a vitrine informa. */
  horarios?: string[];
};
export type InterestModality = { id: Modality; valor_centavos?: number };
const API = 'https://triagem-api.onrender.com/api/especialistas/vitrine';
function boundedString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
export function professionalInitials(name: string): string {
  return name.replace(/^dr(?:a)?\.?(?:\s+|$)/i,'').trim().split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0]?.toUpperCase()).join('');
}
function validPhoto(value: unknown): string | undefined {
  const url = boundedString(value, 1500);
  // Public first-party HTTPS profile photos only; never load arbitrary trackers.
  return /^https:\/\/(?:arquivos\.)?consultaja24h\.com\.br\/(?:assets\/)?especialistas\/[a-z0-9_.-]+\.(?:jpe?g|png|webp)(?:\?v=[a-z0-9_.-]+)?$/i.test(url) ? url : undefined;
}
function priceCentavos(value: unknown): number | undefined {
  const p = boundedString(value, 40).replace(/^R\$\s*/i,'').replace(/\s/g,'');
  if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}$/.test(p)) return undefined;
  const cents = Number(p.replace(/\./g,'').replace(',',''));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : undefined;
}
/** An authoritative vitrine may intentionally return no doctors. Do not union fixed profiles. */
export function parseCatalog(data: unknown): Specialist[] {
  if (!data || typeof data !== 'object' || (data as {ok?: unknown}).ok !== true ||
      !Array.isArray((data as {especialistas?: unknown}).especialistas)) throw new Error('Catálogo inválido');
  const out: Specialist[] = [], seen = new Set<string>();
  for (const raw of (data as {especialistas: unknown[]}).especialistas.slice(0, 250)) {
    if (!raw || typeof raw !== 'object') continue;
    const d = raw as Record<string, unknown>;
    const especialidade = boundedString(d.key, 120);
    const specialtyLabel = boundedString(d.area, 120) || boundedString(d.specialty, 120);
    const specialtyDescription = boundedString(d.specialty, 160);
    const nome_exibicao = boundedString(d.name, 160);
    const credentials = boundedString(d.credentials, 160);
    const key = `${especialidade}:${nome_exibicao}:${credentials}`;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(especialidade) || seen.has(key) || !specialtyLabel || !nome_exibicao || !credentials) continue;
    const id = d.agendavel === true && typeof d.id === 'number' && Number.isSafeInteger(d.id) && d.id > 0 ? d.id : undefined;
    const modalidades: CatalogModality[] = [];
    if (Array.isArray(d.modalidades)) {
      for (const item of d.modalidades) {
        if (!item || typeof item !== 'object') continue;
        const m = item as Record<string, unknown>;
        if ((m.id !== 'chat' && m.id !== 'video') || m.disponivel === false ||
            typeof m.valor_centavos !== 'number' || !Number.isSafeInteger(m.valor_centavos) ||
            m.valor_centavos <= 0 || modalidades.some(x => x.id === m.id)) continue;
        modalidades.push({id:m.id,valor_centavos:m.valor_centavos});
      }
    }
    if (d.agendavel !== true && !modalidades.length && d.prices && typeof d.prices === 'object') {
      for (const mode of ['chat','video'] as const) {
        const cents = priceCentavos((d.prices as Record<string,unknown>)[mode]);
        if (cents !== undefined) modalidades.push({id:mode,valor_centavos:cents});
      }
    }
    const horarios = Array.isArray(d.horarios) ? d.horarios.filter((h): h is string => typeof h === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(h) && Number.isFinite(Date.parse(h))).slice(0, 12) : [];
    out.push({key, especialidade, specialtyLabel, specialtyDescription, nome_exibicao, credentials,
      initials:boundedString(d.initials, 4)||professionalInitials(nome_exibicao),
      bio:boundedString(d.bio, 2400)||undefined, micro:boundedString(d.micro, 300)||undefined,
      foto_url:validPhoto(d.photo), id, agendavel:d.agendavel===true && id!==undefined, modalidades, ...(horarios.length ? {horarios} : {})});
    seen.add(key);
  }
  return out;
}
export function resolveCatalog(catalog: Specialist[], state: 'loading'|'ready'|'error', fallback: Specialist[]): Specialist[] {
  return state === 'error' ? fallback : catalog;
}
export function specialtyOptions(catalog: Specialist[]): {id:Specialty; name:string}[] {
  const areas = new Map<Specialty,string>();
  for (const d of catalog) if (!areas.has(d.especialidade)) areas.set(d.especialidade,d.specialtyLabel);
  return [...areas].map(([id,name])=>({id,name}));
}
export function specialtyInterestOptions(catalog: Specialist[], specialty: Specialty|null): InterestModality[] {
  const people = catalog.filter(d=>d.especialidade===specialty);
  return (['chat','video'] as const).flatMap(id=>{
    const values = people.flatMap(d=>d.modalidades.filter(m=>m.id===id).map(m=>m.valor_centavos));
    return values.length ? [{id,valor_centavos:values.every(v=>v===values[0]) ? values[0] : undefined}] : [];
  });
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

const ANTECEDENCIA_MS = 40 * 60000;
/** Próximo horário real com pelo menos 40 minutos de antecedência (igual ao site). */
export function proximoHorario(d: Specialist, agora = Date.now()): string | undefined {
  return (d.horarios ?? []).filter(h => Date.parse(h) > agora + ANTECEDENCIA_MS).sort()[0];
}
// Horário de Brasília (sem horário de verão desde 2019): UTC-3 fixo, sem depender do Intl do aparelho.
const brasilia = (iso: string) => new Date(Date.parse(iso) - 3 * 3600000);
export function rotuloDia(iso: string, agora = Date.now()): string {
  const d = brasilia(iso), h = new Date(agora - 3 * 3600000), a = new Date(agora + 21 * 3600000);
  const mesmo = (x: Date, y: Date) => x.getUTCFullYear() === y.getUTCFullYear() && x.getUTCMonth() === y.getUTCMonth() && x.getUTCDate() === y.getUTCDate();
  if (mesmo(d, h)) return 'hoje';
  if (mesmo(d, a)) return 'amanhã';
  return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.getUTCDay()] + ', ' + String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0');
}
export function rotuloHora(iso: string): string {
  const d = brasilia(iso), m = d.getUTCMinutes();
  return String(d.getUTCHours()).padStart(2, '0') + 'h' + (m ? String(m).padStart(2, '0') : '');
}
export function menorPreco(d: Specialist): number | undefined {
  const v = d.modalidades.map(m => m.valor_centavos);
  return v.length ? Math.min(...v) : undefined;
}
