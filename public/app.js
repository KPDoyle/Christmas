const el=id=>document.getElementById(id);
const params=new URLSearchParams(location.hash.slice(1));
const shareOrigin=location.hostname==='december-post-kevindoyle.vercel.app'?'https://calendar-post-kevindoyle.vercel.app':location.origin;
if(params.has('admin') && params.get('admin')!=='session')location.replace('/owner.html');

const recipient=params.get('calendar');
const endpoint=recipient?'/api/recipients':'/api/calendar';
const token=recipient||params.get('admin') || params.get('gift') || params.get('test') || '';
const demo=!token;
const sampleSets={travel:[['Alpine chalets','For all the mountain trips we still have to take.'],['Christmas steam train','I still think the train ride was the best part of our holiday.'],['Northern lights cabin','One for the wish list. Next winter?']],food:[['Gingerbread bakery','Remember the gingerbread house that leaned to the left? It was still my favourite.'],['German market square','One day we’ll settle the great gingerbread debate in person.'],['Tudor Christmas feast','This one is for the person who always makes room for one more at the table.']],stage:[['Nutcracker ballet','For the night we missed our train because we stayed for every curtain call.'],['Victorian drawing room','Imagine rehearsing our lines beside this fire.'],['Midnight cathedral','I saved the music for the finale.']]};
const sampleTheme=Object.hasOwn(sampleSets,params.get('sample'))?params.get('sample'):'travel';
const samples=sampleSets[sampleTheme];
const sampleScenes=[
  "Victorian Christmas street",
  "Dickensian London",
  "Victorian Christmas market",
  "Snowy coaching inn",
  "Cotswold Christmas",
  "Alpine chalets",
  "Paris at Christmas",
  "Dutch canal skating",
  "German market square",
  "Scandinavian harbour",
  "Victorian drawing room",
  "Toymaker workshop",
  "Gingerbread bakery",
  "Midnight cathedral",
  "Tudor Christmas feast",
  "Nutcracker ballet",
  "Christmas steam train",
  "Moonlit sleigh ride",
  "Winter conservatory",
  "Lanterns on the lake",
  "Snowbound lighthouse",
  "Northern lights cabin"
];
const headers={Authorization:'Bearer '+token};
function scatteredWindows(seed){
  let value=2166136261;
  for(const char of seed)value=Math.imul(value^char.charCodeAt(0),16777619);
  const random=()=>{
    value+=0x6D2B79F5;
    let t=value;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
  const points=[];
  let failed=false;
  for(let slot=0;slot<25;slot++){
    let point=null;
    for(let attempt=0;attempt<2400&&!point;attempt++){
      const candidate={x:6+random()*88,y:7+random()*86};
      const clear=points.every(other=>Math.abs(candidate.x-other.x)>=9||Math.abs(candidate.y-other.y)>=10.5);
      if(clear)point=[Number(candidate.x.toFixed(1)),Number(candidate.y.toFixed(1))];
    }
    if(!point){failed=true;break}
    points.push({x:point[0],y:point[1]});
  }
  if(failed){
    const cells=Array.from({length:25},(_,index)=>index);
    for(let i=cells.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));[cells[i],cells[j]]=[cells[j],cells[i]];
    }
    return cells.map(cell=>[
      Number((14+(cell%5)*18+(random()-.5)*5).toFixed(1)),
      Number((15+Math.floor(cell/5)*17+(random()-.5)*5).toFixed(1))
    ]);
  }
  return points.map(point=>[point.x,point.y]);
}
const windows=scatteredWindows(params.get('edit')||recipient||token||'calendar-post');
const marks=['🎄','🕯️','🦌','🎁','🛷','🔔','🧦','🍪','⛄','🕊️'];
let chosenTopic=params.get('topic') || '';
const customTopics=new Map();
let state={}, day=0, request=0, objectUrl;
const role=params.has('admin')?'admin':params.has('test')?'preview':'guest';
let progressKey='december-post:2026:'+role+':'+(demo?'public-sample-'+sampleTheme:recipient||params.get('topic')||'default');
const opened=new Set();
function restoreProgress(){opened.clear()}
function saveProgress(){}
const paintings=["scenes/village-christmas-carollers","scenes/victorian-christmas-by-the-fireside","scenes/christmas-eve-in-london"];
const photoDays=new Set();
const street=document.querySelector('.street');
const mobileWindows=Array.from({length:25},(_,index)=>[12.5+(index%5)*18.75,12+Math.floor(index/5)*19]);
function placeWindows(){
  const points=matchMedia('(max-width: 880px)').matches?mobileWindows:windows;
  for(const [index,button] of Array.from(el('grid').children).entries()){
    const [x,y]=points[index];button.style.left=x+'%';button.style.top=y+'%';
  }
}
window.addEventListener('resize',placeWindows,{passive:true});
const defaultCalendarScene='Victorian Christmas street';
street.style.setProperty('--street','url(/hd/'+themeImage(defaultCalendarScene)+'.webp)');
function themeImage(name){
  return ({'Dickensian London':'carol','Victorian Christmas market':'market','Snowy coaching inn':'inn'})[name] || (name?'scenes/'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-'):'carol');
}
function doorHasPersonalPhoto(button,n){
  return photoDays.has(n)||state.filled?.includes(n)||Boolean(button.style.getPropertyValue('--uploaded-photo'));
}
function showOpened(button,n){
  button.classList.add('opened');
  button.setAttribute('aria-label',n+' December, opened. Revisit window');
  if(doorHasPersonalPhoto(button,n)){
    button.classList.add('personal');
    button.style.removeProperty('--picture');
    button.style.removeProperty('--crop');
    return;
  }
  button.classList.remove('personal');
  button.style.setProperty('--picture','url(/'+paintings[(n-1)%3]+'.webp)');
  button.style.setProperty('--crop',(12+(n*19)%76)+'% '+(24+(n*13)%56)+'%');
}
function showGift(){
  const title=document.querySelector('.mast h1'),intro=document.querySelector('.mast p');
  if(demo){
    el('samplePicker').hidden=false;
    title.textContent='Christmas, made for you.';
    intro.hidden=false;
    intro.textContent='25 illustrated windows filled with their favourite things and messages from you.';
  }else if(recipient && state.recipientName){
    title.textContent='Christmas for '+state.recipientName;
  }
  el('letter').hidden=!(state.dedication||state.senderName||state.recipientName);
  el('toLine').textContent=state.recipientName?'To '+state.recipientName:'';
  el('giftMessage').textContent=state.dedication||'';
  el('fromLine').textContent=state.senderName||'';
}
async function refresh(){
  if(demo)state={unlocked:25};
  else {
  const r=await fetch(endpoint,{headers});
  if(!r.ok) throw Error('The calendar could not load. Please refresh.');
  state=await r.json();
  }
  showGift();
  if(recipient)PostExperience.setup(state,{headers,preview:state.preview,key:recipient});else if(demo)PostExperience.addSample();
  photoDays.clear();
  for(const day of state.filled||[])photoDays.add(day);
  if(recipient){
    const theme=themeImage(state.background);
    street.style.setProperty('--street',state.customBackgroundUrl?'url("'+state.customBackgroundUrl+'")':'url(/hd/'+theme+'.webp)');
    street.dataset.theme=state.customBackgroundUrl?'custom':theme;
  }
  if(state.preview){
    if(recipient){const home=el('adminHome');home.hidden=false;home.onclick=()=>{location.hash='admin=session&edit='+encodeURIComponent(recipient.split('.')[0]);location.reload()}}
  }
  if(state.guest){
    try{sessionStorage.setItem('calendarAdminHome',location.hash)}catch{}
    state.topics.push(...customTopics.values());
    if(!state.topics.some(t=>t.id===chosenTopic)) chosenTopic=state.topic;
    el('testLink').href='/#test='+state.previewKey+'&topic='+encodeURIComponent(chosenTopic);
    el('editor').hidden=true;
    el('topics').replaceChildren(...state.topics.map(t=>new Option(t.name,t.id)));
    el('topics').value=chosenTopic;
    el('mode').hidden=true;
    el('share').hidden=false;
  }
  el('grid').replaceChildren();
  for(let n=1;n<=25;n++){
    const b=document.createElement('button');
    b.className='door'+(n<=state.unlocked?' available':'');
    const [x,y]=windows[n-1];
    b.style.setProperty('--slot',n-1);b.style.left=x+'%';b.style.top=y+'%';
    b.dataset.mark=marks[(n*3+Math.floor(n/5))%5];
    b.textContent=String(n).padStart(2,'0');
    b.setAttribute('aria-label',n+' December'+(state.filled?.includes(n)?', photo ready':''));
    if(state.filled?.includes(n)){const tick=document.createElement('b');tick.textContent='✓';b.append(tick)}
    b.id='door-'+n;
    if(opened.has(n))showOpened(b,n);
    b.onclick=()=>openDay(n);el('grid').append(b);
  }
  placeWindows();
}
let studioCalendarId='',studioPreviewKind='sample';
function setStudioPreview(kind,id){
  if(kind===studioPreviewKind && id===studioCalendarId)return;
  studioPreviewKind=kind;studioCalendarId=id;opened.clear();
  for(const button of el('grid').children){
    button.classList.remove('opened','personal');
    button.style.removeProperty('--picture');
    button.style.removeProperty('--crop');
    button.setAttribute('aria-label',Number(button.textContent.replace('✓',''))+' December');
  }
}
async function openDay(n){
  const selectedId=role==='admin'?studioCalendarId:'';
  const doorEndpoint=selectedId?'/api/recipients':endpoint;
  const current=++request;day=n;PostExperience.clear(el('popup'));el('uploadFilename').textContent='';el('postNote').hidden=true;
  el('card').hidden=true;el('card').removeAttribute('style');el('media').replaceChildren();
  if(objectUrl) URL.revokeObjectURL(objectUrl);objectUrl=undefined;
  el('date').textContent=n+' December';el('photo').removeAttribute('src');el('photo').hidden=true;el('upload').hidden=role==='admin'||!state.guest;
  el('upload').querySelector('input').value='';
  if(!el('popup').open)el('popup').showModal();
  el('notice').textContent='Opening your window…';
  if(demo||(role==='admin'&&!selectedId)){
    const [scene,note]=(demo||studioPreviewKind==='sample'&&role==='admin')?(samples[n-1]||[sampleScenes[(n-4)%sampleScenes.length],'']):[sampleScenes[(n-1)%sampleScenes.length],''];
    const img=new Image();img.src='/'+themeImage(scene)+'.webp';img.alt=scene;
    el('media').replaceChildren(img);
    el('postNote').textContent=note;el('postNote').hidden=false;el('card').hidden=false;el('notice').textContent='';
    opened.add(n);saveProgress();showOpened(el('door-'+n),n);if(demo)PostExperience.mount(el('popup'),n,()=>el('media').querySelector('img')?.src);return;
  }
  try{
    const query=new URLSearchParams({card:'1',day:n,topic:chosenTopic});
    if(selectedId)query.set('id',selectedId);
    const cardResponse=await fetch(doorEndpoint+'?'+query,{headers,cache:'no-store'});
    if(current!==request)return;
    if(!cardResponse.ok){
      el('notice').textContent=cardResponse.status===423?'This window opens on '+n+' December.':cardResponse.status===403?'Use the guest link from your sender to open this door.':'This window could not load. Please reopen it.';
      return;
    }
    const card=await cardResponse.json();
    if(current!==request)return;
    el('postNote').textContent=card.note||'';el('postNote').hidden=!card.note;
    const photoQuery=new URLSearchParams({day:n});
    if(selectedId)photoQuery.set('id',selectedId);
    // Recipients card payloads include hasPhoto. Skip the blob fetch when the API
    // already knows there is no uploaded photo; still fetch for legacy/calendar APIs.
    const r=card.hasPhoto===false
      ? {ok:false,status:404}
      : await fetch(doorEndpoint+'?'+photoQuery,{headers,cache:'no-store'});
    if(current!==request)return;

    if(r.ok){
      const blob=await r.blob();
      if(current!==request)return;
      objectUrl=URL.createObjectURL(blob);
      el('photo').src=objectUrl;
      el('photo').alt='Your photo for '+n+' December';
      el('photo').hidden=false;
      photoDays.add(n);
      if(Array.isArray(state.filled)&&!state.filled.includes(n))state.filled.push(n);
      opened.add(n);saveProgress();showOpened(el('door-'+n),n);
      el('card').hidden=!card.note;
      el('notice').textContent='';
      if(recipient||selectedId)PostExperience.mount(el('popup'),n,()=>el('photo').src,card.experience??{},{headers,id:selectedId||undefined});
      return;
    }

    photoDays.delete(n);
    if(Array.isArray(state.filled))state.filled=state.filled.filter(day=>day!==n);
    opened.add(n);saveProgress();showOpened(el('door-'+n),n);
    if(card.background)el('card').style.setProperty('--postcard-art','url(/'+themeImage(card.background)+'.webp)');
    if(card.media){
      const thisRequest=request;
      const animation=new Image();
      animation.alt=card.media.title||card.topic;
      animation.onerror=()=>{if(current===thisRequest)animation.replaceWith('This animation is temporarily unavailable.')};
      animation.onload=()=>{if(current===thisRequest)el('media').replaceChildren(animation)};
      animation.src=mediaUrl(card.media);
    }
    el('card').hidden=false;
    if(recipient||selectedId)PostExperience.mount(el('popup'),n,()=>el('media').querySelector('img')?.src,card.experience??{},{headers,id:selectedId||undefined});
    el('notice').textContent=r.status===404?'':r.status===423?'This window opens on '+n+' December.':r.status===403?'Open the invitation link from your sender to view the photo.':'Could not load this photo. Please try again.';
  }catch{if(current===request)el('notice').textContent='Connection lost. Please try again.'}
}
el('popup').addEventListener('close',()=>{request++;el('media').replaceChildren();PostExperience.clear(el('popup'))});
el('close').onclick=()=>el('popup').close();
el('share').onclick=async()=>{
  const url=shareOrigin+'/#gift='+state.guest+'&topic='+encodeURIComponent(chosenTopic);
  try{await navigator.clipboard.writeText(url);el('share').textContent='Guest link copied'}catch{prompt('Copy your guest link',url)}
};
const input=el('upload').querySelector('input');
input.onchange=async()=>{
  const file=input.files[0],selected=day;
  el('uploadFilename').textContent=file?.name||'';
  el('notice').textContent='';
  if(!file)return;
  input.disabled=true;el('notice').textContent='Saving photo…';
  let src=URL.createObjectURL(file);
  try{
    const image=new Image();image.src=src;await image.decode();
    const scale=Math.min(1,1600/Math.max(image.width,image.height));
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(image.width*scale));c.height=Math.max(1,Math.round(image.height*scale));
    const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);
    const photo=c.toDataURL('image/jpeg',.83).split(',')[1];
    const r=await fetch('/api/calendar?day='+selected,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({photo})});
    if(!r.ok)throw Error();
    await refresh();el('notice').textContent='';if(el('popup').open && selected===day)await openDay(selected);
  }catch{el('notice').textContent='Could not save this picture. Try a JPEG or PNG and check your connection.'}
  finally{URL.revokeObjectURL(src);input.disabled=false}
};
function showAdminHome(){
  let adminHash=params.has('admin')?location.hash:'';
  if(recipient && params.get('preview')==='1')adminHash='#admin=session&edit='+encodeURIComponent(recipient.split('.')[0]);
  try{adminHash=adminHash||sessionStorage.getItem('calendarAdminHome')||''}catch{}
  if(!adminHash.startsWith('#admin='))return;
  const home=el('adminHome');
  home.hidden=false;
  if(recipient && params.get('preview')==='1')home.innerHTML='<span aria-hidden="true">←</span> Back to editor';
  home.onclick=()=>{location.hash=adminHash;location.reload()};
}
showAdminHome();
async function startCalendar(){
  if(role==='admin'){
    const r=await fetch('/api/owner?action=status',{cache:'no-store'});
    const account=await r.json();
    if(!account.loggedIn||!account.email){location.replace('/owner.html');return}
    progressKey+=':organiser:'+account.email;
    const logout=el('studioLogout');logout.hidden=false;
    logout.onclick=async()=>{
      logout.disabled=true;
      try{
        const response=await fetch('/api/owner?action=logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
        if(!response.ok)throw Error();
        sessionStorage.removeItem('calendarAdminHome');location.replace('/owner.html');
      }catch{logout.disabled=false;el('studioStatus').textContent='Could not log out. Please try again.'}
    };
    window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
  }
  if(role!=='admin')restoreProgress();
  await refresh();
}
startCalendar().catch(e=>{el('hint').hidden=false;el('hint').textContent=e.message});

el('topics').onchange=e=>{
  chosenTopic=e.currentTarget.value;
  el('testLink').href='/#test='+state.previewKey+'&topic='+encodeURIComponent(chosenTopic);
  el('share').textContent='Copy invitation';
  el('saved').textContent='Ready to share · '+e.currentTarget.selectedOptions[0].text;
};

el('discover').onsubmit=async e=>{
  e.preventDefault();
  const button=e.currentTarget.querySelector('button');
  button.disabled=true;el('share').disabled=true;el('saved').textContent='Finding 25 different GIFs…';
  try{
    const r=await fetch('/api/calendar?discover=1',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({name:el('interest').value})});
    if(!r.ok)throw Error(r.status===422?'Try a broader interest to find 25 GIFs.':'Search unavailable. Try again or choose a prepared topic.');
    const t=await r.json();
    if(!customTopics.has(t.id))el('topics').add(new Option(t.name,t.id));
    customTopics.set(t.id,t);el('topics').value=t.id;el('topics').dispatchEvent(new Event('change'));
  }catch(error){el('saved').textContent=error.message}
  finally{button.disabled=false;el('share').disabled=false}
};


function mediaUrl(media,thumb=false){
  return media.scene?'/'+themeImage(media.scene)+'.webp':'https://media.giphy.com/media/'+encodeURIComponent(media.id)+(thumb?'/200w_s.gif':'/giphy.gif');
}

