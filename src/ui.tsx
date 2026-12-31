// Peças usadas em várias páginas.
import {editarImagem} from './editor';
import {useEffect,useState,FormEvent,ReactNode,InputHTMLAttributes} from 'react';
import {db,run} from './supabase';

export type Campaign={id:string;name:string;description:string;status:string;photo?:string};
export type Ctx={uid:string};

export const go=(path:string)=>{location.hash=path};
export function useRoute(){
  const read=()=>location.hash.replace(/^#\/?/,'').split('/');
  const [r,setR]=useState(read);
  useEffect(()=>{const f=()=>{setR(read());window.scrollTo(0,0)};addEventListener('hashchange',f);return()=>removeEventListener('hashchange',f)},[]);
  return r;
}
export const field=(e:FormEvent<HTMLFormElement>,n:string)=>String(new FormData(e.currentTarget).get(n)??'').trim();

/** Campanhas do usuário e o papel dele em cada uma. */
export function useCampanhas(uid:string){
  const [list,setList]=useState<(Campaign&{role:string})[]|null>(null);
  const load=async()=>{
    const [c,m]=await Promise.all([
      run(db.from('campaigns').select().order('created_at')),
      run(db.from('campaign_members').select('campaign_id,role').eq('user_id',uid))]) as [Campaign[],{campaign_id:string;role:string}[]];
    setList(c.map(x=>({...x,role:m.find(y=>y.campaign_id===x.id)?.role??''})));
  };
  useEffect(()=>{load()},[uid]);
  return {list,load};
}
export const mestre=(role?:string)=>role==='mestre'||role==='proprietario';

export async function nomes(ids:string[]):Promise<Record<string,string>>{
  if(!ids.length)return {};
  const {data}=await db.from('profiles').select('id,display_name').in('id',[...new Set(ids)]);
  return Object.fromEntries((data??[]).map((p:{id:string;display_name:string})=>[p.id,p.display_name]));
}

/** Abre o editor de imagem e devolve o resultado pronto para o banco. */
export const lerImagem=editarImagem;

export function Foto({src,onPick,size=72,label='Foto'}:{src?:string;onPick?:(url:string)=>void;size?:number;label?:string}){
  const img=src?<img src={src} alt="" width={size} height={size}/>:<span className="sem-foto" style={{width:size,height:size}}>{label}</span>;
  if(!onPick)return img;
  return <label className="foto" title="Trocar imagem">{img}
    <input type="file" accept="image/*" aria-label={label} onChange={async e=>{const f=e.target.files?.[0];if(f)onPick(await lerImagem(f))}}/></label>;
}

export function Barra({label,cls,value,max,onChange}:{label:string;cls:string;value:number;max:number;onChange?:(v:number)=>void}){
  const pct=max>0?Math.max(0,Math.min(100,value/max*100)):0;
  const b=(d:number,t:string)=><button type="button" disabled={!onChange} aria-label={`${label} ${d>0?'+':''}${d}`} onClick={()=>onChange!(value+d)}>{t}</button>;
  return <div className="barra-wrap"><small>{label}</small>
    <div className={'barra '+cls}><i style={{width:pct+'%'}}/>{b(-5,'«')}{b(-1,'‹')}
      <span><input type="number" aria-label={label+' atual'} disabled={!onChange} value={value} onChange={e=>onChange!(Number(e.target.value))}/> / {max}</span>
      {b(1,'›')}{b(5,'»')}</div></div>;
}

export function Abas({abas,atual,set}:{abas:string[];atual:string;set:(a:string)=>void}){
  return <nav className="abas">{abas.map(a=><button type="button" key={a} className={a===atual?'on':''} onClick={()=>set(a)}>{a}</button>)}</nav>;
}

export function Pagina({titulo,acoes,children,larga}:{titulo:string;acoes?:ReactNode;children:ReactNode;larga?:boolean}){
  return <main className={larga?'larga':''}><header className="titulo"><h1>{titulo}</h1><div>{acoes}</div></header>{children}</main>;
}

/** Campo numérico que deixa digitar "-1" sem virar 0 no meio. */
export function Num({value,onChange,...rest}:{value:number;onChange:(v:number)=>void}&Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'>){
  const [rascunho,setRascunho]=useState<string|null>(null);
  return <input {...rest} type="number" value={rascunho??value} onBlur={()=>setRascunho(null)}
    onChange={e=>{const t=e.target.value;setRascunho(t);if(t!=='')onChange(Number(t))}}/>;
}
