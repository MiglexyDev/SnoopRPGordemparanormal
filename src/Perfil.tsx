// Perfil do jogador: o seu é editável; o de quem joga com você é só leitura.
import {useEffect,useState} from 'react';
import {db,run} from './supabase';
import {Char} from './regras';
import {Foto,lerImagem} from './ui';
import {Rico,TextoRico} from './extras';
import {avisar} from './dialogos';

type Perfil={id:string;display_name:string;photo?:string;banner?:string;bio?:string;color?:string};
const buscar=async(id:string)=>(await db.from('profiles').select().eq('id',id).maybeSingle()).data as Perfil|null;

/** Atalho no topo do site. */
export function Eu({uid}:{uid:string}){
  const [p,setP]=useState<Perfil|null>(null);
  useEffect(()=>{const f=()=>{buscar(uid).then(setP)};f();addEventListener('perfil',f);return()=>removeEventListener('perfil',f)},[uid]);
  return <a className="eu" href="#/perfil"><Foto src={p?.photo} size={32} label="?"/>{p?.display_name??'Perfil'}</a>;
}

export default function PaginaPerfil({id,uid}:{id:string;uid:string}){
  const [p,setP]=useState<Perfil|null>();
  const [ed,setEd]=useState<Perfil|null>(null);
  const [chars,setChars]=useState<Char[]>([]);
  useEffect(()=>{buscar(id).then(setP);
    db.from('characters').select().eq('owner_id',id).eq('archived',false).order('name').then(({data})=>setChars((data??[]) as Char[]))},[id]);
  if(p===undefined)return <main><p>Carregando…</p></main>;
  if(!p)return <main><p>Perfil não encontrado.</p></main>;
  const v=ed??p;
  const mudar=(x:Partial<Perfil>)=>setEd(e=>e&&{...e,...x});
  const arquivo=(rotulo:string,campo:'photo'|'banner',w:number,h:number)=><label className="arquivo">{rotulo}<input type="file" accept="image/*"
    onChange={async e=>{const f=e.target.files?.[0];if(f)mudar({[campo]:await lerImagem(f,w,h)})}}/></label>;
  return <main>
    <article className="perfil" style={{'--cor':v.color??'var(--destaque)'} as React.CSSProperties}>
      <div className="faixa" style={v.banner?.startsWith('data:image/')?{backgroundImage:`url("${v.banner}")`}:undefined}/>
      <Foto src={v.photo} size={112} label="?"/>
      <h1>{v.display_name}</h1>
      <p className="desc"><Rico t={v.bio||'Sem bio ainda.'}/></p>
      {id===uid&&!ed&&<button onClick={()=>setEd(p)}>Editar perfil</button>}
    </article>
    {ed&&<form onSubmit={async e=>{e.preventDefault();
        const {display_name,photo,banner,bio,color}=ed, nome=display_name.trim();
        if(!nome)return avisar('Escolha um nome.');
        await run(db.from('profiles').update({display_name:nome,photo,banner,bio,color}).eq('id',uid));
        setP({...ed,display_name:nome});setEd(null);dispatchEvent(new Event('perfil'))}}>
      <label>Nome <input value={ed.display_name} maxLength={40} required onChange={e=>mudar({display_name:e.target.value})}/></label>
      <div className="botoes">{arquivo('Trocar foto','photo',256,256)}{arquivo('Trocar capa','banner',900,300)}
        <label className="check">Cor <input type="color" value={ed.color??'#b267ff'} onChange={e=>mudar({color:e.target.value})}/></label></div>
      <TextoRico label="Bio" value={ed.bio??''} onChange={bio=>mudar({bio})}/>
      <div className="botoes"><button className="cta">Salvar perfil</button><button type="button" onClick={()=>setEd(null)}>Cancelar</button></div>
    </form>}
    <h2>Agentes</h2>
    {!chars.length&&<p>Nenhum agente para mostrar.</p>}
    {chars.map(c=><a className="quem row" key={c.id} href={'#/ficha/'+c.id}><Foto src={c.data.photo} size={40} label="?"/><b>{c.name}</b></a>)}
  </main>;
}
