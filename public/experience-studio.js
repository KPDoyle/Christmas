/* Shared creator experience editor; all changes are owner-authenticated. */
(() => {
  const $=(id)=>document.getElementById(id);
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
  const button=(text,fn,cls)=>{const b=make('button',text,cls);b.type='button';b.onclick=fn;return b};
  let model,kind,saveCallback,dialog,activeTab='presentation',selectedDay=1,recording,stream,recordTimer,recordFile,mediaUrl;
  let hasPending=()=>false,pageOnly=false;
  const inlineDrafts=new Map();
  const noun=()=>kind==='book'?'page':'window';
  const nounPlural=()=>noun()+'s';
  const capital=()=>noun()[0].toUpperCase()+noun().slice(1);
  const defaultSettings={envelope:false,palette:'navy',music:'off',weather:'original',signature:'',replyEmail:'',occasionDate:'',trackViews:false};
  const activityNames={none:'No activity',quiz:'Personal quiz',memory:'Memory matching',jigsaw:'Picture puzzle',hunt:'Hidden stars'};
  const settings=()=>({...defaultSettings,...model.experience?.settings});
  function encodeFile(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error('The file could not be read.'));r.onload=()=>resolve(String(r.result).split(',')[1]);r.readAsDataURL(file)})}
  function status(message,error=false){const n=$('postExpStatus');n.textContent=message;n.dataset.error=error?'true':'false'}
  async function request(query,body){
    const qs=new URLSearchParams({id:model.id,...query});
    const response=await fetch('/api/recipients?'+qs,{method:body?'POST':'GET',headers:{Authorization:'Bearer session',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify({...body,version:model.version}):undefined,cache:'no-store'});
    if(!response.ok)throw Error((await response.text()).slice(0,240)||'Could not save. Please try again.');
    return response.json();
  }
  async function commit(query,body,message){
    if(dialog.dataset.busy==='true')return false;dialog.dataset.busy='true';const controls=[...dialog.querySelectorAll('button,input,textarea,select')].map(n=>[n,n.disabled]);controls.forEach(([n])=>n.disabled=true);status('Saving…');
    try{const result=await request(query,body);model={...result,filled:result.filled||model.filled};saveCallback(model);status(message);return true}
    catch(error){status(error.message,true);return false}
    finally{dialog.dataset.busy='false';controls.forEach(([n,disabled])=>n.disabled=disabled)}
  }
  function allowLeave(){return !hasPending()||confirm('Discard unsaved changes on this '+noun()+'? Select Cancel to return and save them.')}
  function close(){if(dialog.dataset.busy==='true'||!allowLeave())return;hasPending=()=>false;stopRecording();if(mediaUrl)URL.revokeObjectURL(mediaUrl);mediaUrl='';recordFile=null;dialog.close()}
  function stopRecording(){clearTimeout(recordTimer);if(recording?.state==='recording')recording.stop();if(stream)stream.getTracks().forEach(t=>t.stop());stream=null}
  function selectTab(tab,force=false){
    if(!force&&(activeTab===tab||!allowLeave()))return;hasPending=()=>false;
    stopRecording();recordFile=null;if(mediaUrl)URL.revokeObjectURL(mediaUrl);mediaUrl='';activeTab=tab;
    for(const b of dialog.querySelectorAll('[data-exp-tab]')){b.hidden=pageOnly&&b.dataset.expTab!=='recordings';b.setAttribute('aria-selected',String(b.dataset.expTab===tab))}
    for(const pane of dialog.querySelectorAll('[data-exp-pane]'))pane.hidden=pane.dataset.expPane!==tab;
    status('');
    if(tab==='presentation')renderSettings();
    if(tab==='activities')renderActivity();
    if(tab==='recordings')renderMedia();
    if(tab==='import')renderImport();
    if(tab==='delivery')renderDelivery();
  }
  function makeDialog(){
    dialog=make('dialog',null,'post-exp-dialog');dialog.id='postExperienceStudio';dialog.setAttribute('aria-labelledby','postExpHeading');
    // This markup is static; recipient data is assigned through textContent/value.
    dialog.innerHTML='<div class="post-exp-head"><div><p class="post-exp-eyebrow">POST STUDIO</p><h2 id="postExpHeading">Experience Studio</h2><p id="postExpFor"></p></div><button type="button" class="post-exp-x" aria-label="Close experience studio">×</button></div><div class="post-exp-tabs" role="tablist" aria-label="Experience tools"></div><div class="post-exp-content"></div><p id="postExpStatus" role="status" aria-live="polite"></p>';
    dialog.querySelector('.post-exp-x').onclick=close;
    dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
    for(const [tab,label] of [['presentation','Presentation'],['activities','Activities'],['recordings','Voice & video'],['import','Import / export'],['delivery','Delivery & reminders']]){
      const b=button(label,()=>selectTab(tab));b.dataset.expTab=tab;b.setAttribute('role','tab');b.setAttribute('aria-controls','post-exp-'+tab);dialog.querySelector('.post-exp-tabs').append(b);
      const pane=make('section');pane.id='post-exp-'+tab;pane.dataset.expPane=tab;pane.setAttribute('role','tabpanel');dialog.querySelector('.post-exp-content').append(pane);
    }
    document.body.append(dialog);
  }
  function label(parent,name,control,help){const l=make('label');l.append(make('span',name),control);if(help)l.append(make('small',help));parent.append(l);return control}
  function input(type,value='',max){const n=make('input');n.type=type;n.value=value;if(max)n.maxLength=max;return n}
  function options(pairs,value){const n=make('select');for(const [v,t] of pairs)n.add(new Option(t,v));n.value=value;return n}
  function textarea(value='',max=0,rows=3){const n=make('textarea');n.value=value;n.rows=rows;if(max)n.maxLength=max;return n}
  function checkbox(parent,text,value){const l=make('label',null,'post-exp-check');const n=input('checkbox');n.checked=!!value;l.append(n,make('span',text));parent.append(l);return n}
  function box(p,title,description){p.replaceChildren(make('h3',title),make('p',description,'post-exp-intro'));const g=make('div',null,'post-exp-fields');p.append(g);return g}
  function renderSettings(){
    const p=$('post-exp-presentation'),s=settings(),g=box(p,'Set the scene','Choose how your recipient opens their gift and which atmospheric details they experience. Sound always starts only when they press play.');
    const envelope=checkbox(g,'Open with an animated envelope and wax seal',s.envelope);
    const palette=label(g,'Envelope colour',options([['navy','Midnight blue'],['cranberry','Cranberry red'],['forest','Forest green'],['ivory','Cream & gold']],s.palette));
    const music=label(g,'Original instrumental ambience',options([['off','None'],['winter','Winter bells'],['garden','Garden piano'],['evening','Evening calm']],s.music));
    const weather=label(g,'Animated atmosphere',options([['original','Keep original theme'],['snow','Falling snow'],['blossom','Drifting petals'],['fireflies','Fireflies'],['still','Still scenery']],s.weather));
    const signature=label(g,'Signature',input('text',s.signature,80),'Shown on the envelope (when enabled) and in the gift controls.');
    p.append(button('Save presentation',()=>commit({experience:'1'},{settings:{envelope:envelope.checked,palette:palette.value,music:music.value,weather:weather.value,signature:signature.value}},'Presentation saved. Open Preview & share to see it.'),'post-exp-primary'));
  }
  function coverage(p,section){
    const count=model.doors.length,saved=Object.keys(model.experience?.[section]||{}).filter(d=>Number(d)>=1&&Number(d)<=count).length;
    const panel=make('div',null,'post-exp-coverage');
    const label=section==='activities'?'Activities':'Recordings';
    panel.append(make('p',label+': '+saved+' of '+count+' '+nounPlural()+' configured'));
    const progress=make('progress');progress.max=count;progress.value=saved;progress.setAttribute('aria-label',label+' coverage');panel.append(progress);p.append(panel);
  }
  function daySelector(p){
    if(pageOnly){p.append(make('p',capital()+' '+selectedDay+' · Editing this '+noun()+' only','post-exp-intro'));return}
    const row=make('div',null,'post-exp-day'),select=options(model.doors.map((d,i)=>{
      const a=model.experience?.activities?.[i+1],m=model.experience?.media?.[i+1];return [String(i+1),capital()+' '+(i+1)+' · '+(a?activityNames[a.type]:'No activity')+(m?' · Recording':'')];
    }),String(selectedDay));
    label(row,'Choose '+(kind==='book'?'a page':'a window'),select);select.onchange=()=>{
      if(!allowLeave()){select.value=String(selectedDay);return}
      hasPending=()=>false;selectedDay=Number(select.value);status('');activeTab==='activities'?renderActivity():renderMedia();
    };p.append(row);
  }
  function scopePicker(g,what){
    if(pageOnly)return {value:'one'};
    const article=what==='activity'?'an':'a',plural=what==='activity'?'activities':'recordings';
    return label(g,'Apply '+what+' to',options([['one','This '+noun()+' only'],['missing','All '+nounPlural()+' without '+article+' '+what],['all','Every '+noun()+' (replace existing '+plural+')']],'one'));
  }
  function daysFor(scope,section){
    const days=model.doors.map((_,i)=>i+1);return scope==='all'?days:scope==='missing'?days.filter(d=>!model.experience?.[section]?.[d]):[selectedDay];
  }
  function activityFields(g,existing,pageNoun,onChange=()=>{}){
    const type=label(g,'Activity type',options(Object.entries(activityNames),existing.type));
    const details=make('div',null,'post-exp-fields');g.append(details);
    let q,answers,correct,explanation,theme;
    function showFields(){details.replaceChildren();theme=null;
      if(type.value==='quiz'){
        const a=existing.type==='quiz'?existing:{};
        q=label(details,'Question',input('text',a.question||'',180));
        answers=[0,1,2].map(i=>label(details,'Answer '+(i+1),input('text',a.choices?.[i]||'',100)));
        correct=label(details,'Correct answer',options([['0','Answer 1'],['1','Answer 2'],['2','Answer 3']],String(a.answer??0)));
        explanation=label(details,'Interesting detail after answering',textarea(a.explanation||'',240,2));
      }else if(type.value==='memory'||type.value==='hunt'){
        theme=label(details,'Theme',options([['animals','Animals'],['christmas','Christmas'],['garden','Garden'],['travel','Travel']],existing.theme||'animals'));
      }else if(type.value==='jigsaw')details.append(make('p','Each '+pageNoun+'’s own picture becomes a nine-piece swap puzzle.','post-exp-intro'));
    }
    function readActivity(){return type.value==='none'?null:type.value==='quiz'?{type:'quiz',question:q.value,choices:answers.map(x=>x.value),answer:Number(correct.value),explanation:explanation.value}:{type:type.value,theme:theme?.value||'animals'}}
    type.onchange=()=>{showFields();onChange(readActivity())};details.addEventListener('input',()=>onChange(readActivity()));details.addEventListener('change',()=>onChange(readActivity()));showFields();
    return {readActivity,getTheme:()=>theme?.value||'animals'};
  }
  function renderActivity(){
    const p=$('post-exp-activities');p.replaceChildren(make('h3','Make every '+noun()+' interactive'),make('p','Choose an activity for an individual '+noun()+', or apply it across the entire '+kind+'. Pictures and notes stay as they are.','post-exp-intro'));coverage(p,'activities');daySelector(p);
    const g=make('div',null,'post-exp-fields');p.append(g);
    const existing=model.experience?.activities?.[selectedDay]||{type:'none'};
    const {readActivity,getTheme}=activityFields(g,existing,noun());const original=JSON.stringify(readActivity());
    hasPending=()=>JSON.stringify(readActivity())!==original;
    const scope=scopePicker(g,'activity'),actions=make('div',null,'post-exp-actions');
    const save=button('Save on '+capital()+' '+selectedDay,async()=>{
      const days=daysFor(scope.value,'activities'),a=readActivity();
      if(!days.length){status('Every '+noun()+' already has an activity. Choose a single '+noun()+' or replace existing activities.',true);return}
      if(scope.value==='all'&&days.some(d=>model.experience?.activities?.[d])&&!confirm((a?'Replace':'Remove')+' existing activities on every '+noun()+'?'))return;
      if(scope.value==='missing'&&!a){status('Choose an activity to fill unconfigured '+nounPlural()+'.',true);return}
      if(await commit({experience:'1'},{activities:Object.fromEntries(days.map(d=>[d,a]))},'Activity saved on '+days.length+' '+(days.length===1?noun():nounPlural())+'.'))renderActivity();
    },'post-exp-primary');
    scope.onchange=()=>{save.textContent=scope.value==='one'?'Save on '+capital()+' '+selectedDay:scope.value==='all'?'Apply to all '+model.doors.length+' '+nounPlural():'Fill '+daysFor('missing','activities').length+' remaining '+nounPlural()};
    actions.append(save);if(!pageOnly)actions.append(button('Add a mix to all empty '+nounPlural(),async()=>{
      const days=daysFor('missing','activities');if(!days.length){status('Every '+noun()+' already has an activity.');return}
      if(!allowLeave())return;
      const types=['memory','jigsaw','hunt'],mix=Object.fromEntries(days.map(d=>[d,{type:types[(d-1)%types.length],theme:getTheme()}]));
      if(await commit({experience:'1'},{activities:mix},'A mix of activities saved on '+days.length+' '+nounPlural()+'.'))renderActivity();
    }));
    p.append(actions);
  }
  function renderMedia(){
    stopRecording();recordFile=null;if(mediaUrl)URL.revokeObjectURL(mediaUrl);mediaUrl='';
    const p=$('post-exp-recordings');p.replaceChildren(make('h3','A little more personal'),make('p','Attach a short voice greeting or video. It is shared privately using the existing recipient link, not published to a public gallery.','post-exp-intro'));coverage(p,'media');daySelector(p);
    const g=make('div',null,'post-exp-fields');p.append(g);
    const saved=model.experience?.media?.[selectedDay],title=label(g,'Recording title',input('text',saved?.label||'',100));
    const file=label(g,'Choose an audio or video file',input('file'), 'MP3, M4A, WAV, OGG, WebM or MP4, up to 2.5 MB. Short clips work best.');file.accept='audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/ogg,audio/webm,video/mp4,video/webm,.m4a,.mp3,.wav,.ogg,.webm,.mp4';
    const preview=make('div');g.append(preview);const rstatus=make('p',saved?'Saved: '+saved.label:'No personal recording saved.','post-exp-intro');g.append(rstatus);
    function choose(f){recordFile=f;if(mediaUrl)URL.revokeObjectURL(mediaUrl);preview.replaceChildren();if(!f)return;if(f.size>2500000){rstatus.textContent='This file is larger than 2.5 MB. Choose a shorter recording.';recordFile=null;return}mediaUrl=URL.createObjectURL(f);const player=make(f.type.startsWith('video/')?'video':'audio');player.controls=true;player.preload='metadata';player.src=mediaUrl;preview.append(player);rstatus.textContent='Ready to upload: '+(f.size/1024).toFixed(0)+' KB'}
    file.onchange=()=>choose(file.files[0]);
    const rec=button('Record voice message',async()=>{
      if(recording?.state==='recording'){stopRecording();return}
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){rstatus.textContent='Recording is unavailable on this browser. You can upload an audio file instead.';return}
      try{
        const captureDay=selectedDay,captureGift=model.id;
        stream=await navigator.mediaDevices.getUserMedia({audio:true});
        if(!dialog.open||activeTab!=='recordings'||selectedDay!==captureDay||model.id!==captureGift){stream.getTracks().forEach(t=>t.stop());stream=null;return}
        const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
        recording=new MediaRecorder(stream,mime?{mimeType:mime,audioBitsPerSecond:64000}:undefined);
        const chunks=[];recording.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
        recording.onstop=()=>{const type=(recording.mimeType||mime||'audio/webm').split(';')[0];if(dialog.open&&activeTab==='recordings'&&selectedDay===captureDay&&model.id===captureGift&&rec.isConnected)choose(new File(chunks,'voice-message',{type}));rec.textContent='Record voice message';if(stream)stream.getTracks().forEach(t=>t.stop());stream=null};
        recording.start();rec.textContent='Stop recording';rstatus.textContent='Recording… up to 45 seconds.';recordTimer=setTimeout(stopRecording,45000);
      }catch{rstatus.textContent='Microphone access was not available. You can upload a recording instead.'}
    });g.append(rec);
    const scope=scopePicker(g,'recording'),actions=make('div',null,'post-exp-actions');
    hasPending=()=>Boolean(recordFile||recording?.state==='recording');
    actions.append(button('Save recording',async()=>{
      if(!recordFile){status('Choose or record a short clip first.',true);return}
      const days=daysFor(scope.value,'media');if(!days.length){status('All '+nounPlural()+' already have recordings.',true);return}
      if(scope.value==='all'&&days.some(d=>model.experience?.media?.[d])&&!confirm('Replace the existing recordings on every '+noun()+'?'))return;
      const ext=recordFile.name.split('.').pop().toLowerCase();const map={mp3:'audio/mpeg',m4a:'audio/mp4',wav:'audio/wav',ogg:'audio/ogg',mp4:'video/mp4',webm:'video/webm'};const raw=recordFile.type.split(';')[0];const mime=({'audio/x-m4a':'audio/mp4','audio/wave':'audio/wav','audio/vnd.wave':'audio/wav'})[raw]||raw||map[ext]||'';try{const data=await encodeFile(recordFile);if(await commit({experienceMedia:'1',day:selectedDay},{data,mime,label:title.value,scope:scope.value},'Recording saved on '+days.length+' '+(days.length===1?noun():nounPlural())+'.'))renderMedia()}catch(e){status(e.message,true)}
    },'post-exp-primary'));
    if(saved)actions.append(button('Remove recording',async()=>{if(!confirm('Remove the recording from this '+noun()+'?'))return;if(await commit({experienceMedia:'1',day:selectedDay},{remove:true},'Recording removed.'))renderMedia()}));
    p.append(actions);
  }
  function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=make('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
  function renderImport(){
    const p=$('post-exp-import'),g=box(p,'Use your own creative assistant','Import notes, game questions and presentation settings from ChatGPT or another creator. Existing images and recordings remain untouched. Review the package before applying it.');
    const n=model.doors.length,example={settings:{envelope:true,palette:'navy',weather:'snow',music:'winter'},notes:{'1':'Your personal note here'},activities:{'1':{type:'quiz',question:'Which of these is a fox?',choices:['A fox','An otter','A hedgehog'],answer:0,explanation:'Foxes are wonderful woodland animals.'}}};
    const prompt='Create an original, personalised '+kind+' with '+n+' '+(kind==='book'?'pages':'windows')+'. Return ONLY valid JSON in this format: '+JSON.stringify(example)+'. Notes must be at most 320 characters each, page/window numbers from 1 to '+n+'. Activities are optional: quiz (3 choices, answer 0–2, explanation), memory, jigsaw or hunt. Settings: envelope true/false, palette navy/cranberry/forest/ivory, weather original/snow/blossom/fireflies/still, music off/winter/garden/evening. Use no private contact information.';
    const actions=make('div',null,'post-exp-actions');actions.append(button('Copy prompt for ChatGPT',async()=>{try{await navigator.clipboard.writeText(prompt);status('Prompt copied. Paste it into ChatGPT with your creative brief.')}catch{status('Copy the following prompt manually: '+prompt)}}),button('Download current creative package',()=>{const {signature,replyEmail,occasionDate,trackViews,...safe}=settings();download(kind+'-creative-package.json',JSON.stringify({settings:safe,notes:Object.fromEntries(model.doors.map((d,i)=>[String(i+1),d.note||''])),activities:model.experience?.activities||{}},null,2),'application/json')}));g.append(actions);
    const raw=label(g,'Paste a JSON creative package',textarea('',0,8));raw.placeholder=JSON.stringify(example,null,2);
    const preview=make('div',null,'post-exp-summary');g.append(preview);let parsed=null;
    const apply=button('Apply reviewed package',async()=>{if(!parsed)return;if(await commit({experience:'1'},parsed,'Creative package applied. Artwork and recordings retained.')){parsed=null;apply.disabled=true;preview.textContent='Saved successfully.'}},'post-exp-primary');apply.disabled=true;
    raw.oninput=()=>{parsed=null;apply.disabled=true;preview.textContent=''};
    g.append(button('Review package',()=>{
      try{if(raw.value.length>80000)throw Error('Package is too large.');let value=JSON.parse(raw.value.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));
        if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Use a JSON object.');if(!value.settings&&!value.notes&&!value.activities)throw Error('Include at least settings, notes or activities.');
        for(const section of ['notes','activities'])if(value[section]){if(typeof value[section]!=='object'||Array.isArray(value[section]))throw Error('Use numbered '+section+'.');for(const key of Object.keys(value[section]))if(!/^\d+$/.test(key)||Number(key)<1||Number(key)>n)throw Error('Page/window '+key+' does not exist.')}
        const safe={};if(value.settings){const allowed=['envelope','palette','music','weather','signature'];safe.settings=Object.fromEntries(Object.entries(value.settings).filter(([k])=>allowed.includes(k)));}
        if(value.notes)safe.notes=value.notes;if(value.activities)safe.activities=value.activities;
        parsed=safe;preview.replaceChildren(make('strong','Review before applying'),make('p',Object.keys(safe.notes||{}).length+' note(s), '+Object.keys(safe.activities||{}).length+' activity change(s), '+Object.keys(safe.settings||{}).length+' presentation setting(s).'));
        for(const [k,v] of Object.entries(safe.notes||{}).slice(0,25))preview.append(make('p',(kind==='book'?'Page ':'Window ')+k+': '+String(v).slice(0,320)));
        for(const [k,v] of Object.entries(safe.activities||{}).slice(0,25))preview.append(make('p',(kind==='book'?'Page ':'Window ')+k+' activity: '+(v?.type||'remove')+(v?.question?' — '+v.question:'')));
        apply.disabled=false;status('');
      }catch(e){parsed=null;apply.disabled=true;status(e.message,true)}
    }),apply);
  }
  function renderDelivery(){
    const p=$('post-exp-delivery'),s=settings(),g=box(p,'Keep in touch','Set an occasion reminder and let the recipient send a thank-you. Calendar reminders are exported to your own calendar; emails are not sent automatically.');
    const date=label(g,'Occasion date',input('date',s.occasionDate));
    const reply=label(g,'Optional reply-to email',input('email',s.replyEmail,254),'Only provide an address you are happy to share with the recipient.');
    const track=checkbox(g,'Let the recipient confirm that the gift has been viewed',s.trackViews);
    const receipt=make('p','Checking viewing status…','post-exp-intro');g.append(receipt);
    request({experienceStatus:'1'}).then(r=>{receipt.textContent=r.viewedAt?'Recipient confirmed opening: '+new Date(r.viewedAt).toLocaleString():'No recipient confirmation yet.'}).catch(()=>{receipt.textContent='Viewing status unavailable.'});
    g.append(button('Add reminder to my calendar',()=>{
      if(!date.value){status('Choose an occasion date first.',true);return}
      const day=date.value.replace(/-/g,''),esc=v=>String(v||'').replace(/\\/g,'\\\\').replace(/[\r\n]+/g,' ').replace(/;/g,'\\;').replace(/,/g,'\\,');
      const title=esc('Send '+kind+' to '+(model.recipientName||'recipient'));
      const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
      const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Post Studio//Gift Reminder//EN','BEGIN:VEVENT','UID:'+model.id+'-'+day+'@post.studio','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+day,'SUMMARY:'+title,'DESCRIPTION:Open your studio and send the saved private invitation.','BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:Your gift occasion is tomorrow.','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n');
      download('gift-reminder.ics',body,'text/calendar');status('Reminder downloaded. Open it in your calendar to add the event.');
    }));
    p.append(button('Save delivery preferences',()=>commit({experience:'1'},{settings:{occasionDate:date.value,replyEmail:reply.value,trackViews:track.checked}},'Delivery preferences saved.'),'post-exp-primary'));
  }
  // Embedded page editor: independent of book/note draft state and uses the same validation/schema.
  function mountPage({container,gift,product,day,save,source,headers,onRecordings,message='' }){
    if(!container||!gift?.id)return;
    // Inline quiz inputs sit inside the note form; Enter must not submit the note.
    container.onkeydown=event=>{if(event.key==='Enter'&&event.target.tagName==='INPUT'){event.preventDefault()}};
    const pageNoun=product==='book'?'page':'window',title=pageNoun[0].toUpperCase()+pageNoun.slice(1),key=gift.id+':'+day;
    const saved=gift.experience?.activities?.[day]||null,recording=gift.experience?.media?.[day];
    const existing=inlineDrafts.has(key)?inlineDrafts.get(key):saved;
    const fields=make('div',null,'post-exp-inline-fields'),actions=make('div',null,'post-exp-actions');
    const feedback=make('p',message||((saved?activityNames[saved.type]+' saved':'No activity saved')+(recording?' · Recording saved':'')),'post-exp-inline-status');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
    const preview=button('Try activity',()=>{const activity=readActivity();if(!activity)return;
      if(activity.type==='quiz'&&(!activity.question.trim()||activity.choices.some(v=>!v.trim())||new Set(activity.choices.map(v=>v.trim())).size!==3)){feedback.textContent='Enter a question and three different answers to try your quiz.';return}
      PostExperience.previewActivity(activity,source);
    });
    function update(a){
      if(JSON.stringify(a)===JSON.stringify(saved))inlineDrafts.delete(key);else inlineDrafts.set(key,a);preview.disabled=!a;feedback.textContent=inlineDrafts.has(key)?'Unsaved activity — select Save activity on '+title+' '+day+'.':(saved?activityNames[saved.type]+' saved':'No activity saved');
    }
    const {readActivity}=activityFields(fields,existing||{type:'none'},pageNoun,update);
    preview.disabled=!readActivity();
    if(inlineDrafts.has(key))feedback.textContent='Unsaved activity — select Save activity on '+title+' '+day+'.';
    const saveButton=button('Save activity on '+title+' '+day,async()=>{
      const a=readActivity();feedback.textContent='Saving activity…';
      const controls=[...container.querySelectorAll('button,input,textarea,select')].map(n=>[n,n.disabled]);controls.forEach(([n])=>n.disabled=true);
      try{
        const updated=await save(a);if(!updated)return;
        inlineDrafts.delete(key);
        mountPage({container,gift:updated,product,day,save,source,headers,onRecordings,message:a?'Activity saved on '+title+' '+day+'.':'Activity removed from '+title+' '+day+'.'});
      }catch(error){feedback.textContent=error.message||'Could not save the activity. Please try again.'}
      finally{controls.forEach(([n,disabled])=>n.disabled=disabled)}
    },'post-exp-inline-save');
    actions.append(saveButton,preview,button('Voice & video',onRecordings));
    container.replaceChildren(make('h3',title+' '+day+' experience'),fields,actions,feedback);
    if(recording){
      const playback=make('div',null,'post-exp-inline-recording');
      PostExperience.mount(playback,day,source,{media:{[day]:recording},activities:{}},{headers,id:gift.id});
      container.append(playback);
    }
  }
  window.PostExperienceStudio={
    mountPage,
    firstDraft(id){if(!id)return null;const prefix=id+':';return [...inlineDrafts.keys()].filter(k=>k.startsWith(prefix)).map(k=>Number(k.slice(prefix.length))).sort((a,b)=>a-b)[0]||null},
    discardDrafts(id){for(const k of inlineDrafts.keys())if(k.startsWith(id+':'))inlineDrafts.delete(k)},
    open({gift,product,day=1,onSaved,tab='activities',onlyPage=false}){if(!gift?.id)return;model=gift;kind=product;pageOnly=onlyPage;selectedDay=Math.max(1,Math.min(gift.doors.length,Number(day)||1));saveCallback=onSaved;if(!dialog)makeDialog();$('postExpFor').textContent=(gift.recipientName?'For '+gift.recipientName:'Saved '+kind)+' · '+gift.doors.length+(kind==='book'?' pages':' windows');dialog.showModal();selectTab(tab,true);dialog.scrollTop=0},
  };
})();
