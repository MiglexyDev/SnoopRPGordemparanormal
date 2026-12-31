import {avisar} from './dialogos';
import {useEffect,useState} from 'react';
import {db,run} from './supabase';
import {DadosProvider} from './dados';
import {field,go,useRoute,Pagina} from './ui';
import Ficha from './Ficha';
import Escudo from './Escudo';
import Homebrew from './Homebrew';
import {Agentes,Campanhas,Campanha} from './Paginas';
import PaginaPerfil,{Eu} from './Perfil';
import Sobre from './Sobre';
import Ameacas from './Ameacas';

const MENU=[['agentes','Agentes'],['campanhas','Campanhas'],['ameacas','Ameaças'],['homebrew','Homebrew'],['sobre','Sobre']];

export default function App(){
  const [uid,setUid]=useState<string|null|undefined>(undefined);
  const [recover,setRecover]=useState(false);
  const [page,id]=useRoute();
  useEffect(()=>{const {data}=db.auth.onAuthStateChange((ev,s)=>{
    setUid(s?.user.id??null); if(ev==='PASSWORD_RECOVERY')setRecover(true);
  });return()=>data.subscription.unsubscribe()},[]);

  const ativa=page==='ficha'?'agentes':page==='campanha'||page==='escudo'?'campanhas':page;
  let corpo;
  if(uid===undefined)corpo=<main><p>Carregando…</p></main>;
  else if(recover)corpo=<main><form onSubmit={async e=>{e.preventDefault();
      await run(db.auth.updateUser({password:field(e,'password')}));setRecover(false)}}>
    <input name="password" type="password" minLength={8} placeholder="Nova senha" required/><button className="cta">Salvar senha</button></form></main>;
  else if(page==='sobre')corpo=<Sobre uid={uid}/>;
  else if(!uid)corpo=page==='entrar'?<Login/>:<Bloqueada/>;
  else if(page==='ficha'&&id)corpo=<Ficha key={id} id={id} uid={uid}/>;
  else if(page==='perfil')corpo=<PaginaPerfil key={id||uid} id={id||uid} uid={uid}/>;
  else if(page==='campanhas')corpo=<Campanhas uid={uid}/>;
  else if(page==='campanha'&&id)corpo=<Campanha key={id} id={id} uid={uid}/>;
  else if(page==='escudo'&&id)corpo=<Escudo key={id} id={id} uid={uid}/>;
  else if(page==='ameacas')corpo=<Ameacas uid={uid}/>;
  else if(page==='homebrew')corpo=<Homebrew uid={uid}/>;
  else corpo=<Agentes uid={uid}/>;

  const app=<>
    <div className="topo">
      <a className="marca" href="#/"><img src="logo.png" alt="" width={36} height={36}/><b>S.N.O.O.P</b></a>
      <nav>{MENU.map(([k,t])=><a key={k} href={'#/'+k} className={ativa===k||(k==='agentes'&&!ativa)?'on':''}>{t}</a>)}</nav>
      {uid?<><Eu uid={uid}/><button onClick={async()=>{await db.auth.signOut();go('/entrar')}}>Sair</button></>:<button className="cta" onClick={()=>go('/entrar')}>Entrar</button>}
    </div>
    <div className="conteudo">{corpo}</div>
    <footer>
      <div><a href="#/sobre">Sobre o S.N.O.O.P</a></div>
      <p>Ordem Paranormal pertence aos seus criadores e à Jambô Editora. O S.N.O.O.P é um projeto de fã, não oficial e sem vínculo com eles.</p>
    </footer>
  </>;
  return uid?<DadosProvider uid={uid}>{app}</DadosProvider>:app;
}

function Bloqueada(){
  return <main className="centro"><img src="logo.png" alt="" width={120} height={120}/>
    <h2>Entre na sua conta para acessar esta página</h2>
    <button className="cta" onClick={()=>go('/entrar')}>Entrar</button></main>;
}

function Login(){
  const [signup,setSignup]=useState(false);
  const [email,setEmail]=useState('');
  return <Pagina titulo={signup?'Criar conta':'Entrar'}>
    <form onSubmit={async e=>{e.preventDefault();const password=field(e,'password');
      if(signup){const d=await run(db.auth.signUp({email,password,options:{data:{display_name:field(e,'name')}}}));
        if(!d.session)avisar('Confirme o cadastro pelo link enviado ao seu email.');else go('/agentes')}
      else{await run(db.auth.signInWithPassword({email,password}));go('/agentes')}}}>
      {signup&&<input name="name" placeholder="Nome de exibição" maxLength={40} required/>}
      <input type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} required/>
      <input name="password" type="password" placeholder="Senha" minLength={8} required/>
      <button className="cta">{signup?'Criar conta':'Entrar'}</button>
    </form>
    <button onClick={()=>run(db.auth.signInWithOAuth({provider:'discord',options:{redirectTo:location.origin+location.pathname}}))}>Entrar com Discord</button>
    <button className="link" onClick={()=>setSignup(!signup)}>{signup?'Já tenho conta':'Criar conta nova'}</button>
    <button className="link" onClick={async()=>{if(!email)return avisar('Preencha o email primeiro.');
      await run(db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname}));avisar('Email enviado.')}}>Esqueci a senha</button>
  </Pagina>;
}
