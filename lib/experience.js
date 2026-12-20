/** Shared, optional experience schema for Book Post and Calendar Post. */
const fail=message=>{throw Object.assign(new Error(message),{status:400})};
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const text=(v,max,label)=>{if(v==null)return '';if(typeof v!=='string'||v.trim().length>max)fail(label+' must be '+max+' characters or fewer.');return v.trim()};
const choice=(v,allowed,def)=>{if(v==null||v==='')return def;if(!allowed.includes(v))fail('Choose a supported experience option.');return v};
export const mediaTypes={'audio/mpeg':'mp3','audio/mp4':'m4a','audio/webm':'webm','audio/ogg':'ogg','audio/wav':'wav','audio/x-wav':'wav','video/mp4':'mp4','video/webm':'webm'};
export const defaultExperience=()=>({settings:{envelope:false,palette:'navy',music:'off',weather:'original',signature:'',replyEmail:'',occasionDate:'',trackViews:false},activities:{},media:{}});
export function cleanSettings(input={},previous={}){
 if(!object(input))fail('Invalid experience settings.');
 const x={...defaultExperience().settings,...previous,...input};
 const replyEmail=text(x.replyEmail,254,'Reply email');
 if(replyEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyEmail))fail('Enter a valid reply email address.');
 const occasionDate=text(x.occasionDate,10,'Occasion date');
 if(occasionDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(occasionDate)||Number.isNaN(Date.parse(occasionDate))||new Date(occasionDate).toISOString().slice(0,10)!==occasionDate))fail('Choose a valid occasion date.');
 return {envelope:x.envelope===true,palette:choice(x.palette,['navy','cranberry','forest','ivory'],'navy'),music:choice(x.music,['off','winter','garden','evening'],'off'),weather:choice(x.weather,['original','snow','blossom','fireflies','still'],'original'),signature:text(x.signature,80,'Signature'),replyEmail,occasionDate,trackViews:x.trackViews===true};
}
export function cleanActivity(input){
 if(input==null||input.type==='none')return null;
 if(!object(input))fail('Invalid activity.');
 const type=choice(input.type,['quiz','memory','jigsaw','hunt'],'memory');
 if(type==='quiz'){
   const question=text(input.question,180,'Question');
   if(!question||!Array.isArray(input.choices)||input.choices.length!==3)fail('Enter a question and three possible answers.');
   const choices=input.choices.map(v=>text(v,100,'Answer'));
   if(choices.some(v=>!v)||new Set(choices).size!==3||!Number.isInteger(input.answer)||input.answer<0||input.answer>2)fail('Enter three different answers and choose the correct one.');
   return {type,question,choices,answer:input.answer,explanation:text(input.explanation,240,'Answer explanation')};
 }
 return {type,theme:choice(input.theme,['animals','christmas','garden','travel'],'animals')};
}
function dayKey(key,count){const n=Number(key);if(!/^\d{1,2}$/.test(String(key))||!Number.isInteger(n)||n<1||n>count)fail('Choose a valid page or window.');return String(n)}
export function applyExperience(c,input){
 if(!object(input))fail('Invalid experience package.');
 const previous=c.experience||defaultExperience(),exp={settings:cleanSettings(input.settings??{},previous.settings),activities:{...previous.activities},media:{...previous.media}};
 if(input.activities!=null){
  if(!object(input.activities)||Object.keys(input.activities).length>c.doors.length)fail('Invalid activities.');
  for(const [key,value] of Object.entries(input.activities)){const day=dayKey(key,c.doors.length),activity=cleanActivity(value);if(activity)exp.activities[day]=activity;else delete exp.activities[day]}
 }
 const doors=c.doors.slice();
 if(input.notes!=null){
  if(!object(input.notes)||Object.keys(input.notes).length>doors.length)fail('Invalid notes.');
  for(const [key,value] of Object.entries(input.notes)){const day=Number(dayKey(key,doors.length));doors[day-1]={...doors[day-1],note:text(value,320,'Personal note'),custom:true}}
 }
 return {...c,doors,experience:exp};
}
export function publicExperience(c){
 if(!c.experience)return null;
 const {occasionDate,trackViews,...settings}=c.experience.settings||defaultExperience().settings;
 return {settings:{...settings,trackViews:trackViews===true},activities:c.experience.activities||{},media:Object.fromEntries(Object.entries(c.experience.media||{}).map(([d,m])=>[d,{kind:m.kind,mime:m.mime,label:m.label}]))};
}
export function cloneExperience(c){
 if(!c.experience)return undefined;
 // Keep reusable creative choices, not personal recordings or delivery metadata.
 return {settings:{...c.experience.settings,signature:'',replyEmail:'',occasionDate:'',trackViews:false},activities:structuredClone(c.experience.activities||{}),media:{}};
}
export function checkMedia(mime,bytes){
 if(!mediaTypes[mime]||bytes.length<12||bytes.length>2500000)fail('Choose an MP3, M4A, WAV, OGG, WebM or MP4 under 2.5 MB.');
 const s=(a,b)=>bytes.subarray(a,b).toString('ascii');
 const valid=mime==='audio/mpeg'?s(0,3)==='ID3'||(bytes[0]===255&&(bytes[1]&224)===224):mime.endsWith('/mp4')?s(4,8)==='ftyp':mime.endsWith('/webm')?bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163:mime==='audio/ogg'?s(0,4)==='OggS':s(0,4)==='RIFF'&&s(8,12)==='WAVE';
 if(!valid)fail('The selected file does not match a supported audio or video format.');
 return mediaTypes[mime];
}
export function mediaLabel(v){return text(v,100,'Media title')}

// Page data is authoritative on every open, including when a preview was already running.
export function pageExperience(c,day){
 const a=c.experience?.activities?.[day],m=c.experience?.media?.[day];
 return {activities:a?{[day]:a}:{},media:m?{[day]:{kind:m.kind,mime:m.mime,label:m.label}}:{}};
}
export function targetDays(c,day,scope='one',section='activities'){
 const selected=Number(dayKey(day,c.doors.length));
 if(!['one','all','missing'].includes(scope))fail('Choose a valid application scope.');
 const days=Array.from({length:c.doors.length},(_,i)=>i+1);
 return scope==='all'?days:scope==='missing'?days.filter(d=>!c.experience?.[section]?.[d]):[selected];
}
export function unreferencedMediaPaths(before,after){
 const remaining=new Set(Object.values(after||{}).map(m=>m.path));
 return [...new Set(Object.values(before||{}).map(m=>m.path).filter(path=>path&&!remaining.has(path)))];
}
