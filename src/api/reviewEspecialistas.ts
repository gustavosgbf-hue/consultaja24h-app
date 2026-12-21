import { getSessionToken } from '../auth/session';
const base = 'https://triagem-api.onrender.com/api/paciente/especialistas/review';
export async function acessoEspecialistasReview(): Promise<boolean> {
  try {
    const token = await getSessionToken();
    if (!token) return false;
    const r = await fetch(base, {headers:{Authorization:'Bearer '+token,'Cache-Control':'no-store'}});
    if (!r.ok) return false;
    const d = await r.json();
    return d.ok === true && d.enabled === true;
  } catch { return false; }
}
export async function chamadaVideoReview(id:string,k:string,caminho:string,metodo='GET',corpo?:object) {
  const token=await getSessionToken();
  if(!token) throw Object.assign(new Error('Sessão expirada'),{status:401});
  const r=await fetch(base+'/video/'+encodeURIComponent(id)+'/'+caminho,{
    method:metodo,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Teste-Chave':k},
    body:corpo?JSON.stringify(corpo):undefined,
  });
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw Object.assign(new Error(d.error||'Acesso ao teste indisponível.'),{status:r.status});
  return d;
}
