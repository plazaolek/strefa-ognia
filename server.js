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
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.reset)others={};else if(m.queue||m.match||m.score||m.over||m.vote||m.tally||m.cancel){if(window.onNet)window.onNet(m)}else if(m.id)id=m.id;else if(m.nick)window.myNick=m.nick;else if(m.g)others[m.p]=m.g;else delete others[m.p]};
ws.onclose=()=>{id=null;others={};if(window.onNet)window.onNet({lost:1});setTimeout(connect,2000)}};connect();
window.netSend=o=>{if(ws.readyState===1)ws.send(JSON.stringify(o))};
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
  if(req.url==='/muzyka.mp3')return fs.readFile(__dirname+'/muzyka.mp3',(e,d)=>{if(e){res.writeHead(404);return res.end()}res.writeHead(200,{'content-type':'audio/mpeg','content-length':d.length});res.end(d)});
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

/* ===== multiplayer: arena (pokój 0) i pojedynki ===== */
const wss=new WebSocketServer({server,maxPayload:4096});
const state=new Map(),queues={1:[],2:[],3:[]},matches=new Map();let lastMatch=0;
const tell=(c,o)=>{if(c.readyState===1)c.send(JSON.stringify(o))};
const all=(msg,room)=>{for(const c of wss.clients)if(c.room===room&&c.id!==msg.p)tell(c,msg)};
function guestNick(){const used=new Set([...wss.clients].map(c=>c.guest));let n=1;while(used.has(n))n++;return n}
function clear(ws){if(state.delete(ws.id))all({p:ws.id,g:null},ws.room)}
function queueInfo(n){for(const c of queues[n])tell(c,{queue:{n,have:queues[n].length,need:n*2}})}
function dequeue(ws){dropVote(ws);for(const n of[1,2,3]){const i=queues[n].indexOf(ws);if(i>=0){queues[n].splice(i,1);queueInfo(n)}}}
function dropVote(ws){const v=ws.pending;if(!v)return;clearTimeout(v.timer);for(const c of v.players){c.pending=null;if(c!==ws)tell(c,{cancel:1})}}
function tally(v){const t={arena:0,doki:0};for(const x of v.votes.values())t[x]++;return t}
function startMatch(n){
  const v={n,players:queues[n].splice(0,n*2),votes:new Map()};
  for(const c of v.players){c.pending=v;tell(c,{vote:{n}})}
  v.timer=setTimeout(()=>launch(v),15000);
}
function launch(v){
  clearTimeout(v.timer);const t=tally(v),map=t.doki>t.arena?'doki':t.arena>t.doki?'arena':Math.random()<.5?'arena':'doki';
  const n=v.n,m={id:++lastMatch,goal:n*5,score:[0,0],players:new Set(v.players)};matches.set(m.id,m);
  v.players.forEach((c,i)=>{c.pending=null;clear(c);c.room=m.id;c.team=i%2;c.d=0;tell(c,{reset:1});tell(c,{match:{id:m.id,mode:n,team:c.team,slot:i>>1,goal:m.goal,map}})});
}
function finish(m,winner){
  matches.delete(m.id);
  for(const c of m.players){tell(c,{over:{id:m.id,winner,score:m.score}});state.delete(c.id);c.room=0;c.team=undefined}
}
function leaveMatch(ws){
  const m=matches.get(ws.room),team=ws.team;clear(ws);ws.room=0;ws.team=undefined;tell(ws,{reset:1});
  for(const[p,v]of state)if(v.room===0&&p!==ws.id)tell(ws,{p,g:v.g});
  if(!m)return;m.players.delete(ws);
  if(![...m.players].some(c=>c.team===team))finish(m,1-team);
}

wss.on('connection',ws=>{
  if(wss.clients.size>32)return ws.close();
  ws.id='p'+crypto.randomBytes(8).toString('hex');ws.room=0;
  tell(ws,{id:ws.id});
  for(const[p,v]of state)if(v.room===0)tell(ws,{p,g:v.g});
  ws.on('message',data=>{
    let m;try{m=JSON.parse(data)}catch(e){return}
    if(!m)return;
    if('auth' in m){const s=sessions.get(m.auth);ws.nick=s?s.nick:null;
      const n=String(m.nick||'');
      if(!persistent&&!s&&/^[a-z0-9_ąćęłńóśźż]{3,16}$/i.test(n)&&!/^player\d*$/i.test(n)&&![...wss.clients].some(c=>c!==ws&&c.nick&&c.nick.toLowerCase()===n.toLowerCase()))ws.nick=n;
      return}
    if('vote' in m){const v=ws.pending;if(v&&(m.vote==='arena'||m.vote==='doki')){v.votes.set(ws,m.vote);for(const c of v.players)tell(c,{tally:tally(v)});if(v.votes.size===v.players.length)launch(v)}return}
    if('queue' in m){dequeue(ws);const n=m.queue;if(!ws.room&&!ws.pending&&[1,2,3].includes(n)){queues[n].push(ws);queueInfo(n);if(queues[n].length>=n*2)startMatch(n)}return}
    const g=m.g;
    if(g&&typeof g==='object'){
      if((g.m||0)!==ws.room)return;
      if(!ws.nick&&!ws.guest)ws.guest=guestNick();
      g.n=ws.nick||'Player'+ws.guest;g.t=ws.team;
      if(ws.sent!==g.n){ws.sent=g.n;tell(ws,{nick:g.n})}
      state.set(ws.id,{g,room:ws.room});all({p:ws.id,g},ws.room);
      const mt=matches.get(ws.room),d=Number(g.d)||0;
      if(mt&&d>ws.d){ws.d=d;mt.score[1-ws.team]++;for(const c of mt.players)tell(c,{score:mt.score});if(mt.score[1-ws.team]>=mt.goal)finish(mt,1-ws.team)}
    }else{
      if(ws.room)leaveMatch(ws);else clear(ws);
      ws.guest=0;ws.sent=null;
    }
  });
  ws.on('error',()=>{});
  ws.on('close',()=>{dequeue(ws);if(ws.room)leaveMatch(ws);else clear(ws)});
});

const port=process.env.PORT||3000;
server.listen(port,()=>console.log('Strefa Ognia: http://localhost:'+port));
