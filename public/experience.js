/* Original shared recipient experience engine. No third-party runtime or tracking. */
(() => {
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
  const button=(text,fn,cls)=>{const b=make('button',text,cls);b.type='button';b.onclick=fn;return b};
  const themeSymbols={animals:['🦊','🐈','🐕','🦡','🦉','🐿️'],christmas:['🎄','🔔','🎁','🕯️','🦌','⛄'],garden:['🌷','🦋','🐝','🌻','🐞','🌿'],travel:['✈️','🚂','🏔️','⛵','🧳','🗺️']};
  let payload=null,opts={},toolbar,weatherLayer,gameDialog,mediaObjectUrl='',audioContext,audioTimer,step=0,viewConfirmed=false,setupKey='';
  const shuffle=values=>{const a=[...values];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  const names={quiz:'Answer a little quiz',memory:'Play memory matching',jigsaw:'Solve the picture puzzle',hunt:'Find the hidden stars'};
  const sampleActivity=(day)=>[ {type:'quiz',question:'Which woodland animal has black-and-white stripes on its face?',choices:['A fox','A badger','A squirrel'],answer:1,explanation:'A badger’s striking facial markings make it easy to recognise.'},{type:'memory',theme:'animals'},{type:'jigsaw',theme:'animals'},{type:'hunt',theme:'christmas'} ][(day-1)%4];
  function stopSound(){
    clearInterval(audioTimer);audioTimer=0;
    if(audioContext&&audioContext.state!=='closed')audioContext.suspend().catch(()=>{});
    toolbar?.querySelector('.post-exp-sound')?.setAttribute('aria-pressed','false');
    const b=toolbar?.querySelector('.post-exp-sound');if(b)b.textContent='♪ Play music';
  }
  function note(hz,time,gain=.055,duration=1.75){
    if(!audioContext)return;const ctx=audioContext,o=ctx.createOscillator(),g=ctx.createGain();
    o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(0,time);g.gain.linearRampToValueAtTime(gain,time+.08);g.gain.exponentialRampToValueAtTime(.0001,time+duration);o.connect(g).connect(ctx.destination);o.start(time);o.stop(time+duration+.02);
  }
  async function toggleMusic(b,mode){
    if(audioTimer){stopSound();return}
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC){b.textContent='Music unavailable';return}
    try{
      if(!audioContext||audioContext.state==='closed')audioContext=new AC();await audioContext.resume();
      // Original, gentle arpeggiated motifs with no copyrighted recordings.
      const scale=mode==='winter'?[523.25,659.25,783.99,659.25,587.33,698.46,880,698.46]:mode==='garden'?[392,493.88,587.33,659.25,523.25,440,493.88,349.23]:[261.63,392,440,329.63,293.66,349.23,523.25,392];
      step=0;const tick=()=>{if(!audioContext||audioContext.state!=='running')return;const time=audioContext.currentTime+.03,hz=scale[step%scale.length];note(hz,time,.04,1.8);if(step%4===0)note(hz/2,time,.025,2.6);step++};
      tick();audioTimer=setInterval(tick,mode==='evening'?950:720);b.textContent='Ⅱ Pause music';b.setAttribute('aria-pressed','true');
    }catch{b.textContent='Music unavailable'}
  }
  window.addEventListener('pagehide',stopSound);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSound()});
  function applyWeather(mode){
    weatherLayer?.remove();weatherLayer=null;document.body.classList.remove('post-weather-still','post-weather-custom');
    if(mode==='original'||!mode)return;
    document.body.classList.add(mode==='still'?'post-weather-still':'post-weather-custom');
    if(mode==='still'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    weatherLayer=make('div',null,'post-exp-weather post-exp-weather-'+mode);weatherLayer.setAttribute('aria-hidden','true');
    for(let i=0;i<(mode==='snow'?46:26);i++){
      const dot=make('span',mode==='blossom'?'✿':null);dot.style.setProperty('--x',((i*37.19)%100)+'%');dot.style.setProperty('--delay',(-i*.67)+'s');dot.style.setProperty('--speed',(7+(i%9)*1.3)+'s');dot.style.setProperty('--size',(3+(i%4)*2)+'px');dot.style.setProperty('--y',((i*18.3)%100)+'%');weatherLayer.append(dot)
    }
    document.body.append(weatherLayer);
  }
  async function confirmViewed(b){
    if(viewConfirmed||opts.demo||opts.preview)return;
    try{
      const r=await fetch('/api/recipients?experienceViewed=1',{method:'POST',headers:opts.headers,cache:'no-store'});
      if(!r.ok)throw Error();viewConfirmed=true;if(b){b.textContent='Opening confirmed';b.disabled=true}
    }catch{if(b)b.textContent='Retry opening confirmation'}
  }
  function envelope(s,recipientName,senderName){
    const modal=make('dialog',null,'post-exp-envelope');modal.setAttribute('aria-label','Open your personal gift');modal.dataset.palette=s.palette||'navy';
    const area=make('div',null,'post-exp-envelope-area'),e=button('',open,'post-exp-envelope-card');
    e.setAttribute('aria-label','Break the wax seal and open your gift');
    e.append(make('span',null,'post-exp-envelope-flap'),make('span',null,'post-exp-envelope-fold'),make('span','✦','post-exp-seal'),make('span','For '+(recipientName||'you'),'post-exp-envelope-to'),make('span',s.signature||senderName||'Especially for you','post-exp-envelope-from'));
    area.append(e);modal.append(make('h2','A little something for you'),area,make('p','Tap the seal to discover your gift.'),button('Open gift',open,'post-exp-primary'));
    if(s.trackViews&&!opts.preview&&!opts.demo)modal.append(make('p','Opening the gift confirms to the sender that you have viewed it.','post-exp-small'));
    let opening=false;function open(){if(opening)return;opening=true;e.classList.add('is-opening');if(s.trackViews&&!opts.preview&&!opts.demo)confirmViewed(toolbar?.querySelector('.post-exp-confirm'));setTimeout(()=>{if(modal.open)modal.close();modal.remove()},matchMedia('(prefers-reduced-motion: reduce)').matches?0:780)}
    modal.addEventListener('cancel',e=>{e.preventDefault();modal.close();modal.remove()});
    document.body.append(modal);modal.showModal();
  }
  function ensureGame(){
    if(gameDialog)return;gameDialog=make('dialog',null,'post-exp-game');gameDialog.setAttribute('aria-labelledby','post-exp-game-title');document.body.append(gameDialog);
    gameDialog.addEventListener('close',()=>{gameDialog.querySelectorAll('audio,video').forEach(p=>p.pause());gameDialog.replaceChildren();if(mediaObjectUrl)URL.revokeObjectURL(mediaObjectUrl);mediaObjectUrl=''});
  }
  function game(title,description){
    ensureGame();gameDialog.replaceChildren();const h=make('div',null,'post-exp-head');const text=make('div');const heading=make('h2',title);heading.id='post-exp-game-title';text.append(heading,make('p',description||''));h.append(text,button('×',()=>gameDialog.close(),'post-exp-x'));h.lastChild.setAttribute('aria-label','Close activity');gameDialog.append(h);const body=make('div',null,'post-exp-game-body');gameDialog.append(body);if(!gameDialog.open)gameDialog.showModal();return body
  }
  function live(parent,initial){const p=make('p',initial,'post-exp-game-message');p.setAttribute('role','status');parent.append(p);return p}
  function playQuiz(a){
    const body=game('A little quiz',a.question),grid=make('div',null,'post-exp-quiz');body.append(grid);const result=live(body,'Choose the answer you think is right.');
    a.choices.forEach((value,index)=>{grid.append(button(value,()=>{if(index===a.answer){result.textContent='Correct! '+(a.explanation||'Well done.');grid.querySelectorAll('button').forEach(b=>b.disabled=true);grid.children[index].classList.add('is-correct')}else{result.textContent='Not quite — try another answer.';grid.children[index].disabled=true}},'post-exp-answer'))})
  }
  function playMemory(a){
    const body=game('Memory matching','Find the four matching pairs.'),grid=make('div',null,'post-exp-memory');body.append(grid);const result=live(body,'0 / 4 pairs');
    const icons=themeSymbols[a.theme]||themeSymbols.animals,values=shuffle([...icons.slice(0,4),...icons.slice(0,4)]);let first=null,locked=false,matched=0,attempts=0;
    values.forEach((symbol,index)=>{const tile=button('✦',()=>{if(locked||tile.disabled||first===index)return;tile.textContent=symbol;tile.classList.add('is-revealed');tile.setAttribute('aria-label','Card '+(index+1)+': '+symbol);if(first===null){first=index;return}attempts++;const other=grid.children[first];if(values[first]===symbol){other.disabled=tile.disabled=true;other.classList.add('is-correct');tile.classList.add('is-correct');first=null;matched++;result.textContent=matched===4?'All four pairs found in '+attempts+' turns!':matched+' / 4 pairs';return}locked=true;setTimeout(()=>{[other,tile].forEach(b=>{b.textContent='✦';b.classList.remove('is-revealed');b.setAttribute('aria-label','Hidden card '+(Array.from(grid.children).indexOf(b)+1))});first=null;locked=false},650)},'post-exp-tile');tile.setAttribute('aria-label','Hidden card '+(index+1));grid.append(tile)});
    body.append(button('Play again',()=>playMemory(a)));
  }
  function playJigsaw(src){
    const body=game('Picture puzzle','Tap two tiles to swap them until the picture is complete.');
    if(!src){body.append(make('p','The picture is not available for this activity.'));return}
    const grid=make('div',null,'post-exp-jigsaw');body.append(grid);const result=live(body,'Choose a tile to begin.');let order=shuffle(Array.from({length:9},(_,i)=>i)),first=null,moves=0;
    if(order.every((v,i)=>v===i))[order[0],order[1]]=[order[1],order[0]];
    function draw(){grid.replaceChildren(...order.map((v,i)=>{const b=button('',()=>{if(first===null){first=i;draw();return}if(first===i){first=null;draw();return}[order[first],order[i]]=[order[i],order[first]];first=null;moves++;draw();result.textContent=order.every((v,i)=>v===i)?'Beautifully done! Solved in '+moves+' swaps.':moves+' swaps';if(order.every((v,i)=>v===i))grid.querySelectorAll('button').forEach(b=>b.disabled=true)},'post-exp-piece');b.style.backgroundImage='url('+JSON.stringify(src)+')';b.style.backgroundPosition=((v%3)*50)+'% '+Math.floor(v/3)*50+'%';b.classList.toggle('is-selected',first===i);b.setAttribute('aria-label','Tile '+(i+1)+', picture piece '+(v+1));return b}))}
    draw();body.append(button('Shuffle again',()=>playJigsaw(src)));
  }
  function playHunt(a,src){
    const body=game('Find the hidden stars','Three golden stars are hidden in the scene. Tap each one.'),scene=make('div',null,'post-exp-hunt');if(src)scene.style.backgroundImage='linear-gradient(#071a2b18,#071a2b22),url('+JSON.stringify(src)+')';body.append(scene);const result=live(body,'0 / 3 stars');const icons=themeSymbols[a.theme]||themeSymbols.animals;let count=0;
    const positions=shuffle(Array.from({length:12},(_,i)=>i));
    positions.slice(0,8).forEach((pos,i)=>{const star=i<3,b=button(star?'✦':icons[i%icons.length],()=>{if(!star){result.textContent='Keep looking: '+count+' / 3 stars';return}b.disabled=true;b.classList.add('is-correct');b.textContent='✓';count++;result.textContent=count===3?'You found all three stars!':count+' / 3 stars'},'post-exp-hidden-object');b.style.left=(13+(pos%4)*24)+'%';b.style.top=(16+Math.floor(pos/4)*31)+'%';b.setAttribute('aria-label',star?'Hidden golden star':icons[i%icons.length]);scene.append(b)});
    body.append(button('Play again',()=>playHunt(a,src)));
  }
  async function playMedia(day,media,context=opts){
    const body=game(media.label||'A personal message','A little something recorded just for you.');const status=live(body,'Loading your recording…');
    try{
      const query=new URLSearchParams({experienceMedia:'1',day:String(day)});if(context.id)query.set('id',context.id);
      const r=await fetch('/api/recipients?'+query,{headers:context.headers,cache:'no-store'});if(!r.ok)throw Error();const blob=await r.blob();if(!gameDialog.open||!body.isConnected)return;mediaObjectUrl=URL.createObjectURL(blob);const player=make(media.kind==='video'?'video':'audio');player.src=mediaObjectUrl;player.controls=true;player.preload='metadata';body.insertBefore(player,status);status.textContent='Press play to enjoy your message.';stopSound();
    }catch{status.textContent='The recording could not load. Please close and try again.'}
  }
  function previewActivity(activity,src){
    if(!activity)return;const img=typeof src==='function'?src():src;
    switch(activity.type){case 'quiz':playQuiz(activity);break;case 'memory':playMemory(activity);break;case 'jigsaw':playJigsaw(img);break;case 'hunt':playHunt(activity,img);break}
  }
  window.PostExperience={
    previewActivity,
    setup(state,options={}){
      if(!state?.experience&&!options.demo)return;
      const key=options.demo?'demo':String(options.key||state.recipientName||'gift');if(setupKey===key)return;setupKey=key;
      payload=state.experience||{settings:{envelope:true,palette:'navy',music:'winter',weather:'snow'},activities:{},media:{}};opts=options;
      const s=payload.settings||{},mast=document.querySelector('.mast');if(!mast)return;
      toolbar?.remove();toolbar=make('div',null,'post-exp-toolbar');toolbar.setAttribute('aria-label','Gift experience');
      if(s.music&&s.music!=='off'){const b=button('♪ Play music',()=>toggleMusic(b,s.music),'post-exp-sound');b.setAttribute('aria-pressed','false');toolbar.append(b)}
      if(options.demo)toolbar.append(make('span','Interactive sample · try a different activity on each page or window.','post-exp-signature'));
      if(s.signature)toolbar.append(make('span',s.signature,'post-exp-signature'));
      if(s.trackViews&&!opts.preview&&!opts.demo&&!s.envelope){const b=button('Confirm opened',()=>confirmViewed(b),'post-exp-confirm');b.title='Let the sender know you opened your gift';toolbar.append(b)}
      if(s.replyEmail&&!opts.demo){const a=make('a','Send a thank-you');a.href='mailto:'+encodeURIComponent(s.replyEmail)+'?subject='+encodeURIComponent('Thank you for my gift')+'&body='+encodeURIComponent('Thank you for the lovely personalised gift!');toolbar.append(a)}
      if(toolbar.childElementCount)mast.after(toolbar);
      applyWeather(s.weather);
      if(s.envelope)envelope(s,state.recipientName,state.senderName);
    },
    mount(container,day,src,experience,context={}){
      if(!container)return;container.querySelector('.post-exp-page-actions')?.remove();const x=experience===undefined?payload:experience;
      const activity=opts.demo&&experience===undefined?sampleActivity(day):x?.activities?.[day],media=x?.media?.[day];if(!activity&&!media)return;
      const actions=make('div',null,'post-exp-page-actions');actions.setAttribute('aria-label','Activities and personal messages');
      if(activity)actions.append(button(names[activity.type]||'Play activity',()=>previewActivity(activity,src),'post-exp-action'));
      if(media)actions.append(button(media.kind==='video'?'▶ Watch personal video':'♪ Listen to personal message',()=>playMedia(day,media,{...opts,...context}),'post-exp-action'));
      const nav=container.querySelector('.book-controls');if(nav)nav.before(actions);else container.append(actions);
    },
    clear(container){container?.querySelector('.post-exp-page-actions')?.remove()},
    addSample(){
      const picker=document.getElementById('samplePicker');if(!picker||picker.querySelector('.post-exp-demo'))return;
      const b=button('Try interactive gift features',()=>{this.setup({recipientName:'you',senderName:'Post Studio'},{demo:true,key:'demo'});b.hidden=true},'post-exp-demo');picker.append(b)
    }
  };
})();
