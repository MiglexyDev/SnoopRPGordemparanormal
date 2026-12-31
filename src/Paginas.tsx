// Agentes, Campanhas e detalhe da campanha.
import {Rico,TextoRico,useTema,Tema} from './extras';
import {avisar,confirmar,perguntar} from './dialogos';
import {useEffect,useState} from 'react';
import {db,run} from './supabase';
import {Char} from './regras';
import {Pagina,Abas,Foto,field,go,useCampanhas,mestre,nomes,lerImagem,Campaign} from './ui';
import {Feed} from './dados';
import Combate from './Combate';

function useAgentes(campaign?:string,owner?:string){
  const [list,setList]=useState<Char[]|null>(null);
  const [players,setPlayers]=useState<Record<string,string>>({});
  const load=async()=>{
    let q=db.from('characters').select().eq('archived',false);
    if(campaign)q=q.eq('campaign_id',campaign);
    if(owner)q=q.eq('owner_id',owner);
    const c=await run(q.order('name')) as Char[];
    setList(c);setPlayers(await nomes(c.map(x=>x.owner_id)));
  };
  useEffect(()=>{load()},[campaign,owner]);
  return {list,players,load};
}

function Cartao({c,sub,load}:{c:Char;sub:string;load?:()=>void}){
  const mudar=async(v:object)=>{await run(db.from('characters').update(v).eq('id',c.id));load!()};
  return <article className="cartao">
    <Foto src={c.data.photo} size={128} label="?"/>
    <div><h3>{c.name}</h3><span>{c.data.text?.Classe||'Sem classe'}</span>
      <small>Registrado em {new Date(c.created_at).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit'})}</small>
      <small>{sub}</small>
      <button className="cta" onClick={()=>go('/ficha/'+c.id)}>Acessar Ficha</button></div>
    {load&&<details className="engrenagem"><summary aria-label={'Opções de '+c.name}>⚙</summary><div>
      <button onClick={async()=>{const name=(await perguntar('Novo nome',c.name))?.trim();if(name)mudar({name})}}>Renomear</button>
      <button className="remover" onClick={async()=>{if(await confirmar(`Arquivar "${c.name}"?`))mudar({archived:true})}}>Arquivar</button></div></details>}
  </article>;
}

async function criarAgente(campaign_id:string){
  const name=(await perguntar('Nome do personagem'))?.trim();if(!name)return;
  const c=await run(db.from('characters').insert({campaign_id,name,data:{text:{NEX:'5%',Deslocamento:'9m / 6q'}}}).select('id').single()) as {id:string};
  go('/ficha/'+c.id);
}

export function Agentes({uid}:{uid:string}){
  const {list,load}=useAgentes(undefined,uid);
  const camps=useCampanhas(uid).list;
  const [camp,setCamp]=useState('');
  const jogaveis=(camps??[]).filter(c=>c.role&&c.role!=='espectador');
  const alvo=camp||jogaveis[0]?.id;
  return <Pagina titulo="Meus agentes" larga acoes={jogaveis.length>0&&<>
      <select aria-label="Campanha do novo agente" value={alvo} onChange={e=>setCamp(e.target.value)}>{jogaveis.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <button className="cta" onClick={()=>criarAgente(alvo!)}>Novo agente</button></>}>
    {!list||!camps?<p>Carregando…</p>:<>
      {!jogaveis.length&&<p>Para criar um agente, primeiro <a href="#/campanhas">crie ou entre em uma campanha</a>.</p>}
      {!list.length&&<p>Você ainda não criou nenhum agente.</p>}
      <div className="grade">{list.map(c=><Cartao key={c.id} c={c} sub={camps.find(x=>x.id===c.campaign_id)?.name??''} load={load}/>)}</div>
    </>}
  </Pagina>;
}

export function Campanhas({uid}:{uid:string}){
  const {list,load}=useCampanhas(uid);
  return <Pagina titulo="Campanhas" larga>
    {!list?<p>Carregando…</p>:!list.length?<p>Crie uma campanha ou entre com um código de convite.</p>:
    <div className="mural">{list.map(c=><button className="capa" key={c.id} onClick={()=>go('/campanha/'+c.id)}>
      <span className="imagem" style={c.photo?{backgroundImage:`url(${c.photo})`}:undefined}>{!c.photo&&c.name[0]}</span>
      <span className="info"><b>{c.name}</b><span>{c.description.replace(/\*\*/g,'')||'Sem descrição ainda.'}</span>
        <span className="selos"><em>{c.role==='proprietario'?'proprietário':c.role}</em><small>{c.status}</small></span></span>
    </button>)}</div>}
    <div className="entrar-criar">
      <form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;
        await run(db.from('campaigns').insert({name:field(e,'name')}));f.reset();load()}}>
        <h2>Nova campanha</h2><input name="name" placeholder="Nome da campanha" maxLength={80} required/><button className="cta">Criar campanha</button></form>
      <form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,p_code=field(e,'code');
        const name=await run(db.rpc('invite_preview',{p_code}));
        if(!name)return avisar('Convite inválido ou expirado.');
        if(await confirmar(`Entrar na campanha "${name}"?`)){await run(db.rpc('accept_invite',{p_code}));f.reset();load()}}}>
        <h2>Recebeu um convite?</h2><input name="code" placeholder="Código de convite" required/><button>Entrar com convite</button></form>
    </div>
  </Pagina>;
}

