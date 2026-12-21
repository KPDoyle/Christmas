(()=>{
if(!params.has('admin'))return;
document.addEventListener('click',event=>{
  const button=event.target.closest?.('#studio button,#editor button,#adminHome');
  if(button && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    button.animate([{transform:'translateY(2px)'},{transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
  }
},true);
const studio=el('studio'),status=el('studioStatus');
const previewScene=document.querySelector('.street-scroll');
el('studioPreviewHeading').hidden=false;
previewScene.setAttribute('role','region');
previewScene.setAttribute('aria-labelledby','studioPreviewTitle');
previewScene.removeAttribute('aria-label');
// Owner account / Microsoft 365 sender notice for admins.
fetch('/api/owner?action=status',{credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(s=>{
  if(!s)return;
  const note=document.createElement('p');note.id='ownerNotice';note.setAttribute('role','status');
  const link=(text)=>{const a=document.createElement('a');a.href='/owner.html';a.textContent=text;return a};
  let warn=false;
  if(params.get('admin')==='session'&&!s.loggedIn){note.append('Your owner session has ended. ',link('Sign in again'));warn=true}
  else if(s.setupRequired){note.append('No owner login yet. ',link('Set your owner password'));warn=true}
  else if(s.loggedIn&&s.sender&&!s.sender.connected){note.append('Password-reset emails cannot be sent: the Microsoft 365 sender is not connected. ',link('Connect it in owner settings'));warn=true}
  else note.append(link(s.loggedIn?'Owner settings':'Owner sign-in'));
  if(warn)note.style.cssText='background:#fff3cd;color:#5a4300;border:1px solid #c79100;padding:.6rem;border-radius:.3rem';
  if(warn)studio.prepend(note);else el('accountSettings').append(note);
}).catch(()=>{});
let current=null,busy=false,activeDay=1,pendingBackgroundFile=null,pendingBackgroundUrl='',clearCustomBackgroundOnSave=false,templateSource=null,templateSourceId='';
let creatingCalendar=false;
function updatePreviewDescription(){
  const hasUploaded=Boolean(pendingBackgroundUrl||((current?.customBackground||templateSource?.customBackground)&&!clearCustomBackgroundOnSave));
  const background=hasUploaded?'Your uploaded background':(el('calBg').value||'Cotswold Christmas');
  const topics=el('categories').value.trim()||'Christmas pictures';
  const summary=topics.length>120?topics.slice(0,117)+'…':topics;
  el('studioPreviewDescription').textContent='Background: '+background+' · Window topics: '+summary+'. Topic choices guide the content created for all 25 windows.';
}
function updatePreviewContext(){
  const drafting=!current && (creatingCalendar || (calendarBaseline && calendarChanged()));
  const kind=current||templateSourceId?'saved':drafting?'draft':'sample';
  setStudioPreview(kind,current?.id||templateSourceId||'');
  el('studioPreviewTitle').textContent='Live calendar preview';
  updatePreviewDescription();
}
el('recipientForm').addEventListener('input',()=>{updatePreviewContext();updateCalendarEditStatus()});
el('recipientForm').addEventListener('change',()=>{updatePreviewContext();updateCalendarEditStatus()});
let activeSection='recipientForm';
const sectionButtons=Array.from(el('studioSections').querySelectorAll('button'));
function showSection(id){
  el('backToCalendarOptions').hidden=false;
  activeSection=id;
  const labels={recipientForm:'Recipient & style',windowSection:'Windows',shareSection:'Preview & share'};
  const index=sectionButtons.findIndex(button=>button.dataset.section===id);
  el('stepProgress').hidden=false;
  el('stepProgress').textContent='Step '+(index+1)+' of 3 · '+labels[id];
  for(const button of sectionButtons){
    const selected=button.dataset.section===id;
    el(button.dataset.section).hidden=!selected;
    button.disabled=!current&&button.dataset.section!=='recipientForm';
    if(selected)button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
  }
}
for(const button of sectionButtons)button.onclick=()=>{
  if(button.dataset.section!==activeSection&&focusPendingExperience())return;
  if(hasEdits()){
    status.textContent='Save your calendar and window changes before moving to another step.';
    showSection('recipientForm');el('build').focus();return;
  }
  showSection(button.dataset.section);
};
el('backToCalendarOptions').onclick=()=>{
  const pending=hasEdits()||pendingBackgroundFile;
  if(pending&&!confirm('Discard unsaved changes and return to calendar options?'))return;
  if(pending&&current)display(current);
  drafts.clear();
  pendingBackgroundFile=null;
  if(pendingBackgroundUrl){URL.revokeObjectURL(pendingBackgroundUrl);pendingBackgroundUrl='';}
  status.textContent='';
  showCalendarStart();
  requestAnimationFrame(()=>el('calendarStartTitle').focus());
};
el('createAnotherCalendar').onclick=()=>{
  if((hasEdits()||pendingBackgroundFile)&&!confirm('Discard unsaved changes and start another calendar?'))return;
  activeSection='recipientForm';
  status.textContent='';
  el('draftStatus').textContent='';
  if(hasEdits())display(current);
  drafts.clear();
  if(pendingBackgroundUrl){URL.revokeObjectURL(pendingBackgroundUrl);pendingBackgroundUrl='';}
  pendingBackgroundFile=null;
  activeSection='recipientForm';
  showCalendarStart();
  el('delivery').hidden=true;
  el('deleteCalendar').hidden=true;
  requestAnimationFrame(()=>el('calendarStartTitle').focus());
};
el('continueToShare').onclick=()=>{
  if(focusPendingExperience())return;
  if(drafts.size){
    status.textContent='Save your changed window notes before continuing to preview and share.';
    const firstDraft=[...drafts.keys()].sort((a,b)=>a-b)[0];
    el('editDay').value=String(firstDraft);door();el('saveNote').focus();return;
  }
  showSection('shareSection');requestAnimationFrame(()=>el('inviteHeading').focus());
};
const drafts=new Map();
const windowFields=['dayNote'];
const calendarFields=['recipientEmail','categories','calBg','recipientName','senderName','dedication'];
let calendarBaseline='';
const values=fields=>fields.map(id=>el(id).value);
const applyValues=(fields,data)=>fields.forEach((id,i)=>{el(id).value=data[i]});
const calendarChanged=()=>JSON.stringify(values(calendarFields))!==calendarBaseline;
function trackWindow(){
  if(!current)return;
  const d=current.doors[activeDay-1], data=values(windowFields);
  if(JSON.stringify(data)===JSON.stringify([d.note||'']))drafts.delete(activeDay);
  else drafts.set(activeDay,data);
  el('saveNote').disabled=!drafts.has(activeDay);
  updateDraftStatus();
}
function updateDraftStatus(){
  el('draftStatus').textContent=drafts.size?'Unsaved windows: '+[...drafts.keys()].sort((a,b)=>a-b).join(', ')+'. Select a window and use Save note.':'';
}
function updateCalendarEditStatus(){
  const dirty=Boolean(current&&calendarBaseline&&calendarChanged());
  el('calendarEditStatus').hidden=!dirty;
  el('calendarEditStatus').textContent=dirty?'Unsaved calendar changes. Save them before moving to another step.':'';
}
el('doorForm').addEventListener('input',event=>{if(windowFields.includes(event.target.id))trackWindow()});
function hasEdits(){return Boolean(PostExperienceStudio.firstDraft(current?.id))||drafts.size>0||(calendarBaseline&&calendarChanged())}
window.addEventListener('beforeunload',event=>{if(hasEdits()){event.preventDefault();event.returnValue=''}});

async function api(id,options={},day,extra={}){
  const q=new URLSearchParams();
  if(id)q.set('id',id);if(day)q.set('day',day);
  for(const [key,value] of Object.entries(extra))q.set(key,value);
  const r=await fetch('/api/recipients?'+q,{...options,headers:{...headers,...options.headers}});
  if(!r.ok)throw Error((await r.text()).slice(0,180)||'Unable to open calendar.');
  return r.json();
}
const post=data=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
function formatInterests(values){
  return values.map(value=>/[",\n]/.test(value)?'"'+value.replace(/"/g,'""')+'"':value).join(', ');
}
function parseInterests(input){
  const groups=[];let part='',quoted=false;
  for(let i=0;i<input.length;i++){
    const ch=input[i];
    if(ch==='"' && (quoted || !part.trim())){
      if(quoted && input[i+1]==='"'){part+='"';i++}
      else quoted=!quoted;
    }else if(!quoted && (ch===','||ch==='\n')){
      if(part.trim())groups.push(part.trim());
      part='';
    }else part+=ch;
  }
  if(quoted)throw Error('Close the quotation mark around your search.');
  if(part.trim())groups.push(part.trim());
  return groups;
}
function previewLetter(){
  const name=el('recipientName').value.trim(),sender=el('senderName').value.trim(),message=el('dedication').value.trim();
  el('studioPreviewLetter').hidden=!(name||sender||message);
  el('previewTo').textContent=name?'To '+name:'';
  el('previewMessage').textContent=message;
  el('previewFrom').textContent=sender;
}
for(const id of ['recipientName','senderName','dedication'])el(id).addEventListener('input',previewLetter);
function previewArt(){
  previewLetter();
  updatePreviewDescription();
  const selected=el('calBg').value;
  if(!selected)return;
  const theme=themeImage(selected);
  const showingCustom=Boolean(pendingBackgroundUrl||((current?.customBackground||templateSource?.customBackground)&&!clearCustomBackgroundOnSave));
  const imageUrl=pendingBackgroundUrl||(showingCustom&&(current?.customBackgroundUrl||templateSource?.customBackgroundUrl))||('/hd/'+theme+'.webp');
  street.style.setProperty('--street','url("'+imageUrl+'")');
  street.dataset.theme=showingCustom?'custom':theme;
  el('calendarArt').src=imageUrl;
  el('calendarArt').alt=showingCustom?'Your uploaded background':selected;
}
el('calBg').addEventListener('change',()=>{
  if(pendingBackgroundUrl){URL.revokeObjectURL(pendingBackgroundUrl);pendingBackgroundUrl='';}
  pendingBackgroundFile=null;
  el('customBackgroundFile').value='';
  clearCustomBackgroundOnSave=Boolean(current?.customBackground);
  el('customBackgroundStatus').textContent=clearCustomBackgroundOnSave?'The selected scene will replace your uploaded background when saved.':'';
  previewArt();
});
el('animationMode').onclick=()=>{
  clearChoices();
  el('animationMode').setAttribute('aria-expanded','true');
  el('animationResults').hidden=false;
  el('animationFeedback').textContent='';
  el('saveAnimation').hidden=true;
  const query=el('animationQuery');
  query.value=current.doors[activeDay-1].category;
  query.focus();query.select();
};
el('searchAnimations').onclick=browseAnimations;
el('animationQuery').onkeydown=event=>{
  if(event.key==='Enter'&&!event.isComposing){event.preventDefault();browseAnimations()}
};
el('cancelAnimation').onclick=()=>{clearChoices();el('animationMode').focus()};
for(const [id,step] of [['prevDay',-1],['nextDay',1]]){
  el(id).onclick=()=>{el('editDay').value=String(activeDay+step);door()};
}
let photoRequest=0;
let previewUrl='';
function showPhoto(blob){
  const preview=el('savedPhotoPreview');
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=blob?URL.createObjectURL(blob):'';
  preview.hidden=!blob;
  if(blob)preview.src=previewUrl;
  else preview.removeAttribute('src');
}
async function loadPhoto(id,day){
  const request=++photoRequest;
  showPhoto(null);
  const door=current.doors[day-1];
  const preview=el('savedPhotoPreview');
  preview.src=mediaUrl(door.media);
  preview.hidden=false;
  const caption=el('recipientFilename');
  if(door.preferAnimation){caption.textContent='';return}
  caption.textContent='Checking for a saved photo…';
  try{
    const response=await fetch('/api/recipients?id='+encodeURIComponent(id)+'&day='+day,{headers,cache:'no-store'});
    if(request!==photoRequest)return;
    if(response.status===404){caption.textContent='';return}
    if(!response.ok)throw Error();
    const blob=await response.blob();
    if(request!==photoRequest)return;
    showPhoto(blob);
    caption.textContent='Saved photo for window '+day;
  }catch{if(request===photoRequest)caption.textContent='Saved photo preview unavailable.'}
}
function door(){
  clearChoices();
  el('recipientFilename').textContent='';
  if(!current)return;
  activeDay=Number(el('editDay').value);
  el('prevDay').disabled=activeDay===1;
  el('nextDay').disabled=activeDay===current.doors.length;
  el('mediaHeading').textContent=activeDay+' December · Window content';
  el('saveNote').disabled=!drafts.has(activeDay);
  renderPageExperience();
  const d=current.doors[activeDay-1];
  loadPhoto(current.id,activeDay);
  el('dayNote').value=d.note||'';
  if(drafts.has(activeDay))applyValues(windowFields,drafts.get(activeDay));
  previewArt();
}
const doorPhotos=new Map();
const checkedGridPhotos=new Set();
let gridRevision=0;
async function loadGridPhotos(){
  if(!current||!el('matches').open)return;
  const revision=++gridRevision;
  const id=current.id;
  const days=current.doors.map((door,index)=>index+1).filter(day=>
    !current.doors[day-1].preferAnimation&&!doorPhotos.has(day)&&!checkedGridPhotos.has(day));
  async function worker(){
    while(days.length&&revision===gridRevision&&el('matches').open){
      const day=days.shift();
      try{
        const response=await fetch('/api/recipients?id='+encodeURIComponent(id)+'&day='+day,{headers,cache:'no-store'});
        if(revision!==gridRevision)return;
        if(response.status===404){checkedGridPhotos.add(day);continue}
        if(!response.ok)continue;
        const blob=await response.blob();
        if(revision===gridRevision&&!doorPhotos.has(day))updatePhotoTile(day,URL.createObjectURL(blob));
      }catch{ /* Keep the calendar artwork visible and retry on reopening. */ }
    }
  }
  await Promise.all(Array.from({length:Math.min(4,days.length)},worker));
}
el('matches').addEventListener('toggle',loadGridPhotos);
function updatePhotoTile(day,src){
  const previous=doorPhotos.get(day);
  if(previous!==src&&previous?.startsWith('blob:'))URL.revokeObjectURL(previous);
  doorPhotos.set(day,src);
  for(const tile of [el('door-'+day),el('matchGrid').children[day-1]]){
    if(!tile)continue;
    if(tile.classList.contains('matchTile'))tile.querySelector('img').src=src;
    else tile.style.setProperty('--uploaded-photo','url("'+src+'")');
  }
}
// Experience changes must not reset the note, photo selection, or cover drafts.
function syncPageExperience(updated){
  if(!current||updated.id!==current.id)throw Error('Reopen the saved calendar and try again.');
  current={...updated,filled:updated.filled||current.filled};
  const url='/?v='+encodeURIComponent(current.version||'')+'#calendar='+current.test+'&preview=1';
  el('previewInvite').href=url;el('openStudioPreview').href=url;el('sharePreviewFrame').src=url;
  return current;
}
function focusPendingExperience(){
  const day=PostExperienceStudio.firstDraft(current?.id);
  if(!day)return false;
  showSection('windowSection');el('editDay').value=String(day);door();
  status.textContent='Save the pending activity before moving to another step.';
  requestAnimationFrame(()=>el('pageExperienceEditor').querySelector('.post-exp-inline-save')?.focus());
  return true;
}
function renderPageExperience(){
  if(!current)return;
  const id=current.id,day=activeDay;
  const source=()=>el('savedPhotoPreview').src||mediaUrl(current.doors[day-1].media);
  PostExperienceStudio.mountPage({container:el('pageExperienceEditor'),gift:current,product:'calendar',day,source,headers,
    save:async activity=>{
      if(busy||current?.id!==id||activeDay!==day)throw Error('Please reopen this window and try again.');
      busy=true;studio.inert=true;
      try{
        const saved=await api(id,post({activities:{[day]:activity},version:current.version}),undefined,{experience:'1'});
        return syncPageExperience(saved);
      }finally{studio.inert=false;busy=false}
    },
    onRecordings:()=>openExperience('recordings',true)
  });
}
function openExperience(tab,onlyPage=false){
  if(!current||busy)return;
  if(!onlyPage&&hasEdits()){status.textContent='Save your current details and notes before editing whole-calendar experiences.';return}
  PostExperienceStudio.open({gift:current,product:'calendar',day:activeDay,tab,onlyPage,onSaved:updated=>{
    if(onlyPage){syncPageExperience(updated);renderPageExperience()}
    else display(updated);
    status.textContent='Experience saved.';
  }});
}
el('experienceOpen').onclick=()=>openExperience('activities');
function display(c){
  el('experienceEntry').hidden=!c;

  gridRevision++;
  creatingCalendar=!c;
  clearCustomBackgroundOnSave=false;
  if(studioCalendarId!==(c?.id||'')){
    photoRequest++;showPhoto(null);
    for(const url of doorPhotos.values())if(url.startsWith('blob:'))URL.revokeObjectURL(url);
    doorPhotos.clear();checkedGridPhotos.clear();
    document.querySelectorAll('.street .door').forEach(tile=>tile.style.removeProperty('--uploaded-photo'));
  }
  const backgroundsMenu=el('calBg');
  backgroundsMenu.querySelector('option[data-legacy]')?.remove();
  if(c && !Array.from(backgroundsMenu.options).some(o=>o.value===c.background)){
    const legacy=new Option(c.background+' (previous selection)',c.background);
    legacy.hidden=true;legacy.dataset.legacy='true';backgroundsMenu.add(legacy);
  }
  if(!c||current?.id!==c.id){PostExperienceStudio.discardDrafts(current?.id);drafts.clear()}
  updateDraftStatus();
  for(const field of ['recipientName','senderName','dedication'])el(field).value=c?.[field]||'';
  el('deleteCalendar').hidden=!c;
  el('clearCustomBackground').hidden=!c?.customBackground;
  el('customBackgroundStatus').textContent=c?.customBackground?'Your uploaded background is being used.':'';
  el('openStudioPreview').hidden=!c;
  current=c;if(c){templateSource=null;templateSourceId=''}el('recipientEmail').value=c?.email||'';el('categories').value=formatInterests(c?.interests||[]);
  backgroundsMenu.value=defaultCalendarScene;
  el('studioSections').hidden=!(c||creatingCalendar);
  showSection(c?activeSection:'recipientForm');
  el('delivery').hidden=!c;el('library').value=c?.id||'';
  el('build').textContent=c?'Save calendar changes':(templateSourceId?'Save details and continue to windows':'Save details and continue to windows');
  if(!c){calendarBaseline=JSON.stringify(values(calendarFields));updatePreviewContext();updateCalendarEditStatus();previewArt();return;}
  el('calBg').value=c.background;
  updatePreviewContext();
  calendarBaseline=JSON.stringify(values(calendarFields));
  updateCalendarEditStatus();
  el('matchGrid').replaceChildren(...c.doors.map((d,i)=>{
    const tile=document.createElement('button');tile.type='button';tile.className='matchTile';
    // Prefer the saved personal note; fall back to the topic only when none is saved.
    // Discovery match tags stay hidden when a personal note is present (see lib/window-overview.js).
    const personalNote=String(d.note||'').trim();
    const topic=String(d.category||'').trim()||'Christmas';
    const snippet=personalNote?(personalNote.length>100?personalNote.slice(0,99).trimEnd()+'…':personalNote):topic;
    const image=new Image();image.loading='lazy';image.alt=snippet;image.src=mediaUrl(d.media);
    const name=document.createElement('span');name.textContent=(i+1)+' Dec · '+snippet;
    tile.append(image,name);
    if(!personalNote){
      if(d.media.matchType){const label=document.createElement('small');label.textContent=({full:'Full interest match',related:'Related interest',festive:'Christmas artwork'})[d.media.matchType];tile.append(label)}
      if(d.media.matched?.length){const tags=document.createElement('small');tags.textContent='Matched: '+d.media.matched.join(', ');tile.append(tags)}
    }
    tile.onclick=()=>{el('editDay').value=String(i+1);door();el('matches').open=false;el('editDay').focus()};
    return tile;
  }));
  for(const [day,src] of doorPhotos)updatePhotoTile(day,src);
  loadGridPhotos();
  const url=shareOrigin+'/#calendar='+c.invite;
  el('inviteUrl').value=url;el('previewInvite').href='/?v='+encodeURIComponent(c.version||'')+'#calendar='+c.test+'&preview=1';el('sharePreviewFrame').src=el('previewInvite').href;
  el('openStudioPreview').href=el('previewInvite').href;
  el('previewInvite').target='_blank';el('previewInvite').rel='noopener';
  el('mailInvite').href='mailto:'+encodeURIComponent(c.email)+'?subject='+encodeURIComponent('Your Christmas advent calendar')+'&body='+encodeURIComponent('A little Christmas surprise for you. Open a window each day in December.\n\n'+url);
  let option=Array.from(el('library').options).find(o=>o.value===c.id);
  if(!option){option=new Option(c.email||'Untitled calendar',c.id);el('library').add(option);el('templateLibrary').add(new Option((c.email||'Untitled calendar')+' · '+c.id.slice(-6),c.id))}
  option.textContent=(c.email||'Untitled calendar')+' · '+c.id.slice(-6);el('library').value=c.id;door();
}
async function work(action){
  if(busy)return;busy=true;studio.inert=true;status.textContent='Working…';
  try{await action()}catch(e){status.textContent=e.message}
  finally{studio.inert=false;busy=false}
}
async function open(id){
  if(hasEdits()&&!confirm('Discard your unsaved edits and open another calendar?')){el('library').value=current?.id||'';return}
  const c=id?await api(id):null;templateSource=null;templateSourceId='';creatingCalendar=!id;drafts.clear();el('editDay').value='1';activeSection='recipientForm';display(c);if(c){el('calendarStart').hidden=true;el('openCalendarPanel').hidden=true;el('templateCalendarPanel').hidden=true}status.textContent='';
}
function showCalendarStart(panel=''){
  el('experienceEntry').hidden=true;
  el('backToCalendarOptions').hidden=true;
  el('calendarStart').hidden=Boolean(panel);
  el('openCalendarPanel').hidden=panel!=='open';
  el('templateCalendarPanel').hidden=panel!=='template';
  el('recipientForm').hidden=true;
  el('delivery').hidden=true;
  el('deleteCalendar').hidden=true;
  el('studioSections').hidden=true;
  el('stepProgress').hidden=true;
  el('templateDraftNotice').hidden=true;
}
el('startNewCalendar').onclick=()=>{showCalendarStart();work(async()=>{await open('');el('calendarStart').hidden=true})};
el('startOpenCalendar').onclick=()=>showCalendarStart('open');
el('startFromTemplate').onclick=()=>showCalendarStart('template');
document.querySelectorAll('.choiceBack').forEach(button=>button.onclick=()=>showCalendarStart());
el('templateLibrary').onchange=e=>{el('duplicateTemplate').disabled=!e.target.value};
el('duplicateTemplate').onclick=()=>work(async()=>{
  const sourceId=el('templateLibrary').value;
  if(!sourceId)throw Error('Choose a calendar to use as a template.');
  const source=await api(sourceId);
  templateSource=source;templateSourceId=sourceId;
  creatingCalendar=true;activeSection='recipientForm';drafts.clear();
  display(null);
  el('recipientEmail').value='';
  el('recipientName').value='';
  el('senderName').value='';
  el('dedication').value='';
  el('categories').value=formatInterests(source.interests||[]);
  el('calBg').value=source.background||defaultCalendarScene;
  calendarBaseline=JSON.stringify(values(calendarFields));
  showCalendarStart();el('calendarStart').hidden=true;
  el('studioSections').hidden=false;showSection('recipientForm');
  updatePreviewContext();previewArt();
  const templateName=el('templateLibrary').selectedOptions[0]?.textContent||'the selected calendar';
  el('templateDraftMessage').textContent='You’re creating a new calendar from “'+templateName+'”. Your changes will be saved as a separate calendar; the original stays unchanged.';
  el('templateDraftNotice').hidden=false;
  el('build').textContent='Save details and continue to windows';
  status.textContent='Add the recipient details, then save to create your new calendar.';
  el('recipientEmail').focus();
});
el('changeTemplate').onclick=()=>{
  if(hasEdits()&&!confirm('Discard the recipient details entered for this template and choose another?'))return;
  templateSource=null;templateSourceId='';
  showCalendarStart('template');
  el('templateLibrary').focus();
};
el('cancelTemplate').onclick=()=>{
  if(hasEdits()&&!confirm('Discard the recipient details entered for this template and return to the start?'))return;
  templateSource=null;templateSourceId='';
  showCalendarStart();
  requestAnimationFrame(()=>el('calendarStartTitle').focus());
};
el('library').onchange=e=>work(async()=>{
  try{await open(e.target.value)}catch(error){el('library').value=current?.id||'';throw error}
});
el('deleteCalendar').onclick=()=>{
  const selected=current;
  if(!selected||busy)return;
  if(!confirm('Delete the calendar for '+selected.email+' and its uploaded photos? Both shared links will stop working.'))return;
  work(async()=>{
    await api(selected.id,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:selected.version})});
    Array.from(el('library').options).find(option=>option.value===selected.id)?.remove();
    creatingCalendar=false;display(null);status.textContent='';showCalendarStart();
    requestAnimationFrame(()=>el('calendarStartTitle').focus());
  });
};
async function uploadCustomBackground(file){
  const source=URL.createObjectURL(file);
  try{
    const image=new Image();image.src=source;await image.decode();
    const scale=Math.min(1,2000/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const encoded=canvas.toDataURL('image/jpeg',.82).split(',')[1];
    if(encoded.length>3400000)throw Error('This image is too large. Choose a smaller image.');
    return api(current.id,post({backgroundPhoto:encoded,version:current.version}),undefined,{background:'1'});
  }finally{URL.revokeObjectURL(source)}
}
el('customBackgroundFile').onchange=event=>{
  const file=event.target.files?.[0];if(!file)return;
  clearCustomBackgroundOnSave=false;
  pendingBackgroundFile=file;
  if(pendingBackgroundUrl)URL.revokeObjectURL(pendingBackgroundUrl);
  pendingBackgroundUrl=URL.createObjectURL(file);
  previewArt();
  el('customBackgroundStatus').textContent=current?'Uploading your background…':'Your image will upload when you create the calendar.';
  if(current)work(async()=>{
    const saved=await uploadCustomBackground(file);
    pendingBackgroundFile=null;URL.revokeObjectURL(pendingBackgroundUrl);pendingBackgroundUrl='';
    display(saved);el('customBackgroundStatus').textContent='Your uploaded background is being used.';
  });
};
el('clearCustomBackground').onclick=()=>work(async()=>{
  if(!current)return;
  const saved=await api(current.id,post({clearCustomBackground:true,version:current.version}),undefined,{background:'1'});
  display(saved);status.textContent='Using the selected background scene.';
});
el('recipientForm').onsubmit=e=>{e.preventDefault();work(async()=>{
  status.textContent='Finding content and preparing the calendar…';
  const creating=!current;
  const shouldClearCustomBackground=clearCustomBackgroundOnSave&&Boolean(current?.customBackground);
  const data={recipientName:el('recipientName').value,senderName:el('senderName').value,dedication:el('dedication').value,email:el('recipientEmail').value,interests:parseInterests(el('categories').value),background:el('calBg').value,version:current?.version};
  const saved=templateSourceId?await api(templateSourceId,post(data),undefined,{clone:'1'}):await api(current?.id,post(data));
  if(creating){showSection('windowSection');requestAnimationFrame(()=>el('editDay').focus())}
  if(shouldClearCustomBackground&&saved.customBackground){
    try{
      const cleared=await api(saved.id,post({clearCustomBackground:true,version:saved.version}),undefined,{background:'1'});
      display(cleared);
      el('customBackgroundStatus').textContent='Using the selected background scene.';
    }catch{
      display(saved);
      clearCustomBackgroundOnSave=true;
      previewArt();
      throw Error('Calendar settings were saved, but the uploaded background could not be cleared. Save again to retry.');
    }
  }else display(saved);
  if(pendingBackgroundFile){
    el('customBackgroundStatus').textContent='Uploading your background…';
    const uploaded=await uploadCustomBackground(pendingBackgroundFile);
    pendingBackgroundFile=null;if(pendingBackgroundUrl)URL.revokeObjectURL(pendingBackgroundUrl);pendingBackgroundUrl='';
    display(uploaded);
  }
  status.textContent='Calendar saved. Your private invitation is ready.';
})};
el('editDay').onchange=door;
let options=[],selectedOption=null,resultsTopic='';
function clearChoices(){
  options=[];selectedOption=null;
  el('savedView').hidden=false;
  el('animationMode').setAttribute('aria-expanded','false');
  el('animationResults').hidden=true;
  el('animationChoices').replaceChildren();
  el('candidatePreview').hidden=true;
  el('candidatePreview').removeAttribute('src');
  el('saveAnimation').disabled=true;
}
function browseAnimations(){
  const topic=el('animationQuery').value.trim();
  clearChoices();
  el('animationResults').hidden=false;
  el('animationMode').setAttribute('aria-expanded','true');
  el('saveAnimation').hidden=true;
  if(!topic){el('animationFeedback').textContent='Enter a topic to search.';el('animationQuery').focus();return}
  el('animationFeedback').textContent='Searching…';
  work(async()=>{
    status.textContent='Finding animations…';
    let result;
    try{result=await api(current.id,post({browse:true,category:topic,version:current.version}),activeDay)}
    catch(error){el('animationFeedback').textContent=error.message;status.textContent='';return}
    resultsTopic=topic;
    options=result.options;
    el('animationMode').setAttribute('aria-expanded','true');
    el('animationResults').hidden=false;
    el('animationFeedback').textContent=options.length?'Choose an animation for “'+topic+'”.':'No matches for “'+topic+'”. Try another topic.';
    el('saveAnimation').hidden=!options.length;
    el('animationChoices').replaceChildren(...options.map((option,index)=>{
      const label=document.createElement('label');
      const radio=document.createElement('input');
      radio.type='radio';radio.name='animationChoice';
      radio.setAttribute('aria-label',(index+1)+'. '+(option.media.title||topic));
      const img=new Image();img.alt='';img.loading='lazy';img.src=mediaUrl(option.media,true);
      radio.onchange=()=>{
        selectedOption=option;
        el('savedView').hidden=true;
        el('candidatePreview').src=mediaUrl(option.media);
        el('candidatePreview').hidden=false;
        el('saveAnimation').disabled=false;
        el('animationFeedback').textContent='Previewing selected animation.';
        label.scrollIntoView({block:'nearest',inline:'nearest'});
      };
      label.append(radio,img);return label;
    }));
    status.textContent='';
  });
}
function saveWindow(selection){
  return work(async()=>{
    const door=current.doors[activeDay-1];
    const category=selection?resultsTopic:door.category;
    const data={note:selection?door.note:el('dayNote').value,category,background:door.background,selection,version:current.version};
    const pendingCalendar=calendarChanged()?values(calendarFields):null;
    const saved=await api(current.id,post(data),activeDay);
    if(selection)updatePhotoTile(activeDay,mediaUrl(saved.doors[activeDay-1].media));
    else drafts.delete(activeDay);
    display(saved);
    if(pendingCalendar){applyValues(calendarFields,pendingCalendar);previewArt()}
    status.textContent=selection?'Selected animation saved to this window.':'Personal note saved.';
  });
}
el('doorForm').onsubmit=e=>{e.preventDefault();saveWindow(null)};
el('saveAnimation').onclick=()=>{if(selectedOption)saveWindow(selectedOption)};
el('copyInvite').onclick=async()=>{try{await navigator.clipboard.writeText(el('inviteUrl').value);status.textContent='Invitation copied.'}catch{el('inviteUrl').select();status.textContent='Copy the selected invitation.'}};
el('recipientPhoto').onchange=e=>{const file=e.target.files[0];if(!file)return;clearChoices();++photoRequest;showPhoto(file);el('recipientFilename').textContent='Uploading '+file.name+'…';work(async()=>{
  const src=URL.createObjectURL(file);
  try{
    const animated=['image/gif','image/webp'].includes(file.type);
    let uploadData,previewImage,img;
    if(animated){
      const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file)});
      uploadData=String(dataUrl).split(',')[1];img=new Image();previewImage=img;img.src=src;await img.decode();
    }else{
      const img=new Image();img.src=src;await img.decode();const scale=Math.min(1,1600/Math.max(img.width,img.height));
      const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(img.width*scale));cv.height=Math.max(1,Math.round(img.height*scale));cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
      uploadData=cv.toDataURL('image/jpeg',.83).split(',')[1];previewImage=cv;
    }
    const result=await api(current.id,post({photo:uploadData,photoType:animated?file.type:'image/jpeg',version:current.version}),activeDay);
    if(result.version)current.version=result.version;
    current.doors[activeDay-1].preferAnimation=false;
    const thumb=document.createElement('canvas');thumb.width=160;thumb.height=Math.max(1,Math.round(160*previewImage.height/previewImage.width));if(thumb.height>160){thumb.width=Math.max(1,Math.round(160*previewImage.width/previewImage.height));thumb.height=160}
    thumb.getContext('2d').drawImage(previewImage,0,0,thumb.width,thumb.height);
    updatePhotoTile(activeDay,thumb.toDataURL('image/jpeg',.8));
    el('recipientFilename').textContent='Saved: '+file.name;status.textContent='';
  }catch(error){await loadPhoto(current.id,activeDay);el('recipientFilename').textContent='Upload failed. Choose the photo again to retry.';throw error}finally{URL.revokeObjectURL(src);el('recipientPhoto').value=''}
})};
api().then(async data=>{
  studio.hidden=false;
  el('calBg').replaceChildren(...Object.entries(data.backgroundGroups).map(([label,scenes])=>{
    const group=document.createElement('optgroup');group.label=label;
    group.append(...scenes.map(scene=>new Option(scene,scene)));return group;
  }));
  for(let i=1;i<=25;i++)el('editDay').add(new Option(i+' December',String(i)));
  for(const c of data.calendars){const label=(c.email||'Untitled calendar')+' · '+c.id.slice(-6);el('library').add(new Option(label,c.id));el('templateLibrary').add(new Option(label,c.id));}
  const edit=params.get('edit');
  if(edit && data.calendars.some(c=>c.id===edit))await open(edit);else{display(null);showCalendarStart();}
}).catch(e=>{studio.hidden=false;status.textContent=e.message});
})();
