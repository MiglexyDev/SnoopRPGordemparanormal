import {useEffect,useState} from 'react';
import {db,run} from './supabase';
import {Char,ATTR,SKILLS,calcular} from './regras';
import {Barra,Foto,Pagina,go,mestre} from './ui';
import {Feed,useDados} from './dados';
import Combate from './Combate';

export default function Escudo({id,uid}:{id:string;uid:string}){
  const [role,setRole]=useState<string|null>();
  const [chars,setChars]=useState<Char[]>([]);
  const [hidden,setHidden]=useState(true);
  const {roll}=useDados();
  const load=async()=>{const {data}=await db.from('characters').select().eq('campaign_id',id).eq('archived',false).order('name');if(data)setChars(data as Char[])};
  useEffect(()=>{
    db.from('campaign_members').select('role').eq('campaign_id',id).eq('user_id',uid).maybeSingle().then(({data})=>setRole(data?.role??null));
    load();const t=setInterval(load,4000);return()=>clearInterval(t)},[id]);
  if(role===undefined)return <main><p>Carregando…</p></main>;
  if(!mestre(role??''))return <Pagina titulo="Escudo do Mestre"><p>Só o mestre acessa o escudo.</p></Pagina>;
  const res=async(c:Char,key:string,v:number)=>{
    setChars(l=>l.map(x=>x.id===c.id?{...x,version:x.version+1,data:{...x.data,res:{...x.data.res,[key]:v}}}:x));
    await run(db.from('characters').update({data:{...c.data,res:{...c.data.res,[key]:v}},version:c.version+1}).eq('id',c.id).eq('version',c.version));
    load();
  };
  return <Pagina titulo="Escudo do Mestre" larga acoes={<>
      <label className="check"><input type="checkbox" checked={hidden} onChange={e=>setHidden(e.target.checked)}/> Minhas rolagens ocultas</label>
      <button onClick={()=>go('/campanha/'+id)}>Voltar à campanha</button></>}>
    <div className="duas">
      <section>
        <h2>Agentes</h2>
        <div className="grade">{chars.map(c=>{const k=calcular(c.data);return <article className="agente" key={c.id}>
          <header><Foto src={c.data.photo} size={56} label="?"/><div><a href={'#/ficha/'+c.id}><b>{c.name}</b></a>
            <small>Defesa {k.defesa} · Esquiva {k.esquiva} · Bloqueio {k.bloqueio}</small></div></header>
          <Barra label="Vida" cls="pv" value={k.pv} max={k.pvMax} onChange={v=>res(c,'PV',v)}/>
          <Barra label="Determinação" cls="pd" value={k.pd} max={k.pdMax} onChange={v=>res(c,'PD',v)}/>
          <select aria-label="Rolar por este agente" value="" onChange={e=>roll('roll_skill',{p_char:c.id,p_skill:e.target.value,p_hidden:hidden})}>
            <option value="" disabled>Rolar atributo ou perícia…</option>{[...ATTR,...SKILLS].map(s=><option key={s}>{s}</option>)}</select>
          <select aria-label="Usar ataque" value="" onChange={e=>roll('roll_action',{p_char:c.id,p_index:Number(e.target.value),p_hidden:hidden})}>
            <option value="" disabled>Rolar ataque ou item…</option>{(c.data.acts??[]).map((a,i)=>(a.dice||a.skill)?<option key={i} value={i}>{a.name||'Sem nome'}</option>:null)}</select>
        </article>})}</div>
        <Combate campaign={id} chars={chars} hidden={hidden}/>
      </section>
      <aside><Feed campaign={id}/></aside>
    </div>
  </Pagina>;
}
