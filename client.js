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
    for(const k of['w','own','used'])save[k]=[...new Set([...(o[k]||[]),...(save[k]||[])])];store(acc,{...old,data:{save,x:C}})}catch(e){who.textContent='Nie udało się zapisać postępu.'}return}
  clearTimeout(timer);timer=null;
  post('/api/save',{token,data:{save,x:C}},{keepalive:true}).catch(e=>{who.textContent='Nie zapisano: '+e.message})}
function later(){if(!nick)return;clearTimeout(timer);timer=setTimeout(upload,800);if(!online)upload()}
window.saveInfo=()=>nick?'Zapis na koncie '+nick+'.':'Grasz jako gość: to się nie zapisze!';

/* zapis idzie na konto, a nie do przeglądarki; gość nie zapisuje nic */
persist=()=>{coinUI();later()};
xChange=()=>{xs=-1;xh(0);paint('pv',0);later()};

function enter(data){
  Object.assign(save,{coins:100,own:[0],eq:0,w:[0,1,2],load:[0,1,2],used:[]},data&&data.save);
  Object.assign(C,DEF,data&&data.x);
  skin();coinUI();xs=-1;xh(0);
  who.textContent=nick?'Zalogowano jako '+nick:'Grasz jako gość (postęp się nie zapisuje)';
  box.hidden=true;window.authToken=token;window.localNick=online?null:nick;netAuth();
}
async function sign(url){
  $('ae').textContent='Chwila…';
  try{const j=online?await post(url,{nick:$('an').value,pass:$('ap').value}):await localSign(url);token=j.token||null;nick=j.nick;acc=nick.toLowerCase();$('ap').value='';enter(j.data)}
  catch(e){$('ae').textContent=e.message}
}
$('al').onclick=()=>sign('/api/login');
$('ar').onclick=()=>sign('/api/register');
$('ag').onclick=()=>{token=nick=null;enter(null)};
$('ap').onkeydown=e=>{if(e.key==='Enter')sign('/api/login')};
out.onclick=()=>{upload();location.reload()};
addEventListener('pagehide',upload);
['al','ar'].forEach(i=>$(i).disabled=true);
fetch('/api/info').then(r=>r.json()).then(i=>{online=i.persistent;['al','ar'].forEach(i=>$(i).disabled=false);
  if(!online)$('ae').textContent='Konto zapisuje się na tym urządzeniu i w tej przeglądarce.'});

/* kody twórcy: lista kodów jest tylko na serwerze */
css.textContent+='#codes input{width:min(320px,100%);padding:10px;box-sizing:border-box}';
const kb=document.createElement('button');kb.className='alt';kb.textContent='Kody';$('openq').after(kb);
const cs=document.createElement('div');cs.className='scr';cs.id='codes';cs.hidden=true;
cs.innerHTML='<p>Wpisz kod twórcy</p><p class="coins"></p><input id="ci" maxlength="30" autocomplete="off"><p id="cm"></p><button id="cok">Odbierz</button><button id="cb" class="alt">Wróć</button>';
document.body.append(cs);
kb.onclick=()=>{$('menu').hidden=true;cs.hidden=false;$('ci').value=$('cm').textContent='';coinUI()};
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

/* nicki nad głowami */
function tag(text){const c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');
  x.font='bold 36px sans-serif';x.textAlign='center';x.lineWidth=6;x.strokeText(text,128,44);x.fillStyle='#fff';x.fillText(text,128,44);
  const s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c)}));s.scale.set(2,.5,1);s.position.y=2.35;s.raycast=()=>{};return s}
const base=netStep;
netStep=dt=>{base(dt);if(!mp)return;
  const list=room.peers();
  for(const b of bots){const p=list.find(p=>p.peer===b.peer),n=p&&p.presence.g&&p.presence.g.n;
    if(n&&b.name!==n){if(b.tag)b.g.remove(b.tag);b.name=n;b.tag=tag(n);b.g.add(b.tag)}}
  if(window.myNick)$('sc').textContent=window.myNick+' | '+$('sc').textContent;
};
})();
