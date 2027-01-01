/* logowanie, konta i nicki; działa na zmiennych gry (save, C, bots...) */
(()=>{
let token=null,nick=null,timer=null,online=false,acc=null;
/* bez bazy konta są zapisane w tej przeglądarce */
const load=()=>{try{return JSON.parse(localStorage.getItem('so_acc'))||{}}catch(e){return{}}};
const store=(k,v)=>{const a=load();a[k]=v;localStorage.setItem('so_acc',JSON.stringify(a))};
const sha=async t=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t))),b=>b.toString(16).padStart(2,'0')).join('');
async function localSign(url){
  const n=$('an').value.trim(),p=$('ap').value,k=n.toLowerCase(),u=load()[k];
  if(!/^[a-z0-9_ąćęłńóśźż]{3,16}$/i.test(n))throw new Error('Nick: 3–16 znaków (litery, cyfry, _).');
  if(p.length<6)throw new Error('Hasło musi mieć co najmniej 6 znaków.');
  if(url==='/api/register'){
    if(/^player\d*$/i.test(n))throw new Error('Nicki „Player” są zarezerwowane dla gości.');
    if(u)throw new Error('Ten nick jest już zajęty.');
    const salt=String(Math.random()),data={save:{coins:100,own:[0],eq:0},x:{}};
    store(k,{nick:n,salt,hash:await sha(salt+p),data});return{nick:n,data};
  }
  if(!u||u.hash!==await sha(u.salt+p))throw new Error('Zły nick lub hasło.');
  return{nick:u.nick,data:u.data};
}
const css=document.createElement('style');
css.textContent='#auth{z-index:9;background:#0d1a23}#auth input{width:min(320px,100%);padding:10px;box-sizing:border-box}#auth .err{color:#ff8070;min-height:1.2em}';
document.head.append(css);
const box=document.createElement('div');box.className='scr';box.id='auth';
box.innerHTML='<h1>Strefa Ognia</h1><p>Zaloguj się lub załóż konto, żeby zapisywać monety i skiny.</p>'+
'<input id="an" placeholder="Nick" maxlength="16" autocomplete="username"><input id="ap" type="password" placeholder="Hasło (min. 6 znaków)" maxlength="64" autocomplete="current-password">'+
'<p class="err" id="ae"></p><button id="al">Zaloguj się</button><button id="ar" class="alt">Zarejestruj się</button><button id="ag" class="alt">Graj jako gość</button>';
document.body.append(box);
const who=document.createElement('p'),out=document.createElement('button');out.className='alt';out.textContent='Wyloguj / zmień konto';
$('menu').prepend(who);$('menu').append(out);

const post=(url,body,extra)=>fetch(url,{method:'POST',body:JSON.stringify(body),...extra}).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error);return j});
function upload(){if(!nick||!timer)return;
  if(!online){clearTimeout(timer);timer=null;try{const old=load()[acc],o=(old.data&&old.data.save)||{};
    for(const k of['w','own','used'])save[k]=[...new Set([...(o[k]||[]),...(save[k]||[])])];
    for(const k of['xp','bp'])save[k]=Math.max(o[k]||0,save[k]||0);store(acc,{...old,data:{save,x:C}})}catch(e){who.textContent='Nie udało się zapisać postępu.'}return}
  clearTimeout(timer);timer=null;
  post('/api/save',{token,data:{save,x:C}},{keepalive:true}).catch(e=>{who.textContent='Nie zapisano: '+e.message})}
function later(){if(!nick)return;clearTimeout(timer);timer=setTimeout(upload,800);if(!online)upload()}
window.saveInfo=()=>nick?'Zapis na koncie '+nick+'.':'Grasz jako gość: to się nie zapisze!';

/* zapis idzie na konto, a nie do przeglądarki; gość nie zapisuje nic */
persist=()=>{coinUI();later()};
xChange=()=>{xs=-1;xh(0);paint('pv',0);later()};

function enter(data){
  Object.assign(save,{coins:100,own:[0],eq:0,w:[0,1,2],load:[0,1,2],used:[],xp:0,bp:0},data&&data.save);
  Object.assign(C,DEF,data&&data.x);
  skin();coinUI();xs=-1;xh(0);
  who.textContent=nick?'Zalogowano jako '+nick:'Grasz jako gość (postęp się nie zapisuje)';
  box.hidden=true;window.authToken=token;window.localNick=online?null:nick;netAuth();
}
async function sign(url){
  $('ae').textContent='Chwila…';
  try{const j=online?await post(url,{nick:$('an').value,pass:$('ap').value}):await localSign(url);token=j.token||null;nick=j.nick;acc=nick.toLowerCase();$('ap').value='';if(!online)try{localStorage.setItem('so_me',acc)}catch(e){}enter(j.data)}
  catch(e){$('ae').textContent=e.message}
}
$('al').onclick=()=>sign('/api/login');
$('ar').onclick=()=>sign('/api/register');
$('ag').onclick=()=>{try{localStorage.removeItem('so_me')}catch(e){}token=nick=null;enter(null)};
$('ap').onkeydown=e=>{if(e.key==='Enter')sign('/api/login')};
out.onclick=()=>{try{localStorage.removeItem('so_me')}catch(e){}upload();location.reload()};
addEventListener('pagehide',upload);
['al','ar'].forEach(i=>$(i).disabled=true);
fetch('/api/info').then(r=>r.json()).then(i=>{online=i.persistent;['al','ar'].forEach(i=>$(i).disabled=false);
  /* pamiętaj zalogowane konto po odświeżeniu */
  if(!online){let k=null;try{k=localStorage.getItem('so_me')}catch(e){}const u=k&&load()[k];if(u){token=null;nick=u.nick;acc=k;enter(u.data)}}
  if(!online)$('ae').textContent='Konto zapisuje się na tym urządzeniu i w tej przeglądarce.'});

