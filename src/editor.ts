// Editor de imagem: cortar, girar, espelhar e aproximar antes de salvar.
import {avisar} from './dialogos';

function el<K extends keyof HTMLElementTagNameMap>(tag:K,props:object={},...filhos:(Node|string)[]){
  const e=Object.assign(document.createElement(tag),props);e.append(...filhos);return e;
}
// permite escolher o mesmo arquivo de novo depois de cancelar
document.addEventListener('click',e=>{const i=e.target as HTMLInputElement;if(i.type==='file')i.value=''},true);

/** w = largura final; h = altura final, ou 0 para escolher o formato. Se cancelar, nada é devolvido. */
export async function editarImagem(f:File,w=256,h=w):Promise<string>{
  const img=await createImageBitmap(f).catch(e=>{avisar('Não consegui abrir essa imagem.');throw e});
  return new Promise(res=>{
    let giro=0,fino=0,zoom=1,x=0,y=0,lado=1,formato=0,px=0,py=0;
    const cv=el('canvas'),g=cv.getContext('2d')!;
    const desenhar=()=>{
      const iw=img.width,ih=img.height,deitada=giro%180!==0;
      const W=h?w:Math.min(w,deitada?ih:iw),H=h||Math.round(W/(formato||(deitada?ih/iw:iw/ih)));
      cv.width=W;cv.height=H;
      const a=(giro+fino)*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
      const escala=Math.max((W*c+H*s)/iw,(W*s+H*c)/ih)*zoom; // cobre o quadro mesmo inclinada
      g.translate(W/2+x,H/2+y);g.rotate(a);g.scale(escala*lado,escala);g.drawImage(img,-iw/2,-ih/2);
    };
    const faixa=(min:number,max:number,step:number,value:number,set:(v:number)=>void)=>{
      const i=el('input',{type:'range',min,max,step,value,oninput:()=>{set(Number(i.value));desenhar()}});return i;
    };
    const zoomI=faixa(.3,4,.01,1,v=>zoom=v),finoI=faixa(-45,45,1,0,v=>fino=v);
    const botao=(textContent:string,acao:()=>void)=>el('button',{type:'button',textContent,onclick:()=>{acao();desenhar()}});
    const sel=el('select',{ariaLabel:'Formato do corte',onchange:()=>{formato=Number(sel.value);x=y=0;desenhar()}},
      ...[['0','Formato original'],['1','Quadrado'],['1.7778','16:9'],['1.3333','4:3'],['0.75','3:4']].map(([value,textContent])=>el('option',{value,textContent})));
    const ferramentas=el('div',{className:'ferramentas'},
      botao('Girar à esquerda',()=>{giro-=90;x=y=0}),botao('Girar à direita',()=>{giro+=90;x=y=0}),
      botao('Espelhar',()=>{lado*=-1}),
      botao('Recomeçar',()=>{giro=fino=x=y=formato=0;zoom=lado=1;zoomI.value='1';finoI.value=sel.value='0'}),
      ...(h?[]:[sel]));
    cv.onpointerdown=e=>{px=e.clientX;py=e.clientY;cv.setPointerCapture(e.pointerId)};
    cv.onpointermove=e=>{if(!cv.hasPointerCapture(e.pointerId))return;
      const k=cv.width/cv.clientWidth;x+=(e.clientX-px)*k;y+=(e.clientY-py)*k;px=e.clientX;py=e.clientY;desenhar()};
    const d=el('dialog',{className:'recorte'});
    d.append(el('form',{method:'dialog'},el('p',{textContent:'Arraste a imagem para escolher o corte.'}),cv,ferramentas,
      el('label',{},'Zoom',zoomI),el('label',{},'Inclinar',finoI),
      el('div',{className:'botoes'},el('button',{type:'button',textContent:'Cancelar',onclick:()=>d.close()}),
        el('button',{className:'cta',value:'ok',textContent:'Usar imagem'}))));
    d.onclose=()=>{d.remove();if(d.returnValue==='ok')res(cv.toDataURL('image/webp',.82))};
    document.body.append(d);desenhar();d.showModal();
  });
}
