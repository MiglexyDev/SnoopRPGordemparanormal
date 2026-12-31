// Cartões de ataque, habilidade, ritual e item: abre para ler, "Editar" para mudar.
import {Rico,TextoRico} from './extras';
import {confirmar} from './dialogos';
import {useState} from 'react';
import {Act,ATTR,ATTR_NOME,SKILLS,ROMANO} from './regras';
import {Foto,Num} from './ui';
import {D20} from './dados';

type Campo=[keyof Act,string,('texto'|'numero'|'longo'|string[])?];
const DANO=['Balístico','Corte','Impacto','Perfuração','Fogo','Frio','Elétrico','Químico','Mental','Sangue','Morte','Conhecimento','Energia','Medo'];
export const CAMPOS:Record<string,Campo[]>={
  Ataque:[['dice','Dano (ex.: 2d6)'],['crit','Crítico (ex.: 19/x3)'],['skill','Perícia do teste',SKILLS],['bonus','Bônus de ataque','numero'],
    ['dtype','Tipo de dano',DANO],['range','Alcance',['Corpo a corpo','Curto','Médio','Longo','Extremo']],['attr','Atributo no dano',ATTR],['uses','Usos restantes']],
  Habilidade:[['cost','Custo (PD)'],['dice','Dados (opcional)']],
  Ritual:[['element','Elemento',['Sangue','Morte','Conhecimento','Energia','Medo']],['circle','Círculo',['1º','2º','3º','4º']],['cost','Custo (PD)'],
    ['exec','Execução'],['range','Alcance'],['target','Alvo'],['duration','Duração'],['skill','Perícia do teste',SKILLS],['dice','Dados']],
  Item:[['category','Categoria',ROMANO],['spaces','Espaços','numero'],['uses','Usos restantes'],['dice','Dados (opcional)']],
};
const NOVO:Record<string,string>={Ataque:'Novo ataque',Habilidade:'Nova habilidade',Ritual:'Novo ritual',Item:'Novo item'};

export function Formulario({a,tipo,change}:{a:Act;tipo:string;change:(p:Partial<Act>)=>void}){
  return <div className="form-grade">
    <label><small>Nome</small><input value={a.name} onChange={e=>change({name:e.target.value})}/></label>
    {CAMPOS[tipo].map(([k,label,t])=><label key={k}><small>{label}</small>
      {Array.isArray(t)?<select value={String(a[k]??'')} onChange={e=>change({[k]:e.target.value})}><option value="">—</option>{t.map(x=><option key={x}>{x}</option>)}</select>
        :t==='numero'?<Num value={Number(a[k]??0)} onChange={v=>change({[k]:v})}/>
        :<input value={String(a[k]??'')} onChange={e=>change({[k]:e.target.value})}/>}</label>)}
    <div className="inteiro"><small>Descrição</small><TextoRico label="Descrição" rows={5} value={a.desc??''} onChange={desc=>change({desc})}/></div>
  </div>;
}

export default function Acoes({tipo,acts,edit,set,rolar}:{tipo:string;acts:Act[];edit:boolean;set:(a:Act[])=>void;rolar:(i:number)=>void}){
  const [filtro,setFiltro]=useState('');
  const [aberto,setAberto]=useState<number|null>(null);
  const [editando,setEditando]=useState<number|null>(null);
  const change=(i:number)=>(p:Partial<Act>)=>set(acts.map((a,j)=>j===i?{...a,...p}:a));
  const lista=acts.map((a,i)=>({a,i})).filter(x=>x.a.type===tipo&&x.a.name.toLowerCase().includes(filtro.toLowerCase()));
  return <div className="acoes">
    <input className="filtro" placeholder={`Filtrar ${tipo.toLowerCase()}s`} value={filtro} onChange={e=>setFiltro(e.target.value)}/>
    {edit&&<button className="novo" onClick={()=>{set([...acts,{type:tipo,name:'',dice:'',skill:tipo==='Ataque'?'Luta':''}]);setFiltro('');setAberto(acts.length);setEditando(acts.length)}}>{NOVO[tipo]}</button>}
    {lista.map(({a,i})=>{const open=aberto===i, ed=edit&&editando===i;
      return <article className="cartao-acao" key={i}>
        <header>
          <button className="seta" aria-expanded={open} onClick={()=>{setAberto(open?null:i);setEditando(null)}}>{open?'▲':'▼'}</button>
          <div><b>{a.name||'Sem nome'}</b>
            <small>{tipo==='Ataque'?<><em>Dano:</em> {a.dice||'—'} <em>Crítico:</em> {a.crit||'x2'}</>
              :tipo==='Item'?<><em>Cat.:</em> {a.category||'0'} <em>Espaços:</em> {a.spaces??0}</>
              :<><em>{a.element||(a.cost?'Custo:':'')}</em> {a.circle||''} {a.cost?`${a.cost} PD`:''}</>}</small></div>
          {edit&&(a.dice||a.skill)&&<button className="die" aria-label={'Rolar '+a.name} title="Rolar" onClick={()=>rolar(i)}><D20 size={24}/></button>}
        </header>
        {open&&<div className="corpo">
          {(ed||a.img)&&<Foto src={a.img} size={96} label="Imagem" onPick={ed?img=>change(i)({img}):undefined}/>}
          {ed?<Formulario a={a} tipo={tipo} change={change(i)}/>:<>
            {CAMPOS[tipo].filter(([k])=>a[k]!==undefined&&a[k]!=='').map(([k,label])=><div key={k}><em>{label.replace(/ \(.*/,'')}:</em> {k==='attr'?ATTR_NOME[String(a[k])]:String(a[k])}</div>)}
            {a.desc&&<p className="desc"><Rico t={a.desc}/></p>}</>}
          {edit&&<footer>
            <button className="remover" onClick={async()=>{if(await confirmar(`Remover "${a.name||'sem nome'}"?`)){set(acts.filter((_,j)=>j!==i));setAberto(null);setEditando(null)}}}>Remover</button>
            <button className="editar" onClick={()=>setEditando(ed?null:i)}>{ed?'Concluir':'Editar'}</button></footer>}
        </div>}
      </article>})}
    {!lista.length&&<p>Nada aqui ainda.</p>}
  </div>;
}