/* kody twórcy: lista kodów jest tylko na serwerze */
css.textContent+='#codes input{width:min(320px,100%);padding:10px;box-sizing:border-box}';
const kodyBtn=document.createElement('button');kodyBtn.className='alt';kodyBtn.textContent='Kody';$('openq').after(kodyBtn);
const cs=document.createElement('div');cs.className='scr';cs.id='codes';cs.hidden=true;
cs.innerHTML='<p>Wpisz kod twórcy</p><p class="coins"></p><input id="ci" maxlength="30" autocomplete="off"><p id="cm"></p><button id="cok">Odbierz</button><button id="cb" class="alt">Wróć</button>';
document.body.append(cs);
kodyBtn.onclick=()=>{$('menu').hidden=true;cs.hidden=false;$('ci').value=$('cm').textContent='';coinUI()};
$('cb').onclick=()=>{cs.hidden=true;$('menu').hidden=false};
let busy=false;
async function redeem(){
  if(busy)return;busy=true;
  try{
    const r=await post('/api/code',{code:$('ci').value});
    if(save.used.includes(r.id))throw new Error('Ten kod został już wykorzystany.');
    let msg;
    if(r.skin){
      const free=SK.map((s,i)=>i).filter(i=>!save.own.includes(i));
      if(!free.length)throw new Error('Masz już wszystkie skiny.');
      const got=free[Math.random()*free.length|0];save.own.push(got);msg='Dostajesz skin: '+SK[got][0]+'!';
    }else{save.coins+=r.coins;msg='Dostajesz '+r.coins+' coins!'}
    save.used.push(r.id);persist();$('ci').value='';$('cm').textContent=msg;
  }catch(e){$('cm').textContent=e.message}
  busy=false;
}
$('cok').onclick=redeem;$('ci').onkeydown=e=>{if(e.key==='Enter')redeem()};

/* duels: kolejka i mecz */
css.textContent+='#duels button{width:min(320px,100%)}';
const db=document.createElement('button');db.className='alt';db.textContent='Duels';$('play').after(db);
const ds=document.createElement('div');ds.className='scr';ds.id='duels';ds.hidden=true;
ds.innerHTML='<p>Duels online. Wybierz tryb.</p><button data-n="1">1v1</button><button data-n="2">2v2</button><button data-n="3">3v3</button><p id="dm"></p><button id="dc" class="alt">Wróć</button>';
document.body.append(ds);
let match=null,score=[0,0],main=null,queued=false;
const modes=ds.querySelectorAll('[data-n]');
const vb=document.createElement('div');vb.hidden=true;vb.style.cssText='display:flex;flex-direction:column;gap:8px';vb.innerHTML='<button data-map="arena">Mapa: Arena</button><button data-map="doki">Mapa: Doki</button>';$('dm').before(vb);
const maps=vb.querySelectorAll('[data-map]');maps.forEach(b=>b.onclick=()=>{netSend({vote:b.dataset.map});maps.forEach(x=>x.className=x===b?'':'alt')});
const searching=v=>{queued=v;if(!v){vb.hidden=true}modes.forEach(b=>b.disabled=v);$('dc').textContent=v?'Anuluj szukanie':'Wróć';if(!v)$('dm').textContent=''};
db.onclick=()=>{$('menu').hidden=true;ds.hidden=false;searching(false)};
modes.forEach(b=>b.onclick=()=>{if(!room||!room.connected()){$('dm').textContent='Brak połączenia z serwerem.';return}searching(true);$('dm').textContent='Szukam graczy…';netSend({queue:+b.dataset.n})});
$('dc').onclick=()=>{if(queued){netSend({queue:0});searching(false)}else{ds.hidden=true;$('menu').hidden=false}};
function startDuel(m){
  searching(false);ds.hidden=true;start();match=m;score=[0,0];window.duelId=m.id;window.duelTeam=m.team;
  mp=true;bots.forEach(b=>scene.remove(b.g));bots=[];
  barrels.forEach(b=>{b.live=false;scene.remove(b.g);const i=solids.indexOf(b.s);if(i>=0)solids.splice(i,1)});
  main=solids.splice(0,solids.length,...duelSolids);arena.visible=false;duelMap.visible=true;ren.shadowMap.needsUpdate=true;
  mh={};kb={};mhw={};kf=null;$('feed').textContent='';deaths=deadT=sendT=0;killer=null;safe=2;place();
  note('Mecz '+m.mode+'v'+m.mode+'! Kliknij, aby sterować myszą');
}
const basePlace=place;
place=()=>{if(!window.duelId)return basePlace();const t=match.team;P.p.set(t?19:-19,0,(match.slot-1)*3.5);P.v.set(0,0,0);yaw=t?Math.PI/2:-Math.PI/2;pitch=0};
const baseLeave=leaveMP;
leaveMP=()=>{baseLeave();if(window.duelId){window.duelId=0;match=null;solids.splice(0,solids.length,...main);arena.visible=grid.visible=true;duelMap.visible=false;ren.shadowMap.needsUpdate=true}};
const goHome=$('home').onclick;$('home').onclick=()=>{goHome();db.hidden=false;for(const i of['arm','shop','set','codes','duels'])$(i).hidden=true;$('menu').hidden=false};
const baseMenu=menu;menu=(t,x,r)=>{baseMenu(t,x,r);db.hidden=r;if(t==='Wygrana'){$('home').onclick();$('msg').textContent='Wygrana! '+x}};
function result(title,text){$('home').onclick();if(document.pointerLockElement)document.exitPointerLock();$('msg').textContent=title+' '+text}
window.onNet=m=>{
  if(m.queue&&queued)$('dm').textContent='Szukam graczy: '+m.queue.have+' / '+m.queue.need;
  if(m.vote&&queued){vb.hidden=false;maps.forEach(x=>x.className='alt');$('dm').textContent='Zagłosuj na mapę (15 s)'}
  if(m.tally&&queued)$('dm').textContent='Głosy: Arena '+m.tally.arena+', Doki '+m.tally.doki;
  if(m.cancel){searching(false);$('dm').textContent='Ktoś wyszedł. Wybierz tryb ponownie.'}
  if(m.match){const d=DUEL[m.match.map]||DUEL.arena;duelSolids=d.s;duelMap=d.mesh;startDuel(m.match);grid.visible=false}
  if(m.score&&match){score=m.score;
    /* nowa runda: wszyscy na swoje spawny */
    hp=100;hurt=0;am=fullAmmo();reload=0;burst=fire=false;nades=3;deadT=0;safe=1.5;nl.forEach(n=>scene.remove(n.m));nl=[];place();note('Powrót na spawn')}
  if(m.over&&match&&m.over.id===match.id){const t=match.team,won=m.over.winner===t;if(won){save.coins+=100;persist()}
    result(won?'Wygrana!':'Porażka','Wynik '+m.over.score[t]+' : '+m.over.score[1-t]+(won?'. +100 coins.':'.'))}
  if(m.lost){if(queued){searching(false);$('dm').textContent='Utracono połączenie.'}else if(match)result('Rozłączono','Utracono połączenie z serwerem.')}
};

