import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {applyExperience} from '../lib/experience.js';

// Small deterministic DOM double for the actual shared editor code and owner save path.
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.disabled=false;this.value='';this.textContent='';this.listeners={};this.src='';this.className=''}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=[...nodes]}
 add(node){this.append(node)}
 setAttribute(k,v){this.attributes[k]=v}
 removeAttribute(k){delete this.attributes[k]}
 addEventListener(type,fn){this.listeners[type]=fn}
 querySelectorAll(selector){const tags=selector.split(',');return this.children.flatMap(n=>[...(tags.includes(n.tag)?[n]:[]),...n.querySelectorAll(selector)])}
 querySelector(selector){return this.children.flatMap(n=>[n,...n.descendants()]).find(n=>selector.startsWith('.')?n.className.split(' ').includes(selector.slice(1)):n.tag===selector)}
 descendants(){return this.children.flatMap(n=>[n,...n.descendants()])}
}
function setup(){
 const elements={};const el=id=>elements[id]??=new Element(id);
 const window={},previewed=[],requests=[];
 let current={id:'private-gift',test:'preview-token',version:'1',doors:[{note:'Old note 1',media:{id:'one'}},{note:'Old note 2',media:{id:'two'}}],filled:[1]};
 const context=vm.createContext({window,document:{createElement:tag=>new Element(tag),getElementById:el},Option:class extends Element{constructor(text,value){super('option');this.textContent=text;this.value=value}},PostExperience:{previewActivity:(a,source)=>previewed.push({activity:a,src:source()}),mount:()=>{}},el,api:async(id,opts,day,extra)=>{
  const body=JSON.parse(opts.body);
  assert.equal(body.version,context.current.version);
  assert.equal(id,context.current.id);
  assert.equal(extra.experience,'1');
  requests.push(body);
  // Execute the real backend model validation and merge.
  return {...applyExperience(context.current,body),version:String(Number(context.current.version)+1)};
 },post:body=>({body:JSON.stringify(body)}),current,activeDay:1,busy:false,studio:{inert:false},headers:{Authorization:'Bearer session'},activeSection:'windowSection',sharePreviewLink:'',mediaUrl:media=>'https://art.test/'+media.id,encodeURIComponent,requestAnimationFrame:fn=>fn(),status:el('studioStatus')});
 vm.runInContext(readFileSync(new URL('../public/experience-studio.js',import.meta.url),'utf8'),context);
 context.PostExperienceStudio=window.PostExperienceStudio;
 // Initialize only the actual owner experience wiring, without owner login or unrelated network calls.
 const studioSource=readFileSync(new URL('../public/studio.js',import.meta.url),'utf8');
 const begin=studioSource.indexOf('function syncPageExperience('),end=studioSource.indexOf('function display(c){',begin);
 vm.runInContext(studioSource.slice(begin,end),context);
 return {context,elements,el,previewed,requests};
}
const all=(container,tag)=>container.querySelectorAll(tag);
const named=(container,label)=>all(container,'button').find(b=>b.textContent===label);
test('selected page can be edited while its personal note is unsaved; preview and save stay on that page',async()=>{
 const {context,el,previewed,requests}=setup();
 el('dayNote').value='Unsaved new personal note';
 el('savedPhotoPreview').src='blob:page-one';
 context.renderPageExperience();
 const editor=el('pageExperienceEditor'),type=all(editor,'select')[0];
 type.value='jigsaw';type.onchange();
 assert.equal(context.PostExperienceStudio.firstDraft('private-gift'),1);
 named(editor,'Try activity').onclick();
 assert.equal(previewed[0].activity.type,'jigsaw');
 assert.equal(previewed[0].src,'blob:page-one');
 await named(editor,'Save activity on '+(editor.children[0].textContent.startsWith('Page')?'Page':'Window')+' 1').onclick();
 assert.equal(context.current.experience.activities[1].type,'jigsaw');
 assert.equal(context.current.experience.activities[2],undefined);
 assert.equal(context.current.doors[0].note,'Old note 1');
 assert.equal(el('dayNote').value,'Unsaved new personal note');
 assert.equal(context.current.version,'2');
 assert.equal(context.PostExperienceStudio.firstDraft('private-gift'),null);
 assert.equal(requests.length,1);
 assert.deepEqual(Object.keys(requests[0].activities),['1']);
 assert.match(editor.querySelector('.post-exp-inline-status').textContent,/Activity saved on/);
 assert.equal(context.studio.inert,false);
});
test('switching pages preserves an unsaved activity draft; saving another page does not overwrite it',async()=>{
 const {context,el,requests}=setup();const editor=el('pageExperienceEditor');
 context.renderPageExperience();let type=all(editor,'select')[0];type.value='memory';type.onchange();
 context.activeDay=2;context.renderPageExperience();
 assert.equal(all(editor,'select')[0].value,'none');
 type=all(editor,'select')[0];type.value='hunt';type.onchange();
 const noun=editor.children[0].textContent.startsWith('Page')?'Page':'Window';
 await named(editor,'Save activity on '+noun+' 2').onclick();
 assert.equal(context.current.experience.activities[2].type,'hunt');
 assert.equal(context.current.experience.activities[1],undefined);
 context.activeDay=1;context.renderPageExperience();
 assert.equal(all(editor,'select')[0].value,'memory');
 await named(editor,'Save activity on '+noun+' 1').onclick();
 assert.equal(context.current.experience.activities[1].type,'memory');
 assert.equal(context.current.experience.activities[2].type,'hunt');
 assert.deepEqual(requests.map(r=>Object.keys(r.activities)),[['2'],['1']]);
});
