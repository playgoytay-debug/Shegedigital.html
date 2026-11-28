// Shege Digital Academy - zero-dependency server (Node 22.13+)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {DatabaseSync}=require('node:sqlite');
const PORT=process.env.PORT||3000, AU=process.env.ADMIN_USER||'abelgoytay', AP=process.env.ADMIN_PASS||'Abi@1213';
const db=new DatabaseSync(process.env.DB_FILE||path.join(__dirname,'academy.db'));
db.exec(`create table if not exists users(id integer primary key,name text,phone text unique,hash text,role text default 'student',dept text default '',done text default '{}',created integer);
create table if not exists sessions(token text primary key,uid integer,exp integer);
create table if not exists settings(k text primary key,v text);`);
const Q=(s,...a)=>db.prepare(s).get(...a), A=(s,...a)=>db.prepare(s).all(...a), R=(s,...a)=>db.prepare(s).run(...a);
const hash=(p,salt=crypto.randomBytes(16).toString('hex'))=>salt+':'+crypto.scryptSync(p,salt,32).toString('hex');
const check=(p,h)=>{const[s,x]=h.split(':');const y=crypto.scryptSync(p,s,32);return crypto.timingSafeEqual(y,Buffer.from(x,'hex'))};
// admin account is (re)created from ADMIN_USER / ADMIN_PASS on every start
R('delete from users where role=?','admin');
R('insert into users(name,phone,hash,role,created) values(?,?,?,?,?)','Admin',AU,hash(AP),'admin',Date.now());
const mk=(p,n)=>({id:p+n,title:'Course '+n,steps:[1,2,3,4].map(s=>({t:'Step '+s,c:'Write the lesson for step '+s+' here.'}))});
const DEF={live:'ShegeDigitalAcademy-Class1',depts:[{id:'d1',name:'Department 1',courses:[1,2,3,4].map(n=>mk('c',n))},{id:'d2',name:'Department 2',courses:[1,2,3,4].map(n=>mk('e',n))}]};
const getCfg=()=>{const r=Q('select v from settings where k=?','cfg');return r?JSON.parse(r.v):DEF};
const send=(res,code,obj,h={})=>{res.writeHead(code,{'Content-Type':'application/json','X-Content-Type-Options':'nosniff',...h});res.end(JSON.stringify(obj))};
const body=req=>new Promise(r=>{let d='';req.on('data',c=>{d+=c;if(d.length>2e6)req.destroy()});req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch{r({})}})});
const fails=new Map();
const limited=ip=>{const f=(fails.get(ip)||[]).filter(t=>Date.now()-t<6e5);fails.set(ip,f);return f.length>=10};
function session(req,res,uid){const t=crypto.randomBytes(32).toString('hex');R('insert into sessions values(?,?,?)',t,uid,Date.now()+30*864e5);
  res.setHeader('Set-Cookie',`s=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${req.headers['x-forwarded-proto']==='https'?'; Secure':''}`)}
const who=req=>{const m=/(?:^|; )s=([a-f0-9]+)/.exec(req.headers.cookie||'');if(!m)return null;
  return Q('select u.* from sessions s join users u on u.id=s.uid where s.token=? and s.exp>?',m[1],Date.now())||null};
const pub=u=>({id:u.id,name:u.name,phone:u.phone,role:u.role,dept:u.dept,done:JSON.parse(u.done)});
async function api(req,res,p){
  const b=req.method==='GET'||req.method==='DELETE'?{}:await body(req),u=who(req),ip=req.socket.remoteAddress;
  if(p==='register'&&req.method==='POST'){
    const name=String(b.name||'').trim(),ph=String(b.phone||'').replace(/\D/g,''),pw=String(b.password||'');
    if(!name||ph.length<7||pw.length<6)return send(res,400,{error:'Full name, phone number (7+ digits) and password (6+ characters) are required.'});
    if(Q('select 1 from users where phone=?',ph))return send(res,409,{error:'This phone number is already registered.'});
    const r=R('insert into users(name,phone,hash,created) values(?,?,?,?)',name.slice(0,80),ph,hash(pw),Date.now());
    session(req,res,Number(r.lastInsertRowid));return send(res,200,{ok:1},{'Set-Cookie':res.getHeader('Set-Cookie')})}
  if(p==='login'&&req.method==='POST'){
    if(limited(ip))return send(res,429,{error:'Too many attempts. Try again in 10 minutes.'});
    const id=String(b.phone||'').trim(),x=Q('select * from users where phone=?',id)||Q('select * from users where phone=?',id.replace(/\D/g,''));
    if(!x||!check(String(b.password||''),x.hash)){fails.get(ip).push(Date.now());return send(res,401,{error:'Wrong phone/username or password.'})}
    session(req,res,x.id);return send(res,200,{ok:1},{'Set-Cookie':res.getHeader('Set-Cookie')})}
  if(p==='logout'){const m=/s=([a-f0-9]+)/.exec(req.headers.cookie||'');if(m)R('delete from sessions where token=?',m[1]);return send(res,200,{ok:1},{'Set-Cookie':'s=; Path=/; Max-Age=0'})}
  if(!u)return send(res,401,{error:'Please log in.'});
  if(p==='me')return send(res,200,pub(u));
  if(p==='courses'){const done=JSON.parse(u.done),c=getCfg();
    return send(res,200,{live:c.live,depts:c.depts.map(d=>({id:d.id,name:d.name,courses:d.courses.map(k=>({id:k.id,title:k.title,steps:k.steps.map((s,i)=>({t:s.t,c:i<=(done[k.id]||0)?s.c:null}))}))}))})}
  if(p==='dept'&&req.method==='POST'){if(!getCfg().depts.some(d=>d.id===b.dept)&&b.dept)return send(res,400,{error:'Unknown department'});R('update users set dept=? where id=?',b.dept||'',u.id);return send(res,200,{ok:1})}
  if(p==='finish'&&req.method==='POST'){const k=getCfg().depts.flatMap(d=>d.courses).find(c=>c.id===b.course);if(!k)return send(res,400,{error:'Unknown course'});
    const dn=JSON.parse(u.done);dn[k.id]=Math.min((dn[k.id]||0)+1,k.steps.length);R('update users set done=? where id=?',JSON.stringify(dn),u.id);return send(res,200,{done:dn})}
  if(u.role!=='admin')return send(res,403,{error:'Admins only.'});
  if(p==='admin/students')return send(res,200,A("select id,name,phone,dept,done,created from users where role='student' order by created desc"));
  const m=/^admin\/students\/(\d+)$/.exec(p);
  if(m&&req.method==='DELETE'){R('delete from sessions where uid=?',+m[1]);R("delete from users where id=? and role='student'",+m[1]);return send(res,200,{ok:1})}
  if(p==='admin/config'&&req.method==='GET')return send(res,200,getCfg());
  if(p==='admin/config'&&req.method==='PUT'){if(!Array.isArray(b.depts))return send(res,400,{error:'Bad data'});R('insert or replace into settings values(?,?)','cfg',JSON.stringify({live:String(b.live||''),depts:b.depts}));return send(res,200,{ok:1})}
  send(res,404,{error:'Not found'});
}
http.createServer(async(req,res)=>{
  try{const p=decodeURIComponent(req.url.split('?')[0]);
    if(p.startsWith('/api/'))return await api(req,res,p.slice(5));
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY','Referrer-Policy':'same-origin'});
    res.end(fs.readFileSync(path.join(__dirname,'public/index.html')));
  }catch(e){console.error(e);send(res,500,{error:'Server error'})}
}).listen(PORT,()=>console.log('Shege Digital Academy running on http://localhost:'+PORT));