/* muzyka w tle: plik muzyka.mp3 obok server.js */
{const song=new Audio('/muzyka.mp3');song.loop=true;
const lab=document.createElement('label'),sl=document.createElement('input');sl.type='range';sl.min=0;sl.max=100;
let v=40;try{const x=localStorage.getItem('so_music');if(x!==null)v=+x}catch(e){}
sl.value=v;song.volume=v/100;lab.append('Muzyka',sl);$('sens').parentNode.after(lab);
sl.oninput=()=>{song.volume=sl.value/100;try{localStorage.setItem('so_music',sl.value)}catch(e){}};
const go=()=>{if(song.paused)song.play().catch(()=>{})};addEventListener('pointerdown',go);addEventListener('keydown',go)}

/* nicki nad głowami */
function tag(text){const c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');
  x.font='bold 36px sans-serif';x.textAlign='center';x.lineWidth=6;x.strokeText(text,128,44);x.fillStyle='#fff';x.fillText(text,128,44);
  const s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c)}));s.scale.set(2,.5,1);s.position.y=2.35;s.raycast=()=>{};return s}
const base=netStep;
netStep=dt=>{base(dt);if(!mp)return;
  const list=room.peers();
  for(const b of bots){const p=list.find(p=>p.peer===b.peer),n=p&&p.presence.g&&p.presence.g.n;
    if(n&&b.name!==n){if(b.tag)b.g.remove(b.tag);b.name=n;b.tag=tag(n);b.g.add(b.tag)}}
  if(match)$('sc').textContent='Duel '+match.mode+'v'+match.mode+': my '+score[match.team]+' : '+score[1-match.team]+' wróg (do '+match.goal+')';
  if(window.myNick)$('sc').textContent=window.myNick+' | '+$('sc').textContent;
};
})();

