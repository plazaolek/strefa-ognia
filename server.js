const http=require('http'),fs=require('fs'),crypto=require('crypto'),{WebSocketServer}=require('ws');

/* ===== baza kont: Upstash Redis, a bez niego plik accounts.json ===== */
const URL_=process.env.UPSTASH_REDIS_REST_URL,TOKEN=process.env.UPSTASH_REDIS_REST_TOKEN,persistent=!!(URL_&&TOKEN),FILE=__dirname+'/accounts.json';
let local={};if(!persistent){try{local=JSON.parse(fs.readFileSync(FILE))}catch(e){}console.log('UWAGA: brak Upstash, konta moga zniknac po restarcie hostingu.')}
async function redis(cmd){const r=await fetch(URL_,{method:'POST',headers:{Authorization:'Bearer '+TOKEN},body:JSON.stringify(cmd)}),j=await r.json();if(j.error)throw new Error(j.error);return j.result}
const writeLocal=()=>fs.writeFileSync(FILE,JSON.stringify(local));
async function get(k){if(!persistent)return local[k]||null;const v=await redis(['GET','so:'+k]);return v?JSON.parse(v):null}
async function put(k,v,onlyNew){if(!persistent){if(onlyNew&&local[k])return false;local[k]=v;writeLocal();return true}
  return await redis(['SET','so:'+k,JSON.stringify(v),...(onlyNew?['NX']:[])])==='OK'}

const hash=(pass,salt)=>new Promise((ok,no)=>crypto.scrypt(pass,salt,32,(e,h)=>e?no(e):ok(h.toString('hex'))));
const sessions=new Map(),fails=new Map();
function session(key,nick){const t=crypto.randomBytes(24).toString('hex');sessions.set(t,{key,nick});return t}
const fresh=()=>({save:{coins:100,own:[0],eq:0},x:{}});

async function api(path,b){
  const err=(m,code=400)=>({code,body:{error:m}});
  if(path==='/api/code'){
    const CODES={'og_odkrywca':{coins:2000},'like_@':{coins:1200},'sponsor_gg':{skin:true}};
    const c=String(b.code||'').trim().toLowerCase();
    return Object.hasOwn(CODES,c)?{code:200,body:{id:c,...CODES[c]}}:err('Nieprawidłowy kod.');
  }
  if(path==='/api/save'){
    const s=sessions.get(b.token);if(!s)return err('Sesja wygasła. Zaloguj się ponownie.',401);
    const u=await get(s.key);if(!u)return err('Brak konta.',404);
    u.data=b.data;await put(s.key,u);return{code:200,body:{ok:true}};
  }
  const nick=String(b.nick||'').trim(),pass=String(b.pass||''),key=nick.toLowerCase();
  if(!/^[a-z0-9_ąćęłńóśźż]{3,16}$/i.test(nick))return err('Nick: 3–16 znaków (litery, cyfry, _).');
  if(pass.length<6||pass.length>64)return err('Hasło musi mieć od 6 do 64 znaków.');
  if(path==='/api/register'){
    if(/^player\d*$/i.test(nick))return err('Nicki „Player” są zarezerwowane dla gości.');
    const salt=crypto.randomBytes(16).toString('hex'),data=fresh();
    if(!await put(key,{nick,salt,hash:await hash(pass,salt),data},true))return err('Ten nick jest już zajęty.');
    return{code:200,body:{token:session(key,nick),nick,data}};
  }
  if(path==='/api/login'){
    let f=fails.get(key);if(!f||Date.now()>f.until)f={n:0,until:Date.now()+300000};
    if(f.n>=10)return err('Za dużo prób. Spróbuj za kilka minut.',429);
    const u=await get(key);
    if(!u||u.hash!==await hash(pass,u.salt)){f.n++;fails.set(key,f);return err('Zły nick lub hasło.',401)}
    fails.delete(key);return{code:200,body:{token:session(key,u.nick),nick:u.nick,data:u.data}};
  }
  return err('Nie ma takiego adresu.',404);
}

