import {TextoRico,useTema,Tema} from './extras';
import {confirmar} from './dialogos';
import {useEffect,useRef,useState} from 'react';
import {db,run} from './supabase';
import {Act,Char,Data,ATTR,ATTR_NOME,SKILLS,TREINADA,CARGA,GRAUS,CLASSES,NEXS,skillAttr,calcular,ganhos,nexDe,
  nivelDe,rotuloNivel,patenteDe,PATENTES,ROMANO} from './regras';
import {Abas,Barra,Foto,go,mestre,nomes,Num,Pagina} from './ui';
import {D20,Feed,useDados} from './dados';
import Acoes from './Acoes';

/** Carrega, salva sozinho e acompanha mudanças feitas pelo mestre. */
function useFicha(id:string){
  const [c,setC]=useState<Char|null>();
  const [status,setStatus]=useState('Salvo');
  const cur=useRef<Char|null>(null), pend=useRef<Partial<Data>>({}), queue=useRef(Promise.resolve()), timer=useRef<number>();
  const set=(n:Char|null)=>{cur.current=n;setC(n)};
  const fetchOne=async()=>(await db.from('characters').select().eq('id',id).maybeSingle()).data as Char|null;
  const flush=()=>{clearTimeout(timer.current);return queue.current=queue.current.then(async()=>{
    for(let tentativa=0;tentativa<2;tentativa++){
      const now=cur.current, patch=pend.current;
      if(!now||!Object.keys(patch).length)return;
      pend.current={};setStatus('Salvando…');
      const {data:row,error}=await db.from('characters').update({data:now.data,version:now.version+1}).eq('id',id).eq('version',now.version).select('version').maybeSingle();
      if(row){set({...cur.current!,version:row.version});setStatus('Salvo');continue}
      pend.current={...patch,...pend.current};
      if(error){setStatus('Erro ao salvar');return}
      // alguém salvou antes: pega a versão nova e reaplica o que mudou aqui
      const fresh=await fetchOne();if(!fresh){setStatus('Erro ao salvar');return}
      set({...fresh,data:{...fresh.data,...pend.current}});
    }
  })};
  useEffect(()=>{
    fetchOne().then(set);
    const t=setInterval(async()=>{if(Object.keys(pend.current).length)return;const f=await fetchOne();
      if(f&&cur.current&&f.version>cur.current.version&&!Object.keys(pend.current).length)set(f)},5000);
    return()=>{clearInterval(t);flush()};
  },[id]);
  const put=(p:Partial<Data>)=>{const now=cur.current;if(!now)return;
    set({...now,data:{...now.data,...p}});pend.current={...pend.current,...p};setStatus('Alterado');
    clearTimeout(timer.current);timer.current=window.setTimeout(flush,700)};
  return {c,status,put,flush,latest:()=>cur.current!.data};
}

const POS=[[50,13],[15,38],[85,38],[28,80],[72,80]];

function Diagrama({data,edit,setAttr,rolar}:{data:Data;edit:boolean;setAttr:(a:string,v:number)=>void;rolar?:(a:string)=>void}){
  return <div className="diagrama">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={[0,2,4,3,1].map(i=>POS[i].join(',')).join(' ')}/>
      {POS.map(([x,y],i)=><line key={i} x1="50" y1="50" x2={x} y2={y}/>)}
    </svg>
    <img src="logo.png" alt=""/>
    {ATTR.map((a,i)=><div className="losango" key={a} style={{left:POS[i][0]+'%',top:POS[i][1]+'%'}}>
      <Num aria-label={ATTR_NOME[a]} disabled={!edit} value={data.attr?.[a]??1} onChange={v=>setAttr(a,v)}/>
      <b>{a}</b>
      {rolar&&<button type="button" className="die" aria-label={'Rolar '+ATTR_NOME[a]} title={'Rolar '+ATTR_NOME[a]} onClick={()=>rolar(a)}><D20 size={16}/></button>}
    </div>)}
  </div>;
}

