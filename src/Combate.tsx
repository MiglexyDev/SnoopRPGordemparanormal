import {confirmar} from './dialogos';
import {useEffect,useRef,useState} from 'react';
import {db,run} from './supabase';
import {Char} from './regras';
import {useDados} from './dados';
import {Foe,FichaAmeaca,periciasDe} from './Ameacas';

type P={id:string;name:string;init:number|null;charId?:string;foe?:Foe;pv?:number};
type State={round:number;current:string;since:number;list:P[]};

const place=(list:P[],p:P)=>{const rest=list.filter(x=>x.id!==p.id);
  const i=p.init===null?-1:rest.findIndex(x=>x.init===null||x.init<p.init!);
  rest.splice(i<0?rest.length:i,0,p);return rest};

export default function Combate({campaign,chars,hidden}:{campaign:string;chars:Char[];hidden:boolean}){
  const [s,setS]=useState<State|null>();
  const [foes,setFoes]=useState<Foe[]>([]);
  const [aberto,setAberto]=useState<string>();
  const {rolls,roll}=useDados();
  const ref=useRef<State|null>(null), queue=useRef(Promise.resolve());
  const commit=(n:State|null)=>{ref.current=n;setS(n);
    queue.current=queue.current.then(async()=>{await run(n?db.from('combats').upsert({campaign_id:campaign,state:n}):db.from('combats').delete().eq('campaign_id',campaign))}).catch(()=>{})};
  useEffect(()=>{
    db.from('combats').select('state').eq('campaign_id',campaign).maybeSingle().then(({data})=>{ref.current=data?.state??null;setS(ref.current)});
    db.from('homebrew').select().eq('campaign_id',campaign).eq('kind','ameaca').order('name').then(({data})=>setFoes((data??[]) as Foe[]));
  },[campaign]);
  // Quando um jogador rola Iniciativa, ele entra sozinho na ordem.
  useEffect(()=>{
    const now=ref.current;if(!now)return;
    const novas=rolls.filter(r=>r.campaign_id===campaign&&r.id>now.since&&r.label.endsWith(': Iniciativa')).reverse();
    let list=now.list;
    for(const p of now.list){const r=p.init===null&&novas.find(x=>x.character_id===p.charId);if(r)list=place(list,{...p,init:r.total})}
    if(list!==now.list){const started=now.list.some(p=>p.id===now.current&&p.init!==null);
      commit({...now,list,current:now.round===1&&!started?list[0].id:now.current})}
  },[rolls,s===undefined]);
  if(s===undefined)return <p>Carregando combate…</p>;
  const start=()=>{const list=chars.map(c=>({id:c.id,charId:c.id,name:c.name,init:null}));
    commit({round:1,current:list[0]?.id??'',since:rolls[0]?.id??0,list})};
  if(!s)return <><h2>Combate</h2><button className="cta" onClick={start}>Iniciar combate</button></>;
  const update=(f:(n:State)=>Partial<State>)=>{const n=ref.current;if(n)commit({...n,...f(n)})};
  const change=(id:string,v:Partial<P>,sort=false)=>update(n=>{const p={...n.list.find(x=>x.id===id)!,...v};
    return {list:sort?place(n.list,p):n.list.map(x=>x.id===id?p:x)}});
  const step=(d:number)=>update(n=>{if(!n.list.length)return {};
    let i=n.list.findIndex(x=>x.id===n.current)+d,round=n.round;
    if(i>=n.list.length){i=0;round++}
    if(i<0){if(round===1)return {};i=n.list.length-1;round--}
    return {round,current:n.list[i].id}});
  const move=(i:number,d:number)=>update(n=>{const list=[...n.list];if(!list[i+d])return {};[list[i],list[i+d]]=[list[i+d],list[i]];return {list}});
  const remove=(i:number)=>update(n=>{const list=n.list.filter((_,j)=>j!==i);
    return {list,current:n.list[i].id===n.current?list[i%list.length]?.id??'':n.current}});
  const add=async(f:Foe)=>{
    const ini=periciasDe(f.data).find(x=>x.name==='Iniciativa');
    const init=await run(db.rpc('roll_init',{p_qt:ini?.dados??f.data.num?.AGI??1})) as number;
    update(n=>{const count=n.list.filter(p=>p.foe?.id===f.id).length;
      const p:P={id:crypto.randomUUID(),name:`${f.name} ${count+1}`,foe:f,pv:f.data.num?.PV??0,init:init+(ini?.bonus??0)};
      return {list:place(n.list,p),current:n.current||p.id}})};
  return <section>
    <h2>Combate: rodada {s.round}</h2>
    <div className="botoes"><button onClick={()=>step(-1)}>Turno anterior</button><button className="cta" onClick={()=>step(1)}>Próximo turno</button>
      <button className="remover" onClick={async()=>{if(await confirmar('Encerrar o combate?'))commit(null)}}>Encerrar</button></div>
    {s.list.map((p,i)=><div key={p.id} className={'turno'+(p.id===s.current?' atual':'')}>
      <div className="row"><b>{p.id===s.current?'▶ ':''}{p.name}</b>
        {p.foe&&<button onClick={()=>setAberto(aberto===p.id?undefined:p.id)}>PV {p.pv}/{p.foe.data.num?.PV??0}</button>}
        {p.charId&&p.init===null&&<button onClick={()=>roll('roll_skill',{p_char:p.charId,p_skill:'Iniciativa',p_hidden:false})}>Rolar por ele</button>}
        <input className="n" key={String(p.init)} type="number" aria-label="Iniciativa" placeholder="?" defaultValue={p.init??''}
          onBlur={e=>{const v=e.target.value===''?null:Number(e.target.value);if(v!==p.init)change(p.id,{init:v},true)}}/>
        <button aria-label="Subir" onClick={()=>move(i,-1)}>↑</button><button aria-label="Descer" onClick={()=>move(i,1)}>↓</button>
        <button onClick={()=>remove(i)}>Tirar</button></div>
      {p.foe&&aberto===p.id&&<FichaAmeaca foe={p.foe} titulo={p.name} campaign={campaign} hidden={hidden} pv={p.pv??0} onPv={pv=>change(p.id,{pv})}/>}
    </div>)}
    <h3>Adicionar ameaça</h3>
    {!foes.length&&<p>Crie ameaças na página <a href="#/ameacas">Ameaças</a> primeiro.</p>}
    <div className="botoes">{foes.map(f=><button key={f.id} onClick={()=>add(f)}>+ {f.name}</button>)}</div>
  </section>;
}