type Member={user_id:string;role:string;profiles:{display_name:string;photo?:string}};
type Invite={code:string;uses:number;max_uses:number};

export function Campanha({id,uid}:{id:string;uid:string}){
  const [c,setC]=useState<(Campaign&{theme?:Tema})|null>();
  const [members,setMembers]=useState<Member[]>([]);
  const [invites,setInvites]=useState<Invite[]>([]);
  const [aba,setAba]=useState('Agentes');
  const [ed,setEd]=useState<{name:string;description:string;theme:Tema}|null>(null);
  useTema(ed?ed.theme:c?.theme);
  const tema=(v:Tema)=>setEd(x=>x&&{...x,theme:{...x.theme,...v}});
  const {list,players,load:recarregar}=useAgentes(id);
  const me=members.find(m=>m.user_id===uid)?.role;
  const load=async()=>{
    const {data}=await db.from('campaigns').select().eq('id',id).maybeSingle();setC(data as Campaign|null);
    setMembers(await run(db.from('campaign_members').select('user_id,role,profiles(display_name,photo)').eq('campaign_id',id)) as unknown as Member[]);
    setInvites(await run(db.from('invitations').select().eq('campaign_id',id).eq('revoked',false)) as Invite[]);
  };
  useEffect(()=>{load()},[id]);
  if(c===undefined)return <main><p>Carregando…</p></main>;
  if(!c)return <Pagina titulo="Campanha não encontrada"><a href="#/campanhas">Voltar</a></Pagina>;
  const salvar=async(v:object)=>{await run(db.from('campaigns').update(v).eq('id',id));await load()};
  const apagar=async()=>{
    const nome=await perguntar(`Apagar "${c.name}" de vez?\nAs fichas de todos os jogadores, ameaças, itens e rolagens somem junto, sem volta.\nDigite o nome da campanha para confirmar.`);
    if(nome===null)return;
    if(nome.trim()!==c.name.trim())return avisar('O nome não confere. Nada foi apagado.');
    const apagadas=await run(db.from('campaigns').delete().eq('id',id).select('id'));
    if(!apagadas.length)return avisar('Não foi possível apagar. Confira se rodou o 004 no Supabase.');
    go('/campanhas');
  };
  const membro=(who:string)=>({campaign_id:id,user_id:who});
  return <main className="larga">
    <a href="#/campanhas">Voltar às campanhas</a>
    <div className={'campanha-topo'+(c.photo?'':' sem-capa')}>
      {c.photo&&<img src={c.photo} alt=""/>}
      <div><h1>{c.name}</h1>
        <p className="desc"><Rico t={c.description||'Sem descrição ainda.'}/></p>
        <div className="botoes">
          {mestre(me)&&<><button onClick={()=>setEd(ed?null:{name:c.name,description:c.description,theme:c.theme??{}})}>{ed?'Fechar edição':'Editar campanha'}</button>
            <button className="cta" onClick={()=>go('/escudo/'+id)}>Escudo do Mestre</button></>}
          {me&&me!=='espectador'&&<button onClick={()=>criarAgente(id)}>Novo agente</button>}
        </div></div>
    </div>
    {ed&&<form onSubmit={async e=>{e.preventDefault();
        if(!ed.name.trim())return avisar('Dê um nome à campanha.');
        await salvar({name:ed.name.trim(),description:ed.description,theme:ed.theme});setEd(null)}}>
      <label>Nome <input value={ed.name} maxLength={80} required onChange={e=>setEd({...ed,name:e.target.value})}/></label>
      <label className="arquivo">Trocar foto da capa<input type="file" accept="image/*" onChange={async e=>{const f=e.target.files?.[0];if(f)salvar({photo:await lerImagem(f,900,450)})}}/></label>
      <TextoRico label="Descrição da campanha" rows={5} value={ed.description} onChange={description=>setEd(x=>x&&{...x,description})}/>
      <fieldset><legend>Tema desta campanha e das fichas dela</legend>
        {([['fundo','Fundo','#121212'],['painel','Painéis','#1e1e1e'],['destaque','Destaque','#8a35e0'],['texto','Texto','#ece9f2']] as const).map(([k,nome,padrao])=>
          <label className="check" key={k}>{nome}<input type="color" value={ed.theme[k]??padrao} onChange={e=>tema({[k]:e.target.value})}/></label>)}
        <div className="botoes"><label className="arquivo">Trocar logo<input type="file" accept="image/*" onChange={async e=>{const f=e.target.files?.[0];if(f)tema({logo:await lerImagem(f,256,0)})}}/></label>
          <button type="button" onClick={()=>setEd({...ed,theme:{}})}>Voltar ao tema padrão</button></div>
      </fieldset>
      <button className="cta">Salvar campanha</button>
      {me==='proprietario'&&<button type="button" className="remover arquivo" onClick={apagar}>Apagar campanha</button>}
    </form>}
    <div className="secoes"><Abas abas={['Agentes','Jogadores','Combates','Rolagens']} atual={aba} set={setAba}/></div>
    {aba==='Agentes'&&<><div className="grade">{list?.map(a=><Cartao key={a.id} c={a} sub={players[a.owner_id]??''} load={a.owner_id===uid||mestre(me)?recarregar:undefined}/>)}</div>
      {list&&!list.length&&<p>Nenhum agente nesta campanha.</p>}</>}
    {aba==='Jogadores'&&<>
      {members.map(m=><div className="row" key={m.user_id}><a className="quem" href={'#/perfil/'+m.user_id}><Foto src={m.profiles.photo} size={36} label="?"/><b>{m.profiles.display_name}</b></a>
        {me==='proprietario'&&m.user_id!==uid?<>
          <select value={m.role} onChange={async e=>{await run(db.from('campaign_members').update({role:e.target.value}).match(membro(m.user_id)));load()}}>
            <option value="mestre">mestre</option><option value="jogador">jogador</option><option value="espectador">espectador</option></select>
          <button onClick={async()=>{if(await confirmar('Remover participante?')){await run(db.from('campaign_members').delete().match(membro(m.user_id)));load()}}}>Remover</button>
        </>:<span>{m.role}</span>}</div>)}
      {mestre(me)&&<>
        <h2>Convites</h2>
        {invites.map(i=><div className="row" key={i.code}><code>{i.code}</code><span>{i.uses}/{i.max_uses} usos</span>
          <button onClick={async()=>{await run(db.from('invitations').update({revoked:true}).eq('code',i.code));load()}}>Revogar</button></div>)}
        <button onClick={async()=>{await run(db.from('invitations').insert({campaign_id:id}));load()}}>Gerar convite (7 dias)</button>
      </>}
    </>}
    {aba==='Combates'&&(mestre(me)?<Combate campaign={id} chars={list??[]} hidden/>:<p>O mestre controla o combate pelo Escudo.</p>)}
    {aba==='Rolagens'&&<Feed campaign={id}/>}
  </main>;
}