/* ===== TRYB MOBILNY (włącza się sam na ekranach dotykowych) ===== */
(()=>{
if(!(matchMedia('(pointer: coarse)').matches&&navigator.maxTouchPoints>0))return;
document.body.classList.add('mob');
const st=document.createElement('style');st.textContent=`
#touch{position:fixed;inset:0;z-index:5;touch-action:none;-webkit-user-select:none;-webkit-touch-callout:none}
#touch button{position:absolute;width:62px;height:62px;padding:0;border-radius:50%;clip-path:none;touch-action:none;background:#0d1a2399;border:2px solid #ffffff66;color:#fff;font-size:15px}
#touch button.on{background:#ffb02ecc;color:#14222c}
#joy,#knob{position:absolute;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%)}
#joy{width:130px;height:130px;background:#0d1a2355;border:3px solid #ffffff66}#knob{width:56px;height:56px;background:#ffffffaa}
.mob #hp{bottom:auto;top:44px;left:80px;font-size:26px}.mob #am{bottom:auto;top:76px;left:80px;right:auto;font-size:20px}.mob #sc{font-size:16px}.mob #feed{font-size:14px}`;
document.head.append(st);
const pad=document.createElement('div');pad.id='touch';pad.hidden=true;pad.innerHTML='<div id="joy"></div><div id="knob"></div>';document.body.append(pad);
const joy=pad.children[0],knob=pad.children[1];
const key=(code,down)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
const mouse=(button,down)=>(down?ren.domElement:window).dispatchEvent(new MouseEvent(down?'mousedown':'mouseup',{button,bubbles:true}));
let holdFire=false,aiming=false,crouched=false,jid=null,jx=0,jy=0;const look=new Map();
let editing=false,layout={};try{layout=JSON.parse(localStorage.getItem('so_layout'))||{}}catch(e){}
const all=[],clamp=v=>Math.max(.04,Math.min(.96,v));
function place_(b){b.style.cssText=b.dflt;const p=layout[b.lid];if(p)Object.assign(b.style,{left:p[0]*100+'%',top:p[1]*100+'%',right:'auto',bottom:'auto',transform:'translate(-50%,-50%)'})}
function btn(label,pos,down,up){const b=document.createElement('button');b.textContent=label;b.lid=String(label);b.dflt=pos;all.push(b);place_(b);pad.append(b);
  b.onpointermove=e=>{if(!editing||!b.hasPointerCapture(e.pointerId))return;layout[b.lid]=[clamp(e.clientX/innerWidth),clamp(e.clientY/innerHeight)];place_(b)};
  b.onpointerdown=e=>{e.preventDefault();e.stopPropagation();if(editing){b.setPointerCapture(e.pointerId);return}b.setPointerCapture(e.pointerId);look.set(e.pointerId,[e.clientX,e.clientY]);down(b)};
  b.onpointerup=b.onpointercancel=e=>{e.stopPropagation();if(editing)return;look.delete(e.pointerId);if(up)up(b)};return b}
const R_='right:calc(env(safe-area-inset-right,0px) + ',B_='bottom:calc(env(safe-area-inset-bottom,0px) + ';
btn('ATAK',R_+'24px);'+B_+'80px);width:84px;height:84px',()=>{if(w===7)mouse(0,true);else holdFire=true},()=>{holdFire=false;mouse(0,false)});
btn('SKOK',R_+'122px);'+B_+'54px)',()=>key('Space',true),()=>key('Space',false));
btn('ŚLIZG',R_+'196px);'+B_+'20px)',()=>key('KeyC',true),()=>key('KeyC',false));
const cr=btn('KUC',R_+'122px);'+B_+'128px)',b=>{crouched=!crouched;keys.ControlLeft=crouched;b.classList.toggle('on',crouched)});
const am2=btn('PPM',R_+'24px);'+B_+'176px)',b=>{if(w===2||w===4||w===7){mouse(2,true)}else{aiming=!aiming;aim=aiming;b.classList.toggle('on',aiming)}},()=>{if(w===2)mouse(2,false)});
btn('R',R_+'98px);'+B_+'206px);width:50px;height:50px',()=>key('KeyR',true),()=>key('KeyR',false));
btn('NÓŻ',R_+'160px);'+B_+'206px);width:50px;height:50px',()=>key('KeyF',true),()=>key('KeyF',false));
btn('GRAN',R_+'196px);'+B_+'100px);width:54px;height:54px',()=>key('KeyG',true),()=>key('KeyG',false));
const slots=[0,1,2].map(i=>btn(i+1,'left:calc(50% + '+(i*66-96)+'px);'+B_+'8px);width:60px;height:44px;border-radius:10px;font-size:12px',()=>{aiming=aim=false;am2.classList.remove('on');key('Digit'+(i+1),true);key('Digit'+(i+1),false)}));
btn('❚❚','left:calc(env(safe-area-inset-left,0px) + 12px);top:44px;width:48px;height:48px',()=>key('KeyP',true));

const stick=(x,y)=>{knob.style.left=x+'px';knob.style.top=y+'px'};
function rest(){jid=null;const p=layout.joy;jx=p?p[0]*innerWidth:110;jy=p?p[1]*innerHeight:innerHeight-110;joy.style.left=jx+'px';joy.style.top=jy+'px';stick(jx,jy);keys.KeyW=keys.KeyS=keys.KeyA=keys.KeyD=keys.ShiftLeft=false}
pad.onpointerdown=e=>{e.preventDefault();if(editing)return;pad.setPointerCapture(e.pointerId);
  const fixed=layout.joy;if(jid===null&&(fixed?Math.hypot(e.clientX-jx,e.clientY-jy)<110:e.clientX<innerWidth*.42&&e.clientY>innerHeight*.3)){jid=e.pointerId;if(!fixed){jx=e.clientX;jy=e.clientY}joy.style.left=jx+'px';joy.style.top=jy+'px';stick(jx,jy)}
  else look.set(e.pointerId,[e.clientX,e.clientY])};
addEventListener('pointermove',e=>{if(state!=='play')return;
  if(e.pointerId===jid){let dx=e.clientX-jx,dy=e.clientY-jy;const l=Math.hypot(dx,dy),m=Math.min(1,l/60);if(l){dx/=l;dy/=l}stick(jx+dx*m*60,jy+dy*m*60);
    const on=m>.25;keys.KeyW=on&&dy<-.38;keys.KeyS=on&&dy>.38;keys.KeyA=on&&dx<-.38;keys.KeyD=on&&dx>.38;keys.ShiftLeft=m>.8&&keys.KeyW;return}
  const p=look.get(e.pointerId);if(!p)return;const s=$('sens').value*.0028*(aim?(w===3?.3:.6):1);
  yaw-=(e.clientX-p[0])*s;pitch=Math.max(-1.5,Math.min(1.5,pitch-(e.clientY-p[1])*s));p[0]=e.clientX;p[1]=e.clientY},true);
const end=e=>{if(e.pointerId===jid)rest();look.delete(e.pointerId)};
addEventListener('pointerup',end);addEventListener('pointercancel',end);

/* ekran "Ustawienia ekranu" */
const openBtn=document.createElement('button');openBtn.className='alt';openBtn.textContent='Ustawienia ekranu';$('openx').after(openBtn);
const bar=document.createElement('div');bar.hidden=true;bar.style.cssText='position:fixed;z-index:6;left:50%;top:12%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;width:min(300px,80vw);text-align:center';
bar.innerHTML='<p>Przeciągnij przyciski i joystick</p><button>Zapisz</button><button class="alt">Domyślne</button>';document.body.append(bar);
const drag=document.createElement('div');drag.style.cssText='position:absolute;width:130px;height:130px;border-radius:50%;transform:translate(-50%,-50%);touch-action:none';drag.hidden=true;pad.append(drag);
const showJoy=()=>{rest();drag.style.left=jx+'px';drag.style.top=jy+'px'};
drag.onpointerdown=e=>{e.preventDefault();e.stopPropagation();drag.setPointerCapture(e.pointerId)};
drag.onpointermove=e=>{if(!drag.hasPointerCapture(e.pointerId))return;layout.joy=[clamp(e.clientX/innerWidth),clamp(e.clientY/innerHeight)];showJoy()};
function edit(v){editing=v;bar.hidden=drag.hidden=!v;pad.hidden=!v;$('menu').hidden=v;pad.style.background=v?'#0d1a23ee':'';
  if(v){slots.forEach((b,i)=>{b.hidden=false;b.textContent='Broń '+(i+1)});showJoy()}}
openBtn.onclick=()=>edit(true);
bar.children[1].onclick=()=>{try{localStorage.setItem('so_layout',JSON.stringify(layout))}catch(e){}edit(false)};
bar.children[2].onclick=()=>{layout={};all.forEach(place_);showJoy()};
addEventListener('resize',()=>{if(editing)showJoy()});

/* autoshoot: strzela, gdy celownik jest na przeciwniku */
function enemyInSight(){if(w===5||w===7)return false;const d=V(0,0,-1).applyEuler(cam.rotation),o=cam.position.clone();
  ray.set(o,d);ray.far=Math.min(wallDist(o,d),w===2?2.5:w===6?6.4:90);
  return ray.intersectObjects(bots.filter(b=>!b.dead).map(b=>b.g),true).length>0}
let auto=false,shownPad=false,tick=0;
(function frame(){requestAnimationFrame(frame);const play=state==='play';
  if(play!==shownPad){shownPad=play;pad.hidden=!play;look.clear();holdFire=auto=aiming=crouched=false;cr.classList.remove('on');am2.classList.remove('on');rest()}
  if(!play)return;
  const see=enemyInSight();
  if(holdFire||see)fire=true;else if(auto)fire=false;
  auto=holdFire||see;
  if(!(tick++%15))slots.forEach((b,i)=>{const id=save.load[i];b.hidden=id===undefined;if(id!==undefined){b.textContent=WP[id].n.split(' ')[0];b.classList.toggle('on',id===w)}});
})();
})();

