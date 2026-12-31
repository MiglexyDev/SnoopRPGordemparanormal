// Histórico de rolagens, sons e o aviso de crítico (vale para o site inteiro).
import {createContext,useCallback,useContext,useEffect,useRef,useState,ReactNode} from 'react';
import {db,run} from './supabase';

export type Roll={id:number;campaign_id:string;character_id:string|null;user_id:string;who:string;color:string;label:string;
  dice:number[];bonus:number;total:number;keep:'alto'|'baixo'|null;crit:boolean;detail:string;hidden:boolean;created_at:string};

const sons={dado:new Audio('som/dado.mp3'),critico:new Audio('som/critico.mp3')};
let mudo=false;
try{mudo=localStorage.getItem('snoop-mudo')==='1'}catch{/* sem armazenamento */}
function tocar(k:keyof typeof sons){
  if(mudo)return;
  sons[k].currentTime=0;
  sons[k].play().catch(()=>{}); // o navegador só libera som depois do primeiro clique
}

type Ctx={rolls:Roll[];refresh:()=>Promise<void>;roll:(fn:string,args:object)=>Promise<void>;mute:boolean;setMute:(m:boolean)=>void};
const FeedCtx=createContext<Ctx>(null!);
export const useDados=()=>useContext(FeedCtx);

export function DadosProvider({uid,children}:{uid:string;children:ReactNode}){
  const [rolls,setRolls]=useState<Roll[]>([]);
  const [aviso,setAviso]=useState<Roll|null>(null);
  const [mute,setM]=useState(mudo);
  const last=useRef<number|null>(null);
  const refresh=useCallback(async()=>{
    const {data}=await db.from('dice_rolls').select().order('id',{ascending:false}).limit(60);
    if(!data)return;
    const list=data as Roll[], top=list[0]?.id??0;
    if(last.current!==null){
      // só toca para rolagens que acabaram de acontecer (não ao reabrir a aba depois de horas)
      const c=list.find(r=>r.id>last.current!&&r.crit&&Date.now()-Date.parse(r.created_at)<30000);
      if(c){tocar('critico');setAviso(c)}
    }
    last.current=Math.max(top,last.current??0);
    setRolls(list);
  },[]);
  useEffect(()=>{
    refresh();
    const canal=db.channel('rolagens-'+Math.random().toString(36).slice(2)).on('postgres_changes',{event:'INSERT',schema:'public',table:'dice_rolls'},()=>{refresh()}).subscribe();
    const t=setInterval(refresh,4000); // reserva caso o tempo real esteja desligado
    return()=>{clearInterval(t);db.removeChannel(canal)};
  },[uid,refresh]);
  useEffect(()=>{if(!aviso)return;const t=setTimeout(()=>setAviso(null),4000);return()=>clearTimeout(t)},[aviso]);
  const roll=async(fn:string,args:object)=>{tocar('dado');await run(db.rpc(fn,args));await refresh()};
  const setMute=(m:boolean)=>{mudo=m;setM(m);try{localStorage.setItem('snoop-mudo',m?'1':'0')}catch{/* ignora */}};
  return <FeedCtx.Provider value={{rolls,refresh,roll,mute,setMute}}>
    {children}
    {aviso&&<div className="aviso" role="status" style={{borderColor:aviso.color}}>
      <b>CRÍTICO!</b><span>{aviso.who} · {aviso.label} = {aviso.total}</span></div>}
  </FeedCtx.Provider>;
}

export const D20=({size=18}:{size?:number})=>
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 7l5 8.5H7zM12 2v5M3 7l4 8.5M21 7l-4 8.5M3 17l4-1.500M21 17l-4-1.500M12 22l-5-6.500M12 22l5-6.500"/></svg>;

function faces(r:Roll){
  if(!r.keep)return r.dice.join(', ');
  const kept=r.total-r.bonus;let usado=false;
  return r.dice.map(d=>{if(!usado&&d===kept){usado=true;return String(d)}return d+'d'}).join(', ');
}

export function RollCard({r}:{r:Roll}){
  return <div className={'roll'+(r.crit?' crit':'')}>
    <div className="who">{r.who}{r.hidden&&' · oculta'}</div>
    <div className="box" style={{borderColor:r.color}}>
      <span className="hex" style={{background:r.color}}/>
      <div><b>{r.label}</b>
        <small>[{faces(r)}]{r.bonus?` ${r.bonus>0?'+':'−'} ${Math.abs(r.bonus)}`:''}</small>
        {r.detail&&<small>{r.detail}</small>}</div>
      <strong>{r.total}</strong>
    </div>
    <time>{new Date(r.created_at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}</time>
  </div>;
}

export function Feed({campaign}:{campaign:string}){
  const {rolls,mute,setMute}=useDados();
  const list=rolls.filter(r=>r.campaign_id===campaign);
  return <div className="feed">
    <header><h3>Rolagens</h3><label className="check"><input type="checkbox" checked={!mute} onChange={e=>setMute(!e.target.checked)}/> som</label></header>
    {!list.length&&<p>Nenhuma rolagem ainda.</p>}
    {list.map(r=><RollCard key={r.id} r={r}/>)}
  </div>;
}
