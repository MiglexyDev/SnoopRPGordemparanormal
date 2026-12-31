// Substitui alert, confirm, prompt e os balões de validação do navegador.
function el<K extends keyof HTMLElementTagNameMap>(tag:K,props:object={}){return Object.assign(document.createElement(tag),props)}

function abrir(msg:string,ok:string,inicial?:string){
  return new Promise<string|null>(res=>{
    const d=el('dialog'),f=el('form',{method:'dialog'}),botoes=el('div',{className:'botoes'});
    const input=inicial===undefined?null:el('input',{value:inicial,ariaLabel:msg});
    botoes.append(el('button',{type:'button',textContent:'Cancelar',onclick:()=>d.close()}),el('button',{className:'cta',value:'ok',textContent:ok}));
    f.append(el('p',{textContent:msg}),...(input?[input]:[]),botoes);d.append(f);
    d.onclose=()=>{res(d.returnValue==='ok'?input?.value??'':null);d.remove()};
    document.body.append(d);d.showModal();input?.select();
  });
}
export const confirmar=async(msg:string,ok='Confirmar')=>await abrir(msg,ok)!==null;
export const perguntar=(msg:string,inicial='')=>abrir(msg,'OK',inicial);

export function avisar(msg:string){
  let caixa=document.getElementById('toasts');
  if(!caixa){caixa=el('div',{id:'toasts'});caixa.setAttribute('role','status');document.body.append(caixa)}
  const t=el('div',{className:'toast',textContent:msg,onclick:()=>t.remove()});
  caixa.append(t);setTimeout(()=>t.remove(),6000);
}

document.addEventListener('invalid',e=>{
  e.preventDefault();
  const c=e.target as HTMLInputElement;
  if(c.form&&c!==c.form.querySelector(':invalid'))return;
  c.focus();avisar(`${c.placeholder||c.ariaLabel||'Campo'}: ${c.validationMessage}`);
},true);
// pulso ao clicar
document.addEventListener('click',e=>{
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  (e.target as Element).closest('button:not(:disabled),.arquivo')?.animate([{boxShadow:'0 0 0 0 #b267ffaa'},{boxShadow:'0 0 0 10px #b267ff00'}],450);
},true);