/* ===== BEZ ZOOMU po podwójnym dotknięciu i rozsuwaniu palców ===== */
(()=>{
const m=document.querySelector('meta[name=viewport]');
if(m)m.content='width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
const st=document.createElement('style');st.textContent='*{touch-action:manipulation}';document.head.append(st);
const stop=e=>e.preventDefault(),opt={passive:false};
for(const t of['dblclick','gesturestart','gesturechange'])document.addEventListener(t,stop,opt);
/* na ekranie sterowania w grze przeglądarka nie obsługuje dotyku sama */
const pad=document.getElementById('touch');
if(pad)for(const t of['touchstart','touchmove','touchend'])pad.addEventListener(t,stop,opt);
})();

/* ===== CELOWNIK = ŚRODEK OBRAZU (paski przeglądarki, obrót telefonu, klawiatura) ===== */
(()=>{
const c=ren.domElement,h=document.getElementById('hud');
c.style.position='fixed';c.style.left=c.style.top='0';
let W=0,H=0;
(function fit(){requestAnimationFrame(fit);
  if(h.hidden)return;
  if(scrollX||scrollY)scrollTo(0,0);
  const r=h.getBoundingClientRect(),nw=Math.round(r.width),nh=Math.round(r.height);
  if(nw&&nh&&(nw!==W||nh!==H||c.clientWidth!==nw||c.clientHeight!==nh)){W=nw;H=nh;ren.setSize(W,H);cam.aspect=W/H;cam.updateProjectionMatrix()}
})();
})();

