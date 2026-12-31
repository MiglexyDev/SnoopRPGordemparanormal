// Ameaças: ficha de criatura (usada aqui e no combate do Escudo).
import {confirmar,perguntar} from './dialogos';
import {useEffect,useState} from 'react';
import {db,run} from './supabase';
import {ATTR} from './regras';
import {Abas,Barra,Foto,Num,Pagina,useCampanhas,mestre} from './ui';
import {D20,useDados} from './dados';

export type Pericia={name:string;dados:number;bonus:number};
export type Golpe={name:string;dice:string;kind?:string;dados?:number;bonus?:number;dtype?:string;desc?:string};
export type FoeData={photo?:string;type?:string;size?:string;num?:Record<string,number>;text?:Record<string,string>;acts?:Golpe[];skills?:Pericia[]};
export type Foe={id:string;campaign_id:string;kind:string;name:string;data:FoeData};

const PADRAO=['Percepção','Iniciativa','Fortitude','Reflexos','Vontade'];
export const periciasDe=(d:FoeData):Pericia[]=>d.skills??PADRAO.map(name=>({name,dados:1,bonus:name==='Iniciativa'?d.num?.Iniciativa??0:0}));
export const teste=(dados=1,bonus=0)=>`${dados}d20${bonus>0?'+'+bonus:bonus<0?bonus:''}`;
const TEXTOS=['Descrição','Resistências e vulnerabilidades','Habilidades','Rituais','Perícias','Notas secretas'];

export function FichaAmeaca({foe,titulo,campaign,pv,onPv,hidden}:{foe:Foe;titulo?:string;campaign:string;pv:number;onPv:(v:number)=>void;hidden:boolean}){
  const [aba,setAba]=useState('Status');
  const [aberto,setAberto]=useState<number|null>(null);
  const {roll}=useDados();
  const d=foe.data, n=d.num??{}, nome=titulo??foe.name;
  const testar=(label:string,dados=1,bonus=0)=>roll('roll_enemy_test',{p_campaign:campaign,p_label:`${nome}: ${label}`,p_dados:dados,p_bonus:bonus,p_hidden:hidden});
  const dano=(a:Golpe)=>roll('roll_enemy',{p_campaign:campaign,p_label:`${nome}: ${a.name} (dano)`,p_expr:a.dice,p_hidden:hidden,p_detail:a.dtype??''});
  return <article className="ameaca">
    <header><Foto src={d.photo} size={120} label="Sem imagem"/>
      <div><h2>{nome}</h2><b>VD: {n.VD??0}</b><span>{d.type||'Criatura'} - {d.size||'Médio'}</span></div></header>
    <Barra label="Pontos de vida" cls="pv" value={pv} max={n.PV??0} onChange={onPv}/>
    <Abas abas={['Status','Combate','Descrição']} atual={aba} set={setAba}/>
    {aba==='Status'&&<>
      <div className="stats">{ATTR.map(a=><div key={a}><small>{a}</small><strong>{n[a]??1}</strong></div>)}</div>
      <div className="stats"><div><small>Defesa</small><strong>{n.Defesa??10}</strong></div>
        <div><small>Deslocamento</small><strong>{n.Deslocamento??9}m / {Math.round((n.Deslocamento??9)/1.5)}q</strong></div></div>
      <h3 className="centrado">Perícias</h3>
      {periciasDe(d).map((s,i)=><div className="linha-pericia" key={i}><span>{s.name}</span><b>{teste(s.dados,s.bonus)}</b>
        <button className="die" aria-label={'Rolar '+s.name} onClick={()=>testar(s.name,s.dados,s.bonus)}><D20/></button></div>)}
    </>}
    {aba==='Combate'&&<>{(d.acts??[]).map((a,i)=>{const open=aberto===i;return <article className="cartao-acao" key={i}>
      <header><button className="seta" aria-expanded={open} onClick={()=>setAberto(open?null:i)}>{open?'▲':'▼'}</button>
        <div><b>{a.name||'Sem nome'}</b><small>{a.kind}</small></div>
        <button className="die" aria-label={'Testar '+a.name} title="Teste de ataque" onClick={()=>testar(a.name,a.dados??1,a.bonus??0)}><D20 size={24}/></button></header>
      {open&&<div className="corpo"><div><em>Teste:</em> {teste(a.dados??1,a.bonus??0)}</div>
        {a.dice&&<div><em>Dano:</em> {a.dice} {a.dtype} <button onClick={()=>dano(a)}>Rolar dano</button></div>}
        {a.desc&&<p className="desc">{a.desc}</p>}</div>}
    </article>})}{!d.acts?.length&&<p>Sem ataques cadastrados.</p>}</>}
    {aba==='Descrição'&&<>{TEXTOS.filter(t=>d.text?.[t]).map(t=><div key={t}><h3>{t}</h3><p className="desc">{d.text![t]}</p></div>)}
      {!TEXTOS.some(t=>d.text?.[t])&&<p>Sem descrição.</p>}</>}
  </article>;
}