export default function Ficha({id,uid}:{id:string;uid:string}){
  const {c,status,put,flush,latest}=useFicha(id);
  const {roll}=useDados();
  const [role,setRole]=useState<string>();
  const [campanha,setCampanha]=useState('');
  const [tema,setTema]=useState<Tema>();
  useTema(tema);
  const [jogador,setJogador]=useState('');
  const [tab,setTab]=useState('Combate');
  const [hidden,setHidden]=useState(false);
  const [extra,setExtra]=useState({dados:0,mod:0});
  // no celular o painel começa fechado e abre por cima, embaixo da tela
  const [painel,setPainel]=useState(()=>{if(matchMedia('(max-width:900px)').matches)return false;try{return localStorage.getItem('snoop-painel')!=='0'}catch{return true}});
  const [expr,setExpr]=useState('');
  useEffect(()=>{if(!c)return;
    db.from('campaign_members').select('role').eq('campaign_id',c.campaign_id).eq('user_id',uid).maybeSingle().then(({data})=>setRole(data?.role));
    db.from('campaigns').select().eq('id',c.campaign_id).maybeSingle().then(({data})=>{setCampanha(data?.name??'');setTema(data?.theme)});
    nomes([c.owner_id]).then(n=>setJogador(n[c.owner_id]??''));
  },[c?.campaign_id]);
  if(c===undefined)return <main><p>Carregando…</p></main>;
  if(!c)return <Pagina titulo="Ficha não encontrada"><a href="#/agentes">Voltar</a></Pagina>;

  const data=c.data, k=calcular(data);
  const can=!!role&&role!=='espectador'&&(c.owner_id===uid||mestre(role));
  const num=(g:'skills'|'outros'|'res',key:string,def=0)=><Num className="n" aria-label={key} disabled={!can}
    value={data[g]?.[key]??def} onChange={v=>put({[g]:{...latest()[g],[key]:v}})}/>;
  const res=(key:string,v:number)=>put({res:{...latest().res,[key]:v}});
  const setText=(key:string,v:string)=>put({text:{...latest().text,[key]:v}});
  const txt=(key:string,label=key)=><label className="campo"><small>{label}</small><input disabled={!can} value={data.text?.[key]??''} onChange={e=>setText(key,e.target.value)}/></label>;
  const area=(key:string,rows=5)=><div className="area" key={key}><small>{key}</small><TextoRico label={key} rows={rows} disabled={!can} value={data.text?.[key]??''} onChange={v=>setText(key,v)}/></div>;

  const opts={p_hidden:hidden,p_dados:extra.dados,p_mod:extra.mod};
  const skill=async(s:string)=>{
    if(TREINADA.includes(s)&&!(data.skills?.[s])&&!await confirmar(`${s} é somente treinada. Rolar mesmo assim?`))return;
    await flush();await roll('roll_skill',{p_char:id,p_skill:s,...opts})};
  const agir=async(i:number)=>{await flush();await roll('roll_action',{p_char:id,p_index:i,...opts})};
  const livre=async(e:React.FormEvent)=>{e.preventDefault();await flush();await roll('roll_free',{p_campaign:c.campaign_id,p_expr:expr,p_hidden:hidden,p_char:id})};
  const togglePainel=()=>{setPainel(!painel);try{localStorage.setItem('snoop-painel',painel?'0':'1')}catch{/* ignora */}};

  const tabs=['Combate','Habilidades','Rituais','Inventário','Evolução','Descrição'];
  const morrendo=k.pvMax>0&&k.pv<=0, enlouquecendo=k.pdMax>0&&k.pd<=0;
  const marcas=data.res?.Marcas??0;
  const patente=patenteDe(data.res?.PP??0);

  return <div className={'ficha-wrap'+(painel?' com-painel':'')}>
    <div className="ficha" style={{'--cor':data.color??'var(--destaque)'} as React.CSSProperties}>
      <header className="cabecalho">
        <Foto src={data.photo} label="Foto" onPick={can?photo=>put({photo}):undefined}/>
        <div className="identidade">
          <label className="campo"><small>Personagem</small><input readOnly value={c.name}/></label>
          <label className="campo"><small>Jogador</small><input readOnly value={jogador}/></label>
          {txt('Origem')}
          <label className="campo"><small>Classe</small><select disabled={!can} value={k.classe??data.text?.Classe??''} onChange={e=>setText('Classe',e.target.value)}>
            <option value="">escolher…</option>{Object.keys(CLASSES).map(x=><option key={x}>{x}</option>)}
            {data.text?.Classe&&!k.classe&&<option>{data.text.Classe}</option>}</select></label>
          {txt('Trilha')}
          <label className="campo"><small>Cor do dado</small><input type="color" disabled={!can} value={data.color??'#a57ce8'} onChange={e=>put({color:e.target.value})}/></label>
        </div>
        <div className="barra-topo">
          <button onClick={togglePainel} aria-pressed={painel} title="Mostrar ou esconder as rolagens">Rolagens</button>
          <button className="link" onClick={()=>go('/campanha/'+c.campaign_id)}>Campanha: {campanha}</button>
          <span role="status">{status}</span>
        </div>
      </header>

      <div className="colunas">
        <section>
          <Diagrama data={data} edit={can} setAttr={(a,v)=>put({attr:{...latest().attr,[a]:v}})} rolar={can?skill:undefined}/>
          <div className="numeros">
            <label><small>NEX</small><select disabled={!can} value={nexDe(data)} onChange={e=>setText('NEX',e.target.value+'%')}>
              {NEXS.map(n=><option key={n} value={n}>{n}%</option>)}{!NEXS.includes(nexDe(data))&&<option value={nexDe(data)}>{nexDe(data)}%</option>}</select></label>
            {data.mode==='nivel'&&<label><small>Nível</small><input className="n" type="number" min={1} max={20} disabled={!can} value={nivelDe(data)} onChange={e=>put({level:Number(e.target.value)})}/></label>}
            <label><small>PD / turno</small><output>{k.turno}</output></label>
            <label><small>Deslocamento</small><input disabled={!can} value={data.text?.Deslocamento??'9m / 6q'} onChange={e=>setText('Deslocamento',e.target.value)}/></label>
          </div>
          <Barra label="Vida" cls="pv" value={k.pv} max={k.pvMax} onChange={can?v=>res('PV',v):undefined}/>
          <Barra label="Determinação" cls="pd" value={k.pd} max={k.pdMax} onChange={can?v=>res('PD',v):undefined}/>
          {(morrendo||enlouquecendo)&&<div className="perigo">
            <b>{[morrendo&&'Morrendo',enlouquecendo&&'Enlouquecendo'].filter(Boolean).join(' · ')}</b>
            <div>{[1,2,3].map(i=><button key={i} disabled={!can} aria-label={`Marca ${i}`} className={'marca-turno'+(marcas>=i?' on':'')} onClick={()=>res('Marcas',marcas===i?i-1:i)}/>)}</div>
            {can&&<button className="curar" onClick={()=>put({res:{...latest().res,Marcas:0,...(morrendo?{PV:1}:{}),...(enlouquecendo?{PD:1}:{})}})}>Curar</button>}
          </div>}
          <details className="ajustes"><summary>Ajustar máximos</summary>
            <label className="check"><input type="checkbox" disabled={!can} checked={!data.manual} onChange={e=>put({manual:!e.target.checked,res:{...latest().res,'PV máx.':k.pvMax,'PD máx.':k.pdMax}})}/> Calcular pela classe e {data.mode==='nivel'?'nível':'NEX'}</label>
            {k.auto?<><label className="check">PV extra {num('res','PV extra')}</label><label className="check">PD extra {num('res','PD extra')}</label></>
              :<><label className="check">PV máx. {num('res','PV máx.')}</label><label className="check">PD máx. {num('res','PD máx.')}</label></>}
            {!k.classe&&<small>Escolha a classe para o cálculo automático.</small>}
          </details>

          <div className="defesa">
            <div className="escudo"><strong>{k.defesa}</strong></div>
            <div><b>Defesa</b><small>10 + AGI + equip. {num('res','Bônus de Defesa')} + outros {num('res','Defesa outros')}</small></div>
            <div><small>Bloqueio</small><strong>{k.bloqueio}</strong></div>
            <div><small>Esquiva</small><strong>{k.esquiva}</strong></div>
          </div>
          {txt('Proteção')}{txt('Resistências')}{txt('Proficiências')}
        </section>

        <section>
          <h3 className="centrado">Perícias</h3>
          <table className="pericias"><thead><tr><th></th><th>Perícia</th><th>Dados</th><th>Bônus</th><th>Treino</th><th>Outros</th></tr></thead><tbody>
            {SKILLS.map(s=>{const g=data.skills?.[s]??0;return <tr key={s} className={'t'+g}>
              <td>{can&&<button className="die" aria-label={'Rolar '+s} title={'Rolar '+s} onClick={()=>skill(s)}><D20/></button>}</td>
              <td>{s}{TREINADA.includes(s)&&'*'}{CARGA.includes(s)&&'+'}</td>
              <td>({skillAttr(s)})</td><td>({k.skill(s)})</td>
              <td><select aria-label={'Treino em '+s} disabled={!can} value={g} onChange={e=>put({skills:{...latest().skills,[s]:Number(e.target.value)}})}>
                {GRAUS.map(([v,n])=><option key={v} value={v} title={n}>{v}</option>)}{!GRAUS.some(x=>x[0]===g)&&<option value={g}>{g}</option>}</select></td>
              <td>{num('outros',s)}</td></tr>})}
          </tbody></table>
          <small>+ penalidade de carga · * somente treinada</small>
        </section>

        <section className="terceira">
          <Abas abas={tabs} atual={tab} set={setTab}/>
          {can&&tab!=='Evolução'&&tab!=='Descrição'&&<div className="mesa">
            <form onSubmit={livre}><input value={expr} onChange={e=>setExpr(e.target.value)} placeholder="Rolar dados: 2d6+3" aria-label="Rolar dados" required/>
              <button className="die" aria-label="Rolar"><D20 size={26}/></button></form>
            <div>
              <label className="check">± dados <Num className="n" value={extra.dados} onChange={dados=>setExtra({...extra,dados})}/></label>
              <label className="check">± bônus <Num className="n" value={extra.mod} onChange={mod=>setExtra({...extra,mod})}/></label>
              <label className="check"><input type="checkbox" checked={hidden} onChange={e=>setHidden(e.target.checked)}/> oculta</label>
            </div>
          </div>}

          {tab==='Combate'&&<Acoes tipo="Ataque" acts={data.acts??[]} edit={can} set={acts=>put({acts})} rolar={agir}/>}
          {tab==='Habilidades'&&<><Acoes tipo="Habilidade" acts={data.acts??[]} edit={can} set={acts=>put({acts})} rolar={agir}/>{area('Poderes e rituais')}</>}
          {tab==='Rituais'&&<Acoes tipo="Ritual" acts={data.acts??[]} edit={can} set={acts=>put({acts})} rolar={agir}/>}
          {tab==='Inventário'&&<>
            <div className={'carga'+(k.sobre?' estourou':'')}>Carga: <b>{k.carga} / {k.cargaMax}</b> espaços
              {k.sobre&&<span> · sobrecarregado: −5 na Defesa e nas perícias com +</span>}
              <label className="check">extra {num('res','Carga extra')}</label></div>
            <div className="carga">
              <label className="check">PP {num('res','PP')}</label> <b>{patente.nome}</b> · crédito {patente.credito.toLowerCase()}
              <small>{ROMANO.map((r,i)=>`Cat. ${r}: ${(data.acts??[]).filter(a=>a.type==='Item'&&a.category===r).length}/${patente.itens[i]}`).join(' · ')}</small>
            </div>
            <Acoes tipo="Item" acts={data.acts??[]} edit={can} set={acts=>put({acts})} rolar={agir}/>
            {area('Inventário')}
          </>}
          {tab==='Evolução'&&<Evolucao data={data} edit={can} put={put} latest={latest}/>}
          {tab==='Descrição'&&<>{area('Aparência',3)}{area('Personalidade',3)}{area('Histórico',6)}{area('Objetivo',2)}{area('Anotações',6)}</>}
        </section>
      </div>
    </div>
    {painel&&<aside className="painel"><button className="fechar" onClick={togglePainel}>Fechar</button><Feed campaign={c.campaign_id}/></aside>}
  </div>;
}