/* ===== JĘZYKI: polski, English, Deutsch ===== */
(()=>{
const D=`Zaloguj się lub załóż konto, żeby zapisywać monety i skiny.|Log in or create an account to save coins and skins.|Melde dich an oder erstelle ein Konto, um Münzen und Skins zu speichern.
Konto zapisuje się na tym urządzeniu i w tej przeglądarce.|The account is saved on this device and in this browser.|Das Konto wird auf diesem Gerät und in diesem Browser gespeichert.
Hasło (min. 6 znaków)|Password (min. 6 characters)|Passwort (mind. 6 Zeichen)
Zaloguj się|Log in|Anmelden
Zarejestruj się|Sign up|Registrieren
Graj jako gość|Play as guest|Als Gast spielen
Grasz jako gość (postęp się nie zapisuje)|Playing as guest (progress is not saved)|Du spielst als Gast (kein Speichern)
Grasz jako gość: to się nie zapisze!|You are a guest: this will not be saved!|Du bist Gast: das wird nicht gespeichert!
Zalogowano jako|Logged in as|Angemeldet als
Zapis na koncie|Saved to account|Gespeichert im Konto
Wyloguj / zmień konto|Log out / switch account|Abmelden / Konto wechseln
Zły nick lub hasło.|Wrong nick or password.|Falscher Name oder falsches Passwort.
Ten nick jest już zajęty.|This nick is taken.|Dieser Name ist vergeben.
Wyeliminuj 20 botów, zanim one wyeliminują ciebie.|Eliminate 20 bots before they eliminate you.|Schalte 20 Bots aus, bevor sie dich ausschalten.
Liczba botów|Number of bots|Anzahl Bots
Czułość myszy|Sensitivity|Empfindlichkeit
Ustawienia celownika|Crosshair settings|Fadenkreuz
Ustawienia ekranu|Screen layout|Bildschirm-Layout
Skrzynki i skiny|Cases and skins|Kisten und Skins
Sklep z bronią|Weapon shop|Waffenladen
Ekwipunek|Loadout|Ausrüstung
Poziom|Difficulty|Schwierigkeit
Łatwy|Easy|Leicht
Średni|Medium|Mittel
Trudny|Hard|Schwer
Grafika|Graphics|Grafik
Ostra|Sharp|Scharf
Najszybsza|Fastest|Am schnellsten
Szybka|Fast|Schnell
Muzyka|Music|Musik
Twoje coins|Your coins|Deine Münzen
Wróć do gry|Resume|Weiterspielen
Zacznij od nowa|Restart|Neu starten
Zagraj ponownie|Play again|Nochmal spielen
Powrót do menu|Main menu|Hauptmenü
Graj|Play|Spielen
Kody|Codes|Codes
Wróć|Back|Zurück
Wpisz kod twórcy|Enter a creator code|Creator-Code eingeben
Odbierz|Redeem|Einlösen
Nieprawidłowy kod.|Invalid code.|Ungültiger Code.
Ten kod został już wykorzystany.|This code was already used.|Code bereits benutzt.
Dostajesz skin|You get the skin|Du bekommst den Skin
Dostajesz|You get|Du bekommst
Otwórz skrzynkę (200 coins)|Open a case (200 coins)|Kiste öffnen (200 Münzen)
Twoje skiny|Your skins|Deine Skins
kliknij, aby założyć|click to equip|zum Ausrüsten klicken
Wypadł skin|You got the skin|Du hast den Skin
Kupiona|Bought|Gekauft
kupione|owned|gekauft
za|for|für
Kupiono|Bought|Gekauft
Za mało coins.|Not enough coins.|Nicht genug Münzen.
Karabin|Rifle|Gewehr
Nóż|Knife|Messer
Snajperka|Sniper|Scharfschütze
Rewolwer|Revolver|Revolver
Mina|Mine|Mine
Miotacz ognia|Flamethrower|Flammenwerfer
Duels online. Wybierz tryb.|Online duels. Choose a mode.|Online-Duelle. Modus wählen.
Szukam graczy|Searching for players|Suche Spieler
Anuluj szukanie|Cancel search|Suche abbrechen
Wygrana!|Victory!|Sieg!
Porażka|Defeat|Niederlage
Wynik|Score|Ergebnis
Poległeś|You died|Du bist gefallen
Twój wynik|Your score|Dein Ergebnis
Zdobyte coins|Coins earned|Verdiente Münzen
Pauza|Paused|Pause
Zabici|Kills|Kills
Kille|Kills|Kills
zgony|deaths|Tode
graczy na arenie|players in arena|Spieler in der Arena
przeładowanie|reloading|Nachladen
granaty|grenades|Granaten
szt.|left|Stk.
Przeciwnik|Enemy|Gegner
Zginąłeś|You died|Du bist gestorben
Powrót na spawn|Back to spawn|Zurück zum Spawn
ruch|move|Bewegen
spacja|space|Leertaste
skok|jump|Sprung
ślizg|slide|Rutschen
w biegu|while running|beim Laufen
kucanie|crouch|Ducken
strzał|shoot|Schießen
celowanie|aim|Zielen
karabin|rifle|Gewehr
szybki nóż|quick knife|Schnellmesser
podwójny skok|double jump|Doppelsprung
nóż|knife|Messer
cięcie|slash|Schnitt
pchnięcie|stab|Stich
rolka zmiana broni|wheel: switch weapon|Mausrad: Waffe wechseln
granat|grenade|Granate
pauza|pause|Pause
LPM|LMB|LMT
PPM|RMB|RMT
Potrzebne są mysz i klawiatura.|Mouse and keyboard needed.|Maus und Tastatur nötig.
ATAK|FIRE|FEUER
SKOK|JUMP|SPRUNG
ŚLIZG|SLIDE|SLIDE
KUC|DUCK|DUCK
NÓŻ|KNIFE|MESSER
GRAN|NADE|GRAN
Przeciągnij przyciski i joystick|Drag the buttons and joystick|Knöpfe und Joystick ziehen
Zapisz|Save|Speichern
Domyślne|Default|Standard
Ultra-ultra-giga szybkie|Ultra-ultra-giga fast|Ultra-ultra-mega schnell
Zagłosuj na mapę (15 s)|Vote for a map (15 s)|Stimme für eine Karte (15 s)
Mapa|Map|Karte
Głosy|Votes|Stimmen
Doki|Docks|Hafen
Ktoś wyszedł. Wybierz tryb ponownie.|Someone left. Pick a mode again.|Jemand ist gegangen. Wähle erneut.
Język|Language|Sprache
Nagroda|Reward|Belohnung
Sezon|Season|Saison
Odebrano|Claimed|Erhalten
odebrana|claimed|erhalten
Brakuje|Missing|Es fehlen
losowy skin|random skin|Zufalls-Skin
monet|coins|Münzen
Nagrody trafiają na konto same.|Rewards are added automatically.|Belohnungen kommen automatisch.`.split('\n').map(l=>l.split('|')).sort((a,b)=>b[0].length-a[0].length);
const R=D.map(d=>[new RegExp('(?<![\\p{L}])'+d[0].replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+(/\p{L}$/u.test(d[0])?'(?![\\p{L}])':''),'gu'),d]);
let lang='pl';try{lang=localStorage.getItem('so_lang')||'pl'}catch(e){}
const col={en:1,de:2},tr=t=>{const i=col[lang];if(!i)return t;const hit=[];let o=t;R.forEach(([r,d],n)=>{o=o.replace(r,()=>{hit.push(d[i]);return '\u0001'+(hit.length-1)+'\u0002'})});return o.replace(/\u0001(\d+)\u0002/g,(m,n)=>hit[n])};
function node(n){if(n.parentElement&&n.parentElement.closest('#feed,script,style'))return;
  if(n.nodeValue!==n.out)n.src=n.nodeValue;const v=tr(n.src);n.out=v;if(n.nodeValue!==v)n.nodeValue=v}
function walk(x){if(x.nodeType===3)return node(x);if(x.nodeType!==1)return;
  if(x.placeholder){if(!x.srcPh)x.srcPh=x.placeholder;x.placeholder=tr(x.srcPh)}x.childNodes.forEach(walk)}
new MutationObserver(list=>{for(const m of list){if(m.type==='characterData')node(m.target);else m.addedNodes.forEach(walk)}}).observe(document.body,{subtree:true,childList:true,characterData:true});

const box=document.createElement('div');box.className='scr';box.hidden=true;box.style.cssText='z-index:10;background:#0d1a23';
box.innerHTML='<p>Język</p><button data-l="pl">Polski</button><button data-l="en">English</button><button data-l="de">Deutsch</button><button class="alt">Wróć</button>';
document.body.append(box);
const mark=()=>box.querySelectorAll('[data-l]').forEach(b=>b.className=b.dataset.l===lang?'':'alt');
box.querySelectorAll('button').forEach(b=>b.onclick=()=>{if(b.dataset.l){lang=b.dataset.l;try{localStorage.setItem('so_lang',lang)}catch(e){}mark();walk(document.body)}else box.hidden=true});
for(const id of['menu','auth']){const b=document.createElement('button');b.className='alt';b.textContent='🌐 Język';b.onclick=()=>{mark();box.hidden=false};document.getElementById(id).append(b)}
walk(document.body);
})();