function Editor({entry,done}:{entry:Foe;done:()=>void}){
  const [name,setName]=useState(entry.name);
  const [data,setData]=useState<FoeData>(entry.data);
  const skills=periciasDe(data), acts=data.acts??[];
  const set=(p:Partial<FoeData>)=>setData({...data,...p});
  const setSkill=(i:number,p:Partial<Pericia>)=>set({skills:skills.map((x,j)=>j===i?{...x,...p}:x)});
  const setAct=(i:number,p:Partial<Golpe>)=>set({acts:acts.map((x,j)=>j===i?{...x,...p}:x)});
  const inum=(v:number|undefined,f:(n:number)=>void,label:string)=><Num className="n" aria-label={label} value={v??0} onChange={f}/>;
  return <section className="editor">
    <Foto src={data.photo} size={120} label="Imagem" onPick={photo=>set({photo})}/>
    <div className="form-grade">
      <label><small>Nome</small><input value={name} maxLength={60} onChange={e=>setName(e.target.value)}/></label>
      <label><small>Tipo</small><input value={data.type??'Criatura'} onChange={e=>set({type:e.target.value})}/></label>
      <label><small>Tamanho</small><select value={data.size??'Médio'} onChange={e=>set({size:e.target.value})}>{['Minúsculo','Pequeno','Médio','Grande','Enorme','Colossal'].map(x=><option key={x}>{x}</option>)}</select></label>
      {['VD','PV','Defesa','Deslocamento',...ATTR].map(k=><label key={k}><small>{k==='Deslocamento'?'Deslocamento (m)':k}</small>
        {inum(data.num?.[k]??(ATTR.includes(k)?1:k==='Defesa'?10:k==='Deslocamento'?9:0),v=>set({num:{...data.num,[k]:v}}),k)}</label>)}
    </div>
    <h3>Perícias</h3>
    {skills.map((s,i)=><div className="row" key={i}><input value={s.name} aria-label="Perícia" onChange={e=>setSkill(i,{name:e.target.value})}/>
      <label className="check">dados {inum(s.dados,dados=>setSkill(i,{dados}),'Dados')}</label><label className="check">bônus {inum(s.bonus,bonus=>setSkill(i,{bonus}),'Bônus')}</label>
      <button onClick={()=>set({skills:skills.filter((_,j)=>j!==i)})}>Remover</button></div>)}
    <button onClick={()=>set({skills:[...skills,{name:'',dados:1,bonus:0}]})}>Nova perícia</button>
    <h3>Ataques</h3>
    {acts.map((a,i)=><fieldset key={i}><div className="form-grade">
      {([['name','Nome'],['kind','Alcance (ex.: Corpo a corpo)'],['dice','Dano (ex.: 2d10)'],['dtype','Tipo de dano']] as const).map(([k,l])=>
        <label key={k}><small>{l}</small><input value={a[k]??''} onChange={e=>setAct(i,{[k]:e.target.value})}/></label>)}
      <label><small>Dados do teste</small>{inum(a.dados??1,dados=>setAct(i,{dados}),'Dados do teste')}</label>
      <label><small>Bônus do teste</small>{inum(a.bonus,bonus=>setAct(i,{bonus}),'Bônus do teste')}</label>
      <label className="inteiro"><small>Descrição</small><textarea rows={3} value={a.desc??''} onChange={e=>setAct(i,{desc:e.target.value})}/></label></div>
      <button className="remover" onClick={()=>set({acts:acts.filter((_,j)=>j!==i)})}>Remover ataque</button></fieldset>)}
    <button onClick={()=>set({acts:[...acts,{name:'',dice:'',dados:1,bonus:0}]})}>Novo ataque</button>
    {TEXTOS.map(k=><label className="area" key={k}><small>{k}</small><textarea rows={3} value={data.text?.[k]??''} onChange={e=>set({text:{...data.text,[k]:e.target.value}})}/></label>)}
    <div className="botoes">
      <button className="cta" onClick={async()=>{await run(db.from('homebrew').update({name:name.trim()||entry.name,data}).eq('id',entry.id));done()}}>Salvar</button>
      <button onClick={done}>Cancelar</button>
      <button className="remover" onClick={async()=>{if(await confirmar('Excluir de vez?')){await run(db.from('homebrew').delete().eq('id',entry.id));done()}}}>Excluir</button>
    </div>
  </section>;
}

