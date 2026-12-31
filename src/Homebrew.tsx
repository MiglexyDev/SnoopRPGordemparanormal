// Homebrew: armas e itens próprios, que o mestre pode entregar a um agente.
import {confirmar,perguntar} from './dialogos';
import {useEffect,useState} from 'react';
import {db,run} from './supabase';
import {Act,Char} from './regras';
import {Foto,Pagina,useCampanhas,mestre} from './ui';
import {Formulario} from './Acoes';

type Item={id:string;campaign_id:string;name:string;data:{act?:Act;num?:Record<string,number>;text?:Record<string,string>;acts?:{name:string;dice:string}[]}};

/** Itens criados na versão antiga viram o formato novo. */
const actDe=(i:Item):Act=>i.data.act??{type:'Item',name:i.name,dice:i.data.acts?.[0]?.dice??'',desc:i.data.text?.['Descrição']??'',
  spaces:i.data.num?.['Espaços']??1};

export default function Homebrew({uid}:{uid:string}){
  const camps=useCampanhas(uid).list;
  const minhas=(camps??[]).filter(c=>mestre(c.role));
  const [camp,setCamp]=useState('');
  const id=camp||minhas[0]?.id;
  const [list,setList]=useState<Item[]>([]);
  const [chars,setChars]=useState<Char[]>([]);
  const [sel,setSel]=useState<string>();
  const [act,setAct]=useState<Act>();
  const [msg,setMsg]=useState('');
  const load=async()=>{if(!id)return;
    setList(await run(db.from('homebrew').select().eq('campaign_id',id).eq('kind','item').order('name')) as Item[]);
    setChars(await run(db.from('characters').select().eq('campaign_id',id).eq('archived',false).order('name')) as Char[])};
  useEffect(()=>{setSel(undefined);setAct(undefined);setList([]);load()},[id]);
  const abrir=(i:Item)=>{setSel(i.id);setAct(actDe(i));setMsg('')};
  const novo=async(type:'Ataque'|'Item')=>{const name=(await perguntar('Nome'))?.trim();if(!name)return;
    const a:Act={type,name,dice:'',skill:type==='Ataque'?'Luta':'',spaces:1};
    const i=await run(db.from('homebrew').insert({campaign_id:id,kind:'item',name,data:{act:a}}).select().single()) as Item;
    await load();abrir(i)};
  const dar=async(charId:string)=>{if(!act)return;
    const c=await run(db.from('characters').select().eq('id',charId).single()) as Char;
    const copias:Act[]=[{...act,type:'Item'}];
    if(act.type==='Ataque'){copias[0]={...act,type:'Item',skill:'',dice:'',attr:''};copias.push({...act,spaces:0})}
    const row=await run(db.from('characters').update({data:{...c.data,acts:[...(c.data.acts??[]),...copias]},version:c.version+1}).eq('id',c.id).eq('version',c.version).select('id').maybeSingle());
    setMsg(row?`Entregue para ${c.name}.`:'A ficha mudou agora há pouco; tente de novo.')};
  return <Pagina titulo="Homebrew" larga acoes={id&&<>
      <select aria-label="Campanha" value={id} onChange={e=>setCamp(e.target.value)}>{minhas.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <button className="cta" onClick={()=>novo('Ataque')}>Nova arma</button><button onClick={()=>novo('Item')}>Novo item</button></>}>
    {!camps?<p>Carregando…</p>:!minhas.length?<p>Só o mestre vê o homebrew. <a href="#/campanhas">Crie uma campanha</a> para começar.</p>:
    <div className="lista-detalhe">
      <div>{list.map(i=>{const a=actDe(i);return <button className={'row'+(i.id===sel?' on':'')} key={i.id} onClick={()=>abrir(i)}>
        <Foto src={a.img} size={40} label="?"/><b>{i.name}</b><span>{a.type==='Ataque'?'arma':'item'}</span></button>})}
        {!list.length&&<p>Nada criado ainda.</p>}</div>
      <div>{sel&&act&&<section className="editor">
        <Foto src={act.img} size={120} label="Imagem" onPick={img=>setAct({...act,img})}/>
        <Formulario a={act} tipo={act.type} change={p=>setAct({...act,...p})}/>
        {act.type==='Ataque'&&<div className="form-grade">
          <label><small>Categoria</small><select value={act.category??''} onChange={e=>setAct({...act,category:e.target.value})}><option value="">0</option>{['I','II','III','IV'].map(x=><option key={x}>{x}</option>)}</select></label>
          <label><small>Espaços</small><input type="number" value={act.spaces??1} onChange={e=>setAct({...act,spaces:Number(e.target.value)})}/></label></div>}
        <div className="botoes">
          <button className="cta" onClick={async()=>{await run(db.from('homebrew').update({name:act.name.trim()||'Sem nome',data:{act}}).eq('id',sel));await load();setMsg('Salvo.')}}>Salvar</button>
          <select aria-label="Dar a um agente" value="" onChange={e=>dar(e.target.value)}><option value="" disabled>Dar a um agente…</option>{chars.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <button className="remover" onClick={async()=>{if(await confirmar('Excluir de vez?')){await run(db.from('homebrew').delete().eq('id',sel));setSel(undefined);load()}}}>Excluir</button>
          <span role="status">{msg}</span>
        </div>
      </section>}</div>
    </div>}
  </Pagina>;
}
