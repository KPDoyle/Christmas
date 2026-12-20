import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyExperience,publicExperience,cloneExperience,cleanSettings,checkMedia,defaultExperience,pageExperience,targetDays,unreferencedMediaPaths} from '../lib/experience.js';
const gift=()=>({id:'x',doors:[{note:'Original',media:{id:'image1'},custom:false},{note:'Untouched',media:{id:'image2'}}]});
test('optional experience saves without changing original image or note',()=>{const c=gift(),next=applyExperience(c,{settings:{envelope:true,music:'winter'},activities:{1:{type:'memory',theme:'animals'}}});assert.equal(next.doors[0].media.id,'image1');assert.equal(next.doors[0].note,'Original');assert.equal(next.experience.settings.envelope,true);assert.equal(c.experience,undefined);});
test('import merges selected notes and activities; leaves other pages and media intact',()=>{let c=applyExperience(gift(),{activities:{2:{type:'hunt',theme:'christmas'}}});c.experience.media[1]={path:'private/file',mime:'audio/webm',kind:'audio',label:'Greeting'};let next=applyExperience(c,{notes:{1:'New note'},activities:{1:{type:'quiz',question:'Which animal?',choices:['Fox','Dog','Cat'],answer:0,explanation:'A fox.'}}});assert.equal(next.doors[0].note,'New note');assert.equal(next.doors[1].note,'Untouched');assert.equal(next.experience.activities[2].type,'hunt');assert.equal(next.experience.media[1].path,'private/file');assert.equal(applyExperience(next,{activities:{1:null}}).experience.activities[1],undefined);});
test('reject invalid pages, notes, quiz answer, unsupported palette and invalid date',()=>{for(const input of [{notes:{3:'no'}},{notes:{1:'x'.repeat(321)}},{activities:{1:{type:'quiz',question:'Question',choices:['A','B','C'],answer:5}}},{settings:{palette:'invalid'}},{settings:{occasionDate:'2026-02-31'}},{settings:{replyEmail:'bad'}}])assert.throws(()=>applyExperience(gift(),input),e=>e.status===400)});
test('metadata does not reveal private media paths or occasion date',()=>{const c=gift();c.experience=defaultExperience();c.experience.settings.occasionDate='2026-12-25';c.experience.media[1]={path:'private/path',mime:'video/mp4',kind:'video',label:'Greeting'};const publicData=publicExperience(c);assert.equal(publicData.media[1].path,undefined);assert.equal(publicData.settings.occasionDate,undefined);assert.equal(publicData.media[1].kind,'video');});
test('templates preserve reusable activities but exclude private recordings and delivery settings',()=>{const c=applyExperience(gift(),{settings:{signature:'Kevin',replyEmail:'test@example.com',occasionDate:'2026-12-25',trackViews:true,weather:'snow'},activities:{1:{type:'jigsaw'}}});c.experience.media[1]={path:'private/path'};const clone=cloneExperience(c);assert.equal(clone.settings.weather,'snow');assert.equal(clone.settings.signature,'');assert.equal(clone.settings.replyEmail,'');assert.equal(clone.settings.occasionDate,'');assert.equal(clone.settings.trackViews,false);assert.deepEqual(clone.media,{});assert.equal(clone.activities[1].type,'jigsaw')});
test('media format sniffing and size limits',()=>{const mp4=Buffer.from('1234ftyp1234');assert.equal(checkMedia('video/mp4',mp4),'mp4');assert.throws(()=>checkMedia('video/mp4',Buffer.from('wrong file type')));assert.throws(()=>checkMedia('text/html',Buffer.from('<html>stuff</html>')));assert.throws(()=>checkMedia('audio/mpeg',Buffer.alloc(2500001)));});
test('each page receives only its current saved activity and sanitized recording',()=>{
 const c=applyExperience(gift(),{activities:{1:{type:'memory'},2:{type:'jigsaw'}}});
 c.experience.media[2]={path:'private/secret',kind:'audio',mime:'audio/mpeg',label:'Hi'};
 assert.deepEqual(pageExperience(c,1),{activities:{1:{type:'memory',theme:'animals'}},media:{}});
 assert.deepEqual(pageExperience(c,2),{activities:{2:{type:'jigsaw',theme:'animals'}},media:{2:{kind:'audio',mime:'audio/mpeg',label:'Hi'}}});
 const cleared=applyExperience(c,{activities:{1:null}});assert.deepEqual(pageExperience(cleared,1),{activities:{},media:{}});
 assert.deepEqual(pageExperience(gift(),1),{activities:{},media:{}});
});
test('bulk apply to a 12-page book and 25-window calendar does not change original content',()=>{
 for(const count of [12,25]){
  const c={doors:Array.from({length:count},(_,i)=>({note:'Note '+i,media:{id:'image'+i}}))};
  const one=applyExperience(c,{activities:{1:{type:'quiz',question:'Which animal?',choices:['Fox','Cat','Dog'],answer:0}}});
  const remaining=targetDays(one,1,'missing');assert.equal(remaining.length,count-1);
  const next=applyExperience(one,{activities:Object.fromEntries(remaining.map(d=>[d,{type:'jigsaw'}]))});
  assert.equal(Object.keys(next.experience.activities).length,count);assert.deepEqual(next.doors,c.doors);assert.equal(next.experience.activities[1].type,'quiz');
  assert.equal(targetDays(next,1,'missing').length,0);
  const all=targetDays(next,1,'all');assert.equal(all.length,count);assert.equal(all.at(-1),count);
  assert.throws(()=>targetDays(next,1,'invalid'));
 }
});
test('recordings can share a single file across pages without premature removal',()=>{
 const c=gift();c.experience=defaultExperience();c.experience.media[1]={path:'shared'};
 assert.deepEqual(targetDays(c,1,'missing','media'),[2]);
 const before={1:{path:'shared'},2:{path:'shared'},3:{path:'other'}};
 assert.deepEqual(unreferencedMediaPaths(before,{2:{path:'shared'},3:{path:'other'}}),[]);
 assert.deepEqual(unreferencedMediaPaths(before,{3:{path:'new'}}),['shared','other']);
});
