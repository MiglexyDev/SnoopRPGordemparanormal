// Texto com negrito (guardado como **assim**) e tema por campanha.
import {useEffect,useRef} from 'react';

export type Tema={fundo?:string;painel?:string;destaque?:string;texto?:string;logo?:string};
const NEGRITO=/\*\*([\s\S]+?)\*\*/g;
export const Rico=({t}:{t:string})=><>{t.split(NEGRITO).map((p,i)=>i%2?<b key={i}>{p}</b>:p)}</>;

function ler(n:Node,forte=false):string{
  if(n.nodeType===3)return n.textContent??'';
  const e=n as HTMLElement;
  if(e.tagName==='BR')return '\n';
  const peso=e.style?.fontWeight??'';
  const b=!forte&&(e.tagName==='B'||e.tagName==='STRONG'||peso==='bold'||Number(peso)>=600);
  let s=Array.from(e.childNodes).map(x=>ler(x,forte||b)).join('');
  if(b&&s.trim())s=`**${s}**`;
  return (e.tagName==='DIV'||e.tagName==='P')&&e.previousSibling?'\n'+s:s;
}
const texto=(e:HTMLElement)=>ler(e).replace(/\n$/,'');

export function TextoRico({value,onChange,disabled,rows=4,label}:{value:string;onChange:(v:string)=>void;disabled?:boolean;rows?:number;label:string}){
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{const e=ref.current!;
    if(texto(e)!==value)e.innerHTML=value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(NEGRITO,'<b>$1</b>')},[value]);
  return <div>
    {!disabled&&<button type="button" className="negrito" onMouseDown={e=>e.preventDefault()} onClick={()=>{
      const e=ref.current!;if(!e.contains(getSelection()?.anchorNode??null))e.focus();document.execCommand('bold')}}><b>Negrito</b></button>}
    <div ref={ref} className="rico" role="textbox" aria-multiline="true" aria-label={label} contentEditable={!disabled} suppressContentEditableWarning
      style={{'--linhas':rows} as React.CSSProperties} onInput={e=>onChange(texto(e.currentTarget))}
      onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();document.execCommand('insertLineBreak')}}}
      onPaste={e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))}}
      onDrop={e=>e.preventDefault()}/>
  </div>;
}

/** Aplica o tema enquanto a página da campanha ou a ficha estiver aberta. */
export function useTema(t?:Tema){
  useEffect(()=>{
    if(!t)return;
    const logo=t.logo?.startsWith('data:image/')?`url("${t.logo}")`:'';
    const v:Record<string,string|undefined>={'--fundo':t.fundo,'--painel':t.painel,'--destaque':t.destaque,'--roxo':t.destaque,'--texto':t.texto,'--logo':logo,
      ...((t.fundo||t.painel||t.destaque||t.texto)?{'--painel2':'color-mix(in srgb,var(--painel) 90%,var(--texto))',
        '--borda':'color-mix(in srgb,var(--painel) 78%,var(--texto))','--suave':'color-mix(in srgb,var(--texto) 65%,var(--fundo))'}:{})};
    const r=document.documentElement;
    for(const k in v)if(v[k])r.style.setProperty(k,v[k]!);
    if(logo)r.dataset.logo='';
    return()=>{for(const k in v)r.style.removeProperty(k);delete r.dataset.logo};
  },[JSON.stringify(t)]);
}