/* ===== BATTLE PASS ===== */
(()=>{
/* 200 XP na pierwszą nagrodę, na każdą następną 2x więcej */
const REW=[200,300,'skin',600,'skin',1500,'skin',5000],need=i=>200*2**i,total=i=>200*(2**(i+1)-1);
const name=r=>r==='skin'?'losowy skin':r+' monet';
const btn=document.createElement('button');btn.className='alt';btn.textContent='Battle Pass';$('openq').after(btn);
const css=document.createElement('style');css.textContent=`
#bp{justify-content:safe center;background:radial-gradient(circle at 70% 25%,#b35400,#3a1c05 40%,#0b0908 75%);gap:14px;padding:3vh 3vw}
#bp h2{margin:0;color:#ff9a1f;font-size:clamp(34px,6vw,64px);line-height:1;font-style:italic;text-shadow:0 3px 0 #0006}
#bp .top{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;align-items:stretch}
#bp .xp{width:min(420px,100%);height:14px;background:#0007;border-radius:7px;overflow:hidden;margin-top:8px}#bp .xp i{display:block;height:100%;background:linear-gradient(90deg,#ff6a00,#ffc21a)}
#bp .big{width:min(300px,100%);height:min(34vh,260px);min-height:170px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;border:4px solid #ff8a00;border-radius:6px;background:linear-gradient(160deg,#ff9d2e,#7a3300 55%,#120d09);font-size:24px;font-weight:800;text-align:center;text-shadow:0 2px 3px #000}
#bp .row{display:flex;gap:8px;overflow-x:auto;padding:8px 4px 4px;flex:none}
#bp .card{position:relative;flex:1 0 92px;height:132px;width:auto;clip-path:none;padding:0;border:3px solid #ff8a0066;border-radius:6px;background:linear-gradient(170deg,#3a2a1c,#1a120b 65%,#0b0908);color:#fff;font-size:15px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
#bp .card.on{border-color:#ffb02e;transform:translateY(-6px);box-shadow:0 6px 16px #0008}
#bp .card.got{background:linear-gradient(170deg,#ff9a1f,#c25400 70%,#6e2c00)}
#bp .card b{position:absolute;bottom:0;left:0;right:0;background:#0008;font-size:17px}
#bp .card em{position:absolute;top:2px;right:6px;font-style:normal;font-size:18px}
#bp .coin{width:46px;height:46px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff6b0,#ffc328 55%,#c27c00);border:4px solid #ffe27a;box-shadow:0 3px 6px #0007;display:flex;align-items:center;justify-content:center;color:#8a5200;font-size:24px;font-weight:800;text-shadow:none}
#bp .skin{width:52px;height:40px;border-radius:8px;transform:rotate(-12deg);background:linear-gradient(135deg,#ffd23f,#ff6a00 50%,#1a120b);box-shadow:0 3px 8px #0007;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;color:#fff}
#bp .big .coin,#bp .big .skin{zoom:1.9}
#bp>button{width:200px;background:#ff8a00;color:#0b0908}`;
document.head.append(css);
const scr=document.createElement('div');scr.className='scr';scr.id='bp';scr.hidden=true;
scr.innerHTML='<div class="top"><div><h2>BATTLE PASS</h2><p>Sezon 1</p><p></p><div class="xp"><i></i></div><p>Nagrody trafiają na konto same.</p></div><div class="big"></div></div><div class="row"></div><button>Wróć</button>';
document.body.append(scr);
const info=scr.querySelector('h2').parentNode.children[2],bar=scr.querySelector('.xp i'),big=scr.querySelector('.big'),row=scr.querySelector('.row');
const icon=r=>r==='skin'?'<div class="skin">?</div>':'<div class="coin">$</div>';
let sel=0;
function draw(){const xp=save.xp||0,done=save.bp||0,next=done<REW.length,from=done?total(done-1):0;
  info.textContent=(next?'XP: '+xp+' / '+total(done):'XP: '+xp)+(window.saveInfo?' · '+window.saveInfo():'');
  bar.style.width=(next?Math.min(100,(xp-from)/(total(done)-from)*100):100)+'%';
  row.innerHTML='';REW.forEach((r,i)=>{const b=document.createElement('button');b.className='card'+(i<done?' got':'')+(i===sel?' on':'');
    b.innerHTML=icon(r)+'<span>'+(r==='skin'?'Skin':r)+'</span><b>'+(i+1)+'</b><em>'+(i<done?'✔':'🔒')+'</em>';b.onclick=()=>{sel=i;draw()};row.append(b)});
  big.innerHTML=icon(REW[sel])+'<span></span><span></span><span></span>';const t=big.querySelectorAll(':scope>span');
  t[0].textContent='Nagroda '+(sel+1);t[1].textContent=name(REW[sel]);t[2].textContent=sel<done?'Odebrano':total(sel)+' XP'}
btn.onclick=()=>{sel=Math.min(save.bp||0,REW.length-1);draw();$('menu').hidden=true;scr.hidden=false};
scr.lastChild.onclick=()=>{scr.hidden=true;$('menu').hidden=false};
function addXP(n){save.xp=(save.xp||0)+n;save.bp=save.bp||0;let text=' +'+n+' XP.';
  while(save.bp<REW.length&&save.xp>=total(save.bp)){let r=REW[save.bp++];
    if(r==='skin'){const free=SK.map((x,i)=>i).filter(i=>!save.own.includes(i));if(free.length){const got=free[Math.random()*free.length|0];save.own.push(got);text+=' Battle Pass: skin '+SK[got][0]+'!';continue}r=500}
    save.coins+=r;text+=' Battle Pass: +'+r+' monet!'}
  persist();return text}
/* wygrana z botami: łatwy 50, średni 100, ciężki 200 XP */
const baseMenu=menu;menu=(t,x,r)=>{baseMenu(t,x,r);if(t==='Wygrana')$('msg').textContent+=addXP([50,100,200][dif])};
/* wygrany duel: 50 XP (monety dolicza gra) */
const baseNet=window.onNet;window.onNet=m=>{const won=m.over&&window.duelId===m.over.id&&m.over.winner===window.duelTeam;baseNet(m);if(won)$('msg').textContent+=addXP(50)};
})();