/* ===== strona ===== */
const shim=`<script>(()=>{let id=null,ws,others={},mine={};
const auth=()=>{if(ws.readyState===1)ws.send(JSON.stringify({auth:window.authToken||null,nick:window.localNick||null}))};window.netAuth=auth;
const connect=()=>{ws=new WebSocket(location.origin.replace(/^http/,'ws'));ws.onopen=auth;
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)id=m.id;else if(m.nick)window.myNick=m.nick;else if(m.g)others[m.p]=m.g;else delete others[m.p]};
ws.onclose=()=>{id=null;others={};setTimeout(connect,2000)}};connect();
const room={connected:()=>!!id&&ws.readyState===1,
peers:()=>id?[{peer:id,sameTab:true,kind:'viewer',presence:mine},...Object.entries(others).map(([peer,g])=>({peer,sameTab:false,kind:'viewer',presence:{g}}))]:[],
presence:p=>{Object.assign(mine,p);if(room.connected())ws.send(JSON.stringify({g:mine.g}));return Promise.resolve()}};
window.claude={use:()=>Promise.resolve(room)}})()<\/script>`;
const page=fs.readFileSync(__dirname+'/index.html','utf8')
  .replace('<meta charset="utf-8">',m=>m+shim)
  .replace('</body>',()=>'<script src="/client.js"></script></body>');
const client=fs.readFileSync(__dirname+'/client.js','utf8');

const send=(res,code,type,body)=>{res.writeHead(code,{'content-type':type+'; charset=utf-8','cache-control':'no-store'});res.end(body)};
const server=http.createServer((req,res)=>{
  if(req.url==='/client.js')return send(res,200,'text/javascript',client);
  if(req.url==='/api/info')return send(res,200,'application/json',JSON.stringify({persistent}));
  if(req.method==='POST'&&req.url.startsWith('/api/')){
    let raw='';req.on('data',d=>{raw+=d;if(raw.length>8192)req.destroy()});
    req.on('end',async()=>{let out;try{out=await api(req.url,JSON.parse(raw)||{})}catch(e){console.error(e.message);out={code:500,body:{error:'Błąd serwera. Spróbuj ponownie.'}}}
      send(res,out.code,'application/json',JSON.stringify(out.body))});
    return;
  }
  send(res,200,'text/html',page);
});

/* ===== multiplayer ===== */
const wss=new WebSocketServer({server,maxPayload:4096});
const state=new Map();
const all=msg=>{const s=JSON.stringify(msg);for(const c of wss.clients)if(c.readyState===1&&c.id!==msg.p)c.send(s)};
function guestNick(){const used=new Set([...wss.clients].map(c=>c.guest));let n=1;while(used.has(n))n++;return n}

wss.on('connection',ws=>{
  if(wss.clients.size>16)return ws.close();
  ws.id='p'+crypto.randomBytes(8).toString('hex');
  ws.send(JSON.stringify({id:ws.id}));
  for(const[p,g]of state)ws.send(JSON.stringify({p,g}));
  ws.on('message',data=>{
    let m;try{m=JSON.parse(data)}catch(e){return}
    if(!m)return;
    if('auth' in m){const s=sessions.get(m.auth);ws.nick=s?s.nick:null;
      const n=String(m.nick||'');
      if(!persistent&&!s&&/^[a-z0-9_ąćęłńóśźż]{3,16}$/i.test(n)&&!/^player\d*$/i.test(n)&&![...wss.clients].some(c=>c!==ws&&c.nick&&c.nick.toLowerCase()===n.toLowerCase()))ws.nick=n;
      return}
    let g=m.g;
    if(g&&typeof g==='object'){
      if(!ws.nick&&!ws.guest)ws.guest=guestNick();
      g.n=ws.nick||'Player'+ws.guest;
      if(ws.sent!==g.n){ws.sent=g.n;ws.send(JSON.stringify({nick:g.n}))}
      state.set(ws.id,g);
    }else{g=null;ws.guest=0;ws.sent=null;state.delete(ws.id)}
    all({p:ws.id,g});
  });
  ws.on('error',()=>{});
  ws.on('close',()=>{state.delete(ws.id);all({p:ws.id,g:null})});
});

const port=process.env.PORT||3000;
server.listen(port,()=>console.log('Strefa Ognia: http://localhost:'+port));
