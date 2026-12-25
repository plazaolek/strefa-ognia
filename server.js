const http=require('http'),fs=require('fs'),crypto=require('crypto'),{WebSocketServer}=require('ws');

// Ten skrypt zastępuje w grze pokój multiplayer połączeniem z tym serwerem.
const shim=`<script>(()=>{let id=null,ws,others={},mine={};
const connect=()=>{ws=new WebSocket(location.origin.replace(/^http/,'ws'));
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)id=m.id;else if(m.g)others[m.p]=m.g;else delete others[m.p]};
ws.onclose=()=>{id=null;others={};setTimeout(connect,2000)}};connect();
const room={connected:()=>!!id&&ws.readyState===1,
peers:()=>id?[{peer:id,sameTab:true,kind:'viewer',presence:mine},...Object.entries(others).map(([peer,g])=>({peer,sameTab:false,kind:'viewer',presence:{g}}))]:[],
presence:p=>{Object.assign(mine,p);if(room.connected())ws.send(JSON.stringify({g:mine.g}));return Promise.resolve()}};
window.claude={use:()=>Promise.resolve(room)}})()<\/script>`;

const page=fs.readFileSync(__dirname+'/index.html','utf8').replace('<meta charset="utf-8">',m=>m+shim);
const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(page)});
const wss=new WebSocketServer({server,maxPayload:4096});
const state=new Map();
const all=msg=>{const s=JSON.stringify(msg);for(const c of wss.clients)if(c.readyState===1&&c.id!==msg.p)c.send(s)};

wss.on('connection',ws=>{
  if(wss.clients.size>16)return ws.close();
  ws.id='p'+crypto.randomBytes(8).toString('hex');
  ws.send(JSON.stringify({id:ws.id}));
  for(const[p,g]of state)ws.send(JSON.stringify({p,g}));
  ws.on('message',data=>{
    let g;try{g=JSON.parse(data).g}catch(e){return}
    if(g&&typeof g==='object')state.set(ws.id,g);else{g=null;state.delete(ws.id)}
    all({p:ws.id,g});
  });
  ws.on('error',()=>{});
  ws.on('close',()=>{state.delete(ws.id);all({p:ws.id,g:null})});
});

const port=process.env.PORT||3000;
server.listen(port,()=>console.log('Strefa Ognia: http://localhost:'+port));