function Evolucao({data,edit,put,latest}:{latest:()=>Data;data:Data;edit:boolean;put:(p:Partial<Data>)=>void}){
  const k=calcular(data), l=nivelDe(data), porNivel=data.mode==='nivel';
  const subir=async()=>{
    const n=Math.min(20,l+1);
    const novo=porNivel?{level:n}:{text:{...data.text,NEX:(n===20?99:n*5)+'%'}};
    const depois=calcular({...data,...novo});
    const lista=k.classe?ganhos(k.classe,n):[];
    if(!await confirmar(`Subir para ${rotuloNivel(data,n)}?\nPV ${k.pvMax} → ${depois.pvMax}\nPD ${k.pdMax} → ${depois.pdMax}${lista.length?'\n\nGanha:\n• '+lista.join('\n• '):''}`))return;
    // os valores atuais sobem junto com o máximo
    // relê a ficha: ela pode ter mudado com a janela aberta
    const d=latest(),a=calcular(d),z=calcular({...d,...novo});
    put({...novo,res:{...d.res,PV:a.pv+z.pvMax-a.pvMax,PD:a.pd+z.pdMax-a.pdMax}});
  };
  return <div>
    <label className="check">Progressão <select disabled={!edit} value={data.mode??'nex'} onChange={e=>
      put(e.target.value==='nivel'?{mode:'nivel',level:data.level??Math.max(1,l)}:{mode:'nex'})}>
      <option value="nex">Por NEX (padrão)</option><option value="nivel">Nível + NEX (regra opcional)</option></select></label>
    <p>{porNivel?'O nível define PV, PD e habilidades. O NEX mede só a exposição ao paranormal (rituais, afinidade, Presença Perturbadora).'
      :'Cada 5% de NEX é um degrau: aumenta PV, PD e libera habilidades.'}</p>
    {edit&&l<20&&<button className="cta" onClick={subir}>Subir {porNivel?'de nível':'o NEX'}</button>}
    {!k.classe?<p>Escolha a classe no topo da ficha para ver a trilha de evolução.</p>:
      <ol className="trilha">{Array.from({length:20},(_,i)=>i+1).map(n=><li key={n} className={n<=l?'feito':n===l+1?'proximo':''}>
        <b>{rotuloNivel(data,n)}</b><span>{ganhos(k.classe!,n).join(' · ')||'—'}</span></li>)}</ol>}
  </div>;
}
