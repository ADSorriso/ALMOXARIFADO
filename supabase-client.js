/* ALMOX GGF: Supabase Auth + PostgREST (somente chave publicável). */
(function(){
 const ROOT='https://wfhucjjlhclenlsvqcvk.supabase.co';
 const KEY='sb_publishable_VyR2uFU6kdb2JIfHYRQ1FA_nmLcap7e';
 const STORE='almox-ggf-session-v1';
 let session=null;
 try{session=JSON.parse(localStorage.getItem(STORE)||'null')}catch{}
 const defaults={organization:'Almoxarifado',orderPrefix:'PED'};
 const headers=()=>({'apikey':KEY,'Authorization':'Bearer '+(session?.access_token||KEY),'Content-Type':'application/json'});
 const errorText=async r=>{let d={};try{d=await r.json()}catch{};throw Error(d.message||d.msg||d.error_description||d.error||'Falha na comunicação com o Supabase ('+r.status+').')};
 async function request(path,options={}){const r=await fetch(ROOT+path,{...options,headers:{...headers(),...(options.headers||{})}});if(!r.ok)await errorText(r);if(r.status===204)return null;return r.json()}
 function persist(data){session=data; if(data)localStorage.setItem(STORE,JSON.stringify(data));else localStorage.removeItem(STORE)}
 async function refresh(){if(!session?.refresh_token)return false;if(session.expires_at&&session.expires_at>Date.now()/1000+90)return true;try{const r=await fetch(ROOT+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token})});if(!r.ok)await errorText(r);const d=await r.json();persist({...d,expires_at:Math.floor(Date.now()/1000)+d.expires_in});return true}catch{persist(null);return false}}
 async function login(email,password){const r=await fetch(ROOT+'/auth/v1/token?grant_type=password',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password})});if(!r.ok)await errorText(r);const d=await r.json();persist({...d,expires_at:Math.floor(Date.now()/1000)+d.expires_in});return d}
 async function register(password){const r=await fetch(ROOT+'/auth/v1/signup',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({email:'ricaels55@gmail.com',password})});if(!r.ok)await errorText(r);return r.json()}
 async function logout(){try{if(session)await request('/auth/v1/logout',{method:'POST'})}catch{}persist(null);location.reload()}
 const authUI=()=>{let el=document.querySelector('#ggf-auth');if(el)return el;el=document.createElement('div');el.id='ggf-auth';el.innerHTML='<div class="ggf-login-card"><div class="ggf-login-brand">ALMOX <span>GGF</span></div><p>Gestão de Frota e Almoxarifado</p><h2>Acesso privado</h2><p>Entre com seu e-mail e senha para acessar os registros.</p><form id="ggf-login-form"><label>E-mail<input name="email" type="email" autocomplete="username" value="ricaels55@gmail.com" readonly required></label><label>Senha<input name="password" type="password" autocomplete="current-password" minlength="8" required></label><button type="submit">Entrar no sistema</button><button type="button" id="ggf-first-access">Criar meu primeiro acesso</button><p class="ggf-login-error" role="alert"></p></form></div>';document.body.appendChild(el);el.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const b=el.querySelector('button[type=submit]');const error=el.querySelector('.ggf-login-error');b.disabled=true;error.textContent='';try{const fd=new FormData(e.target);await login(fd.get('email'),fd.get('password'));el.remove();await window.GGFBackend.onLogin()}catch(ex){error.textContent=ex.message}finally{b.disabled=false}});el.querySelector('#ggf-first-access').addEventListener('click',async()=>{const password=el.querySelector('[name=password]');const error=el.querySelector('.ggf-login-error');if(!password.reportValidity())return;error.textContent='';try{const result=await register(password.value);if(result.access_token){persist({...result,expires_at:Math.floor(Date.now()/1000)+result.expires_in});el.remove();await window.GGFBackend.onLogin()}else error.textContent='Cadastro solicitado. Verifique o e-mail de confirmação e depois entre com sua senha.'}catch(ex){error.textContent=ex.message}});return el};
 async function init(){if(await refresh()){window.GGFBackend.onLogin();return}authUI()}
 async function api(path,method='GET',body){if(!await refresh()){authUI();throw Error('Sua sessão terminou. Entre novamente.')}
 if(path==='state'){
  const [items,settings]=await Promise.all([request('/rest/v1/ggf_records?select=id,kind,payload&order=created_at.asc'),request('/rest/v1/ggf_settings?select=payload&limit=1')]);
  const out={orders:[],vehicles:[],oil:[],tires:[],filters:[],settings:{...defaults,...(settings[0]?.payload||{})}};
  items.forEach(row=>{if(out[row.kind])out[row.kind].push({...row.payload,id:row.id})});return out;
 }
 if(path==='settings'&&method==='PUT'){
  const userId=session.user.id;const rows=await request('/rest/v1/ggf_settings?on_conflict=user_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({user_id:userId,payload:body})});return {settings:rows[0].payload};
 }
 const parts=path.split('/');if(parts[0]!=='records'||!['orders','vehicles','oil','tires','filters'].includes(parts[1]))throw Error('Operação desconhecida');const kind=parts[1];
 if(method==='POST'){
  const payload={...body};delete payload.id;const rows=await request('/rest/v1/ggf_records',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({id:body.id||crypto.randomUUID(),kind,payload})});return {record:{...rows[0].payload,id:rows[0].id}};
 }
 if((method==='PATCH'||method==='PUT')&&parts[2]){
  const id=encodeURIComponent(parts[2]);const existing=await request('/rest/v1/ggf_records?id=eq.'+id+'&kind=eq.'+kind+'&select=payload');if(!existing.length)throw Error('Registro não encontrado');const payload={...existing[0].payload,...body};delete payload.id;
  const rows=await request('/rest/v1/ggf_records?id=eq.'+id+'&kind=eq.'+kind,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({payload,updated_at:new Date().toISOString()})});if(!rows.length)throw Error('Sem permissão para alterar este registro');return {record:{...rows[0].payload,id:rows[0].id}};
 }
 throw Error('Operação não disponível');
 }
 window.GGFBackend={api,init,onLogin:null,logout};
})();
