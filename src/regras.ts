// Regras de progressão: NEX (padrão) ou Nível + NEX (opcional, Sobrevivendo ao Horror).
// PD = regra "Jogando sem Sanidade".

export type Act={type:string;name:string;dice:string;skill?:string;bonus?:number;crit?:string;attr?:string;desc?:string;
  img?:string;dtype?:string;range?:string;uses?:string;spaces?:number;category?:string;
  cost?:string;circle?:string;element?:string;exec?:string;target?:string;duration?:string};
export type Data={photo?:string;color?:string;acts?:Act[];attr?:Record<string,number>;skills?:Record<string,number>;
  outros?:Record<string,number>;res?:Record<string,number>;text?:Record<string,string>;
  mode?:'nex'|'nivel';level?:number;manual?:boolean};
export type Char={id:string;campaign_id:string;owner_id:string;name:string;data:Data;version:number;created_at:string};

export const ATTR=['AGI','FOR','INT','PRE','VIG'];
export const ATTR_NOME:Record<string,string>={AGI:'Agilidade',FOR:'Força',INT:'Intelecto',PRE:'Presença',VIG:'Vigor'};
export const SKILLS='Acrobacia Adestramento Artes Atletismo Atualidades Ciências Crime Diplomacia Enganação Fortitude Furtividade Iniciativa Intimidação Intuição Investigação Luta Medicina Ocultismo Percepção Pilotagem Pontaria Profissão Reflexos Religião Sobrevivência Tática Tecnologia Vontade'.split(' ');
const SA='AGI PRE PRE FOR INT INT AGI PRE PRE VIG AGI AGI PRE PRE INT FOR INT INT PRE AGI AGI INT AGI PRE INT INT INT PRE'.split(' ');
export const skillAttr=(s:string)=>SA[SKILLS.indexOf(s)];
export const TREINADA=['Adestramento','Artes','Ciências','Crime','Ocultismo','Pilotagem','Profissão','Religião','Tática','Tecnologia'];
export const CARGA=['Acrobacia','Crime','Furtividade'];
export const GRAUS=[[0,'Destreinado'],[5,'Treinado'],[10,'Veterano'],[15,'Expert']] as const;

export const CLASSES:Record<string,{pv:[number,number];pd:[number,number]}>={
  Combatente:{pv:[20,4],pd:[6,3]},
  Especialista:{pv:[16,3],pd:[8,4]},
  Ocultista:{pv:[12,2],pd:[10,5]},
};
export const classeDe=(d:Data)=>Object.keys(CLASSES).find(c=>c.toLowerCase()===(d.text?.Classe??'').trim().toLowerCase());

export const NEXS=[0,5,10,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95,99];
export const nexDe=(d:Data)=>{const n=parseInt(d.text?.NEX??'5',10);return Number.isFinite(n)?Math.min(99,Math.max(0,n)):5};
/** NEX 5% = 1, 95% = 19, 99% = 20 */
export const nexParaNivel=(nex:number)=>nex>=99?20:Math.floor(nex/5);
export const nivelParaNex=(l:number)=>l>=20?99:l*5;
export const nivelDe=(d:Data)=>d.mode==='nivel'?Math.min(20,Math.max(1,d.level??1)):nexParaNivel(nexDe(d));
export const rotuloNivel=(d:Data,l:number)=>d.mode==='nivel'?`Nível ${l}`:`NEX ${nivelParaNex(l)}%`;

export function calcular(d:Data){
  const classe=classeDe(d), l=nivelDe(d);
  const vig=d.attr?.VIG??1, pre=d.attr?.PRE??1, agi=d.attr?.AGI??1, forca=d.attr?.FOR??1;
  const r=d.res??{};
  const auto=!!classe&&l>0&&!d.manual;
  let pvMax=r['PV máx.']??0, pdMax=r['PD máx.']??0;
  if(auto){
    const c=CLASSES[classe!];
    pvMax=c.pv[0]+vig+(l-1)*(c.pv[1]+vig)+(r['PV extra']??0);
    pdMax=c.pd[0]+pre+(l-1)*(c.pd[1]+pre)+(r['PD extra']??0);
  }
  const acts=d.acts??[];
  const carga=acts.reduce((s,a)=>s+(Number(a.spaces)||0),0);
  const cargaMax=(forca>0?5*forca:2)+(r['Carga extra']??0);
  const sobre=carga>cargaMax;
  const skill=(s:string)=>(d.skills?.[s]??0)+(d.outros?.[s]??0)-(sobre&&CARGA.includes(s)?5:0);
  const defesa=10+agi+(r['Bônus de Defesa']??0)+(r['Defesa outros']??0)-(sobre?5:0);
  return {classe,nivel:l,auto,pvMax,pdMax,
    pv:r.PV??pvMax, pd:r.PD??pdMax,
    turno:Math.max(1,l),
    defesa, bloqueio:skill('Fortitude'), esquiva:defesa+skill('Reflexos'),
    carga,cargaMax,sobre,skill};
}

/** O que se ganha em cada degrau (índice 1..20 = NEX 5%..99%). Só os nomes; o texto das habilidades fica no livro. */
export function ganhos(classe:string,l:number):string[]{
  const g:string[]=[];
  const especial:Record<string,Record<number,string>>={
    Combatente:{1:'Ataque especial (2 PD, +5)',5:'Ataque especial (3 PD, +10)',11:'Ataque especial (4 PD, +15)',17:'Ataque especial (5 PD, +20)'},
    Especialista:{1:'Eclético e Perito (2 PD, +1d6)',5:'Perito (3 PD, +1d8)',8:'Engenhosidade (veterano)',11:'Perito (4 PD, +1d10)',15:'Engenhosidade (expert)',17:'Perito (5 PD, +1d12)'},
    Ocultista:{1:'Escolhido pelo Outro Lado (rituais de 1º círculo)',5:'Rituais de 2º círculo',11:'Rituais de 3º círculo',17:'Rituais de 4º círculo'},
  };
  if(especial[classe]?.[l])g.push(especial[classe][l]);
  if([2,8,13,20].includes(l))g.push('Habilidade de trilha');
  if([3,6,9,12,15,18].includes(l))g.push(`Poder de ${classe.toLowerCase()}`);
  if([4,10,16,19].includes(l))g.push('Aumento de atributo (+1, máximo 5)');
  if([7,14].includes(l))g.push('Grau de treinamento');
  if(l===10)g.push('Versatilidade');
  return g;
}

export const PATENTES=[
  {pp:0,nome:'Recruta',credito:'Baixo',itens:[2,0,0,0]},
  {pp:20,nome:'Operador',credito:'Médio',itens:[3,1,0,0]},
  {pp:50,nome:'Agente especial',credito:'Médio',itens:[3,2,1,0]},
  {pp:100,nome:'Oficial de operações',credito:'Alto',itens:[3,3,2,1]},
  {pp:200,nome:'Agente de elite',credito:'Ilimitado',itens:[3,3,3,2]},
];
export const patenteDe=(pp:number)=>[...PATENTES].reverse().find(p=>pp>=p.pp)??PATENTES[0];
export const ROMANO=['I','II','III','IV'];