/* ===== GRAFIKA: ULTRA SZYBKA ===== */
(()=>{
const q=$('q'),o=document.createElement('option');o.value='0.35';o.textContent='Ultra-ultra-giga szybkie';q.append(o);
const fancy=arena.material;
function apply(){const v=+q.value,ultra=v<.4;
  ren.shadowMap.enabled=!ultra;ren.shadowMap.needsUpdate=!ultra;
  ren.toneMapping=ultra?T.NoToneMapping:T.ACESFilmicToneMapping;
  arena.material=ultra?vmat:fancy;for(const k in DUEL)DUEL[k].mesh.material=arena.material;
  scene.traverse(x=>{if(x.material)x.material.needsUpdate=true});
  ren.setPixelRatio(v);size();
  try{localStorage.setItem('so_gfx',q.value)}catch(e){}}
q.onchange=apply;
try{const s=localStorage.getItem('so_gfx');if(s){q.value=s;if(q.value===s)apply()}}catch(e){}
})();

/* ===== LUNETA SNAJPERKI ===== */
(()=>{
const sc=$('scope');
sc.style.background='radial-gradient(circle,transparent 39.5vmin,#000 40vmin)';
let t='';
for(let i=1;i<=6;i++){const p=i*7,w=i%2?3:5;
  t+=`M${-w} ${p}H${w}`;                                /* podziałka w dół */
  if(i<=4)t+=`M${p} -2V2M${-p} -2V2M-2 ${-p}H2`;}       /* na boki i w górę */
sc.innerHTML=`<svg viewBox="-100 -100 200 200" style="position:absolute;left:50%;top:50%;width:80vmin;height:80vmin;transform:translate(-50%,-50%)">
<circle r="98" fill="none" stroke="#000" stroke-width="5"/><circle r="94" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="4"/>
<path d="M-100 0H100M0 -100V100${t}" stroke="#000" stroke-width=".7" fill="none"/>
<path d="M-100 0H-52M52 0H100M0 -100V-52M0 52V100" stroke="#000" stroke-width="3"/>
<circle r=".9" fill="#ff2020"/></svg>`;
/* w lunecie zwykły celownik znika, po wyjściu wraca */
const st=document.createElement('style');st.textContent='#scope:not([hidden])~#x{display:none}';document.head.append(st);
})();
