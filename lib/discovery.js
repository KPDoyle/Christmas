import { backgrounds } from './backgrounds.js';
// Read public search results, keeping only the provider's G-rated GIFs.
const minionsIds = [
  "8ZhiHOybedTYNLzwY3",
  "23qm0bP9BKEl4PWzP1",
  "5UClVovgaIZw4C8LME",
  "2KA0SDTC5ouZtlsJst",
  "9xnGXhVCUnncukEfeF",
  "yxrRWuLhRwcTgEZ7np",
  "1ircTRaqQV6QPxoQ3n",
  "ZOnQ6uGjpryeHvnhNJ",
  "9S1IzGxhAv6kiemMGu",
  "MUq6r269zoEjKzZYpT",
  "ZBifiUNv4wo5wTfw0z",
  "S2IfEQqgWc0AH4r6Al",
  "Pho3XJf7xlcaMDB4rv",
  "WhT0WYe7EarF0j09a3",
  "5z7AlIxGLiVQxGZ9eZ",
  "chWeOzhXp06L95Ji7e",
  "StKiS6x698JAl9d6cx",
  "chzz1FQgqhytWRWbp3",
  "cKbLJzS0cOTklEmzto",
  "jZC7j19LG8s6zsLnoL",
  "j3z00T0gn1sAErZNZg",
  "jVTaVD2VDeN3r3DdkA",
  "TW5RIonnbxx2Lgn0i1",
  "c2uk5s0d1uhvckPqOB",
  "aqZE8qV5vRQ6UJexo2"
];
export async function findGifs(topic, {needed=25, exclude=new Set()}={}) {
  const query=String(topic||'').trim();
  if(!query)return [];
  const results=new Map();
  const slug=encodeURIComponent(query.replace(/\\s+/g,'-'));
  try {
    const response=await fetch('https://giphy.com/search/'+slug,{signal:AbortSignal.timeout(15000)});
    if(!response.ok)return [];
    const page=await response.text();
    for(const match of page.matchAll(/self\\.__next_f\\.push\\(\\[1,("(?:\\\\.|[^"\\\\])*")\\]\\)/g)){
      const chunk=JSON.parse(match[1]);
      const marker='"initialGifs":';
      const start=chunk.indexOf(marker);
      if(start<0)continue;
      const input=chunk.slice(start+marker.length);
      let depth=0,quoted=false;
      for(let i=0;i<input.length;i++){
        const ch=input[i];
        if(quoted&&ch==='\\\\'){i++;continue}
        if(ch==='"'){quoted=!quoted;continue}
        if(quoted)continue;
        if(ch==='['){depth++;continue}
        if(ch===']'&&--depth===0){
          for(const gif of JSON.parse(input.slice(0,i+1))){
            if(gif.type==='gif'&&!exclude.has(gif.id)&&/^[a-zA-Z0-9]+$/.test(gif.id)&&!results.has(gif.id)){
              results.set(gif.id,{id:gif.id,title:gif.title||query,page:'https://giphy.com/gifs/'+gif.id,matchType:'full'});
              if(results.size>=needed)break;
            }
          }
          break;
        }
      }
      if(results.size>=needed)break;
    }
  } catch {
    return [];
  }
  return [...results.values()];
}

export function chooseDoorMedia(found,used,index){
  const clip=found.find(item=>!used.has(item.id));
  if(clip)return clip;
  const scenes=backgrounds.map((_,offset)=>backgrounds[(index+offset)%backgrounds.length]);
  const scene=scenes.find(name=>!used.has('scene:'+name))||scenes[0];
  return {id:'scene:'+scene,scene,title:scene,matchType:'festive'};
}