export default function Ameacas({uid}:{uid:string}){
  const camps=useCampanhas(uid).list;
  const minhas=(camps??[]).filter(c=>mestre(c.role));
  const [camp,setCamp]=useState('');
  const id=camp||minhas[0]?.id;
  const [list,setList]=useState<Foe[]>([]);
  const [sel,setSel]=useState<string>();
  const [editing,setEditing]=useState(false);
  const [pv,setPv]=useState<Record<string,number>>({});
  const load=async()=>{if(id)setList(await run(db.from('homebrew').select().eq('campaign_id',id).eq('kind','ameaca').order('name')) as Foe[])};
  useEffect(()=>{setSel(undefined);setList([]);load()},[id]);
  const foe=list.find(f=>f.id===sel);
  return <Pagina titulo="Ameaças" larga acoes={id&&<>
      <select aria-label="Campanha" value={id} onChange={e=>setCamp(e.target.value)}>{minhas.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <button className="cta" onClick={async()=>{const name=(await perguntar('Nome da ameaça'))?.trim();if(!name)return;
        const f=await run(db.from('homebrew').insert({campaign_id:id,kind:'ameaca',name}).select().single()) as Foe;
        await load();setSel(f.id);setEditing(true)}}>Nova ameaça</button></>}>
    {!camps?<p>Carregando…</p>:!minhas.length?<p>Só o mestre vê as ameaças. <a href="#/campanhas">Crie uma campanha</a> para montar as suas.</p>:
    <div className="lista-detalhe">
      <div>{list.map(f=><button className={'row'+(f.id===sel?' on':'')} key={f.id} onClick={()=>{setSel(f.id);setEditing(false)}}>
        <Foto src={f.data.photo} size={40} label="?"/><b>{f.name}</b><span>VD {f.data.num?.VD??0}</span></button>)}
        {!list.length&&<p>Nenhuma ameaça ainda.</p>}</div>
      <div>{foe&&(editing?<Editor key={foe.id} entry={foe} done={()=>{setEditing(false);load()}}/>:<>
        <button onClick={()=>setEditing(true)}>Editar</button>
        <FichaAmeaca key={foe.id} foe={foe} campaign={foe.campaign_id} hidden pv={pv[foe.id]??foe.data.num?.PV??0} onPv={v=>setPv({...pv,[foe.id]:v})}/></>)}</div>
    </div>}
  </Pagina>;
}
