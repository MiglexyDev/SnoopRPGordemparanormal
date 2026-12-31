// Página Sobre, editável no próprio site por quem está na tabela "admins".
import {useEffect,useState} from 'react';
import {db,run} from './supabase';
import {Pagina,lerImagem} from './ui';

type Bloco={tipo:'titulo'|'texto'|'imagem';v:string};
const PADRAO:Bloco[]=[{tipo:'texto',v:'S.N.O.O.P é o Sistema Não Oficial de Ordem Paranormal: fichas, campanhas, ameaças e rolagem de dados para o nosso grupo.'}];

export default function Sobre({uid}:{uid?:string|null}){
  const [blocos,setBlocos]=useState(PADRAO);
  const [admin,setAdmin]=useState(false);
  const [edit,setEdit]=useState(false);
  const load=async()=>{const {data}=await db.from('site_pages').select('blocks').eq('slug','sobre').maybeSingle();setBlocos(data?.blocks??PADRAO)};
  useEffect(()=>{load();setAdmin(false);if(uid)db.from('admins').select().eq('user_id',uid).maybeSingle().then(({data})=>setAdmin(!!data))},[uid]);
  const mudar=(i:number,v:string)=>setBlocos(b=>b.map((x,j)=>j===i?{...x,v}:x));
  const subir=(i:number)=>setBlocos(b=>{const n=[...b];[n[i-1],n[i]]=[n[i],n[i-1]];return n});
  const imagem=async(f:File|undefined,usar:(v:string)=>void)=>{if(f)usar(await lerImagem(f,1200,0))};
  const novo=(tipo:Bloco['tipo'],v='')=>setBlocos(b=>[...b,{tipo,v}]);
  return <Pagina titulo="Sobre" acoes={admin&&(edit?<>
      <button className="cta" onClick={async()=>{await run(db.from('site_pages').upsert({slug:'sobre',blocks:blocos}));setEdit(false)}}>Salvar</button>
      <button onClick={()=>{load();setEdit(false)}}>Cancelar</button></>:<button onClick={()=>setEdit(true)}>Editar página</button>)}>
    {blocos.map((b,i)=><div className="bloco" key={i}>
      {b.tipo==='imagem'?<img src={b.v} alt=""/>:edit?<textarea aria-label={b.tipo} placeholder={b.tipo} rows={b.tipo==='titulo'?1:5} value={b.v} onChange={e=>mudar(i,e.target.value)}/>
        :b.tipo==='titulo'?<h2>{b.v}</h2>:<p className="desc">{b.v}</p>}
      {edit&&<div className="botoes">
        <button disabled={!i} onClick={()=>subir(i)}>Subir</button>
        <button className="remover" onClick={()=>setBlocos(blocos.filter((_,j)=>j!==i))}>Remover</button></div>}
    </div>)}
    {edit&&<div className="botoes"><button onClick={()=>novo('titulo')}>+ Título</button><button onClick={()=>novo('texto')}>+ Texto</button>
      <label className="arquivo">+ Imagem<input type="file" accept="image/*" onChange={e=>{imagem(e.target.files?.[0],v=>novo('imagem',v));e.target.value=''}}/></label></div>}
  </Pagina>;
}
