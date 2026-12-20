import {config} from '../lib/owner/config.js';
import {get,put,list,del} from '@vercel/blob';
import {randomBytes,createHmac} from 'node:crypto';
import {findGifs,chooseDoorMedia} from '../lib/discovery.js';

import {backgrounds,calendarBackgrounds,backgroundGroups,rotationFor} from '../lib/backgrounds.js';
import {accountSession} from '../lib/owner/session.js';
import {applyExperience,publicExperience,cloneExperience,defaultExperience,checkMedia,mediaLabel,pageExperience,targetDays,unreferencedMediaPaths} from '../lib/experience.js';
const experiencePrefix=id=>'recipient-experience/'+id+'/';
const prefix='recipient-calendars/';
const pathFor=id=>prefix+id+'.json';
const photoTypes={jpeg:{ext:'jpg',mime:'image/jpeg'},gif:{ext:'gif',mime:'image/gif'},webp:{ext:'webp',mime:'image/webp'}};
const photoPath=(id,day,type)=>'recipient-photos/'+id+'/'+day+'.'+type.ext;
const signature=(id,role)=>createHmac('sha256',process.env.CALENDAR_KEY).update(role+'/'+id).digest('base64url');
function backgroundUrl(c){
  return c.backgroundPath?'/api/recipients?background='+encodeURIComponent(c.id+'.'+signature(c.id,'background'))+'&v='+encodeURIComponent(c.version||''):'';
}
function view(c){
  return {...c,customBackground:Boolean(c.backgroundPath),customBackgroundUrl:backgroundUrl(c),invite:c.id+'.'+signature(c.id,'invite'),test:c.id+'.'+signature(c.id,'preview')};
}
async function filledDays(c){
  const {blobs}=await list({prefix:'recipient-photos/'+c.id+'/',limit:100});
  const days=new Set();
  for(const blob of blobs){
    const day=Number(String(blob.pathname.split('/').pop()||'').split('.')[0]);
    if(day>=1&&day<=25&&!c.doors[day-1]?.preferAnimation)days.add(day);
  }
  return [...days].sort((a,b)=>a-b);
}
async function doorHasPhoto(c,day){
  if(c.doors[day-1]?.preferAnimation)return false;
  const {blobs}=await list({prefix:'recipient-photos/'+c.id+'/'+day+'.',limit:10});
  return blobs.length>0;
}
async function read(path){
  const b=await get(path,{access:'private',useCache:false});
  return b?.statusCode===200?new Response(b.stream).json():null;
}
const bad=message=>Object.assign(new Error(message),{status:400});
function requireChoice(value,options){
  if(!options.includes(value))throw bad('Choose a listed background.');
  return value;
}
function personalText(value,max){
  if(value==null)return '';
  if(typeof value!=='string'||value.trim().length>max)throw bad('Personal message exceeds '+max+' characters.');
  return value.trim();
}
function categories(value){
  if(!Array.isArray(value)||!value.length||value.length>8||value.some(s=>typeof s!=='string'||!s.trim()||s.length>200))throw bad('Enter one to eight interests, up to 200 characters each.');
  if(value.some(s=>s.split(/\band\b/i).some(part=>!part.trim())))throw bad('Add an interest on each side of “and”.');
  return [...new Set(value.map(s=>s.trim()))];
}
async function populate(doors,indexes){
  const groups=new Map();
  for(const i of indexes){
    const d=doors[i],key=d.category;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(i);
  }
  const used=new Set(doors.filter((_,i)=>!indexes.includes(i)).map(d=>d.media?.id));
  await Promise.all([...groups].map(async ([,slots])=>{
    const first=doors[slots[0]];
    const found=await findGifs(first.category,{needed:25,exclude:used});
    for(const i of slots){
      const clip=chooseDoorMedia(found,used,i);
      doors[i].media=clip;used.add(clip.id);
    }
  }));
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  if(!process.env.CALENDAR_KEY)return res.status(503).end();
  const backgroundToken=String(req.query.background||'');
  if(req.method==='GET'&&backgroundToken&&backgroundToken!=='1'){
    const [backgroundId,backgroundSig]=backgroundToken.split('.');
    if(!/^[a-f0-9]{32}$/.test(backgroundId||'')||backgroundSig!==signature(backgroundId,'background'))return res.status(403).end();
    const calendar=await read(pathFor(backgroundId));
    if(!calendar?.backgroundPath)return res.status(404).end();
    const image=await get(calendar.backgroundPath,{access:'private',useCache:false});
    if(image?.statusCode!==200||!image.stream)return res.status(404).end();
    res.setHeader('Content-Type','image/jpeg');res.setHeader('Cache-Control','private, no-store');
    return res.send(Buffer.from(await new Response(image.stream).arrayBuffer()));
  }
  const auth=req.headers.authorization?.replace(/^Bearer /,'')||'';
  const session=auth==='session'?await accountSession(req):null;
  const admin=Boolean(session);
  const owns=c=>c&&(c.organiser||config().ownerEmail)===session?.account.email;
  const [linkId,sig]=auth.split('.');
  const id=admin?req.query.id:linkId;
  const validId=typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
  const test=!admin&&validId&&sig===signature(id,'preview');
  if(!admin&&(!validId||(!test&&sig!==signature(id,'invite'))))return res.status(403).end();
  try{
    if(id&&!validId)throw bad('Invalid calendar.');
    if(req.method==='GET'&&admin&&!id){
      let cursor;const calendars=[];
      do{
        const batch=await list({prefix,limit:100,cursor});
        const items=await Promise.all(batch.blobs.map(b=>read(b.pathname)));
        calendars.push(...items.filter(owns).map(c=>({id:c.id,email:c.email})));
        cursor=batch.hasMore?batch.cursor:null;
      }while(cursor);
      return res.json({calendars,backgrounds,calendarBackgrounds,backgroundGroups});
    }
    const c=id?await read(pathFor(id)):null;
    if(admin&&c&&!owns(c))return res.status(404).send('Calendar not found.');
    if(req.method==='POST'&&req.query.clone==='1'){
      if(!admin||!c)throw bad('Choose a saved calendar to copy.');
      const input=req.body||{};
      const email=String(input.email||'').trim();
      const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if(!emailPattern.test(email)||email.length>254)throw bad('Enter a valid email.');
      const interests=(input.interests==null||(Array.isArray(input.interests)&&!input.interests.length))?[]:categories(input.interests);
      const background=requireChoice(input.background||c.background,backgrounds);
      const doors=JSON.parse(JSON.stringify(c.doors));
      const topicsChanged=JSON.stringify(c.interests||[])!==JSON.stringify(interests);
      if(topicsChanged){
        const indexes=[];
        for(let i=0;i<doors.length;i++){
          const old=doors[i],category=interests.length?interests[i%interests.length]:'Christmas';
          if(old.custom)continue;
          if(!interests.length){
            const scene=backgrounds[i%backgrounds.length];
            doors[i]={...old,category,background:'',custom:false,media:{id:'scene:'+scene,scene,title:scene,matchType:'festive'}};
          }else{
            doors[i]={...old,category,background:'',custom:false};
            indexes.push(i);
          }
        }
        await populate(doors,indexes);
      }
      const cloneId=randomBytes(16).toString('hex');
      let backgroundPath='';
      if(c.backgroundPath&&background===c.background){
        const image=await get(c.backgroundPath,{access:'private',useCache:false});
        if(image?.statusCode===200){
          backgroundPath='recipient-backgrounds/'+cloneId+'/'+randomBytes(12).toString('hex')+'.jpg';
          await put(backgroundPath,Buffer.from(await new Response(image.stream).arrayBuffer()),{access:'private',allowOverwrite:true,contentType:'image/jpeg',cacheControlMaxAge:60});
        }
      }
      for(let day=1;day<=25;day++){
        for(const type of Object.values(photoTypes)){const photo=await get(photoPath(id,day,type),{access:'private',useCache:false});if(photo?.statusCode===200)await put(photoPath(cloneId,day,type),Buffer.from(await new Response(photo.stream).arrayBuffer()),{access:'private',allowOverwrite:true,contentType:type.mime});}
      }
      if((await read(pathFor(id)))?.version!==c.version)throw Object.assign(new Error('The template changed while it was being copied. Please try again.'),{status:409});
      const clone={...c,id:cloneId,email,experience:cloneExperience(c),recipientName:personalText(input.recipientName,60),senderName:personalText(input.senderName,60),dedication:personalText(input.dedication,400),interests,background,backgroundPath,doors,organiser:session.account.email,version:randomBytes(12).toString('hex')};
      await put(pathFor(cloneId),JSON.stringify(clone),{access:'private',allowOverwrite:false,contentType:'application/json'});
      return res.json(view(clone));
    }
    if(req.method==='DELETE'){
      if(!admin)return res.status(403).end();
      if(!validId||req.query.day)throw bad('Select a saved calendar.');
      if(!c)return res.json({deleted:true});
      if(c.version!==req.body?.version)return res.status(409).send('Calendar changed. Reopen it before deleting.');
      const photos=await list({prefix:'recipient-photos/'+id+'/',limit:100});
      if(photos.blobs.length)await del(photos.blobs.map(photo=>photo.url));
      if(c.backgroundPath)await del(c.backgroundPath);
      const extra=await list({prefix:experiencePrefix(id),limit:100});
      if(extra.blobs.length)await del(extra.blobs.map(b=>b.url));
      await del(pathFor(id));
      return res.json({deleted:true});
    }
    if(id&&!c)return res.status(404).send('Calendar not found.');
    const day=Number(req.query.day);
    if(req.query.day&&(!Number.isInteger(day)||day<1||day>25))throw bad('Invalid door.');
    const unlocked=25;
    // Optional interactive gift features use the same owner/recipient authorization as photos.
    if(req.query.experienceViewed==='1'){
      if(!c||req.method!=='POST'||admin||test||!c.experience?.settings?.trackViews)return res.status(403).end();
      const receipt=experiencePrefix(id)+'viewed.json';
      if(!await read(receipt))await put(receipt,JSON.stringify({viewedAt:new Date().toISOString()}),{access:'private',allowOverwrite:true,contentType:'application/json'});
      return res.json({ok:true});
    }
    if(req.query.experienceStatus==='1'){
      if(!admin||!c||req.method!=='GET')return res.status(403).end();
      const receipt=await read(experiencePrefix(id)+'viewed.json');
      return res.json({viewedAt:receipt?.viewedAt||null});
    }
    if(req.query.experienceMedia==='1'){
      if(!c||!day)throw bad('Choose a page or window.');
      const old=c.experience?.media?.[day];
      if(req.method==='GET'){
        if(!old?.path||!old.path.startsWith(experiencePrefix(id)))return res.status(404).end();
        const item=await get(old.path,{access:'private',useCache:false});
        if(item?.statusCode!==200||!item.stream)return res.status(404).end();
        res.setHeader('Content-Type',old.mime);res.setHeader('X-Content-Type-Options','nosniff');
        return res.send(Buffer.from(await new Response(item.stream).arrayBuffer()));
      }
      if(req.method!=='POST'||!admin)return res.status(403).end();
      if(req.body?.version!==c.version)return res.status(409).send('This gift changed. Reopen it before saving.');
      const next={...c,experience:c.experience?structuredClone(c.experience):defaultExperience()};
      let path='';
      if(req.body.remove===true)delete next.experience.media[day];
      else{
        const days=targetDays(c,day,req.body?.scope||'one','media');
        if(!days.length)return res.status(400).send('Every page or window already has a recording.');
        const mime=String(req.body?.mime||'').split(';')[0].toLowerCase(),bytes=Buffer.from(String(req.body?.data||''),'base64'),extension=checkMedia(mime,bytes);
        const label=mediaLabel(req.body?.label)|| (mime.startsWith('video/')?'Personal video':'Personal voice message');
        path=experiencePrefix(id)+day+'-'+randomBytes(12).toString('hex')+'.'+extension;
        await put(path,bytes,{access:'private',allowOverwrite:false,contentType:mime,cacheControlMaxAge:60});
        for(const d of days)next.experience.media[d]={path,mime,kind:mime.startsWith('video/')?'video':'audio',label};
      }
      try{
        if((await read(pathFor(id)))?.version!==c.version)throw Object.assign(new Error('This gift changed. Reopen it before saving.'),{status:409});
        next.version=randomBytes(12).toString('hex');
        await put(pathFor(id),JSON.stringify(next),{access:'private',allowOverwrite:true,contentType:'application/json'});
      }catch(error){if(path)try{await del(path)}catch{}throw error}
      for(const oldPath of unreferencedMediaPaths(c.experience?.media,next.experience.media))if(oldPath.startsWith(experiencePrefix(id)))try{await del(oldPath)}catch{}
      return res.json(view(next));
    }
    if(req.query.experience==='1'){
      if(!admin||!c||req.method!=='POST')return res.status(403).end();
      if(req.body?.version!==c.version)return res.status(409).send('This gift changed. Reopen it before saving.');
      const next=applyExperience(c,req.body);
      if((await read(pathFor(id)))?.version!==c.version)return res.status(409).send('This gift changed. Reopen it before saving.');
      next.version=randomBytes(12).toString('hex');
      await put(pathFor(id),JSON.stringify(next),{access:'private',allowOverwrite:true,contentType:'application/json'});
      return res.json(view(next));
    }
    if(req.method==='GET'){
      if(day){
        const door=c.doors[day-1];
        if(req.query.card==='1'){
          const hasPhoto=await doorHasPhoto(c,day);
          return res.json({topic:door.category,note:door.note||'',media:hasPhoto?null:door.media,background:hasPhoto?'':(door.background||c.background),hasPhoto,experience:pageExperience(c,day)});
        }
        if(door.preferAnimation)return res.status(404).end();
        for(const type of Object.values(photoTypes)){const photo=await get(photoPath(id,day,type),{access:'private',useCache:false});if(photo?.statusCode===200){res.setHeader('Content-Type',type.mime);return res.send(Buffer.from(await new Response(photo.stream).arrayBuffer()));}}
        return res.status(404).end();
      }
      const filled=await filledDays(c);
      return res.json(admin?{...view(c),filled}:{unlocked,preview:test,recipientName:c.recipientName||'',senderName:c.senderName||'',dedication:c.dedication||'',background:c.background,backgrounds:rotationFor(c.background),customBackground:Boolean(c.backgroundPath),customBackgroundUrl:backgroundUrl(c),experience:publicExperience(c),filled});
    }
    if(!admin)return res.status(403).end();
    if(req.method==='POST'&&day&&c&&typeof req.body?.photo==='string'){
      if(req.body.version && req.body.version!==c.version)return res.status(409).send('Calendar changed. Reopen it before saving.');
      const bytes=Buffer.from(String(req.body?.photo||''),'base64');
      const mime=String(req.body?.photoType||'image/jpeg');
      const type=Object.values(photoTypes).find(item=>item.mime===mime);
      const valid=type?.ext==='jpg'?bytes[0]===255&&bytes[1]===216:type?.ext==='gif'?bytes.subarray(0,6).toString()==='GIF87a'||bytes.subarray(0,6).toString()==='GIF89a':type?.ext==='webp'?bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP':false;
      if(!type||!valid||bytes.length>8000000)throw bad('Choose a JPEG, GIF or WebP image under 8 MB.');
      const oldPhotos=await list({prefix:'recipient-photos/'+id+'/'+day+'.',limit:10});if(oldPhotos.blobs.length)await del(oldPhotos.blobs.map(photo=>photo.url));
      await put(photoPath(id,day,type),bytes,{access:'private',allowOverwrite:true,contentType:type.mime});
      if(c.doors[day-1].preferAnimation){
        const latest=await read(pathFor(id));
        if(latest?.version!==c.version)return res.status(409).send('Calendar changed. Reopen it before saving.');
        latest.doors[day-1].preferAnimation=false;
        latest.version=randomBytes(12).toString('hex');
        await put(pathFor(id),JSON.stringify(latest),{access:'private',allowOverwrite:true,contentType:'application/json'});
        return res.json({saved:true,version:latest.version});
      }
      return res.json({saved:true});
    }
    if(req.method!=='POST')return res.status(405).end();
    const input=req.body||{};
    if(c&&input.version!==c.version)return res.status(409).send('Calendar changed. Reopen it before saving.');
    if(req.query.background==='1'){
      if(!c||!admin)return res.status(403).end();
      if(input.clearCustomBackground){
        if(c.backgroundPath)await del(c.backgroundPath);
        const next={...c,backgroundPath:'',version:randomBytes(12).toString('hex')};
        await put(pathFor(id),JSON.stringify(next),{access:'private',allowOverwrite:true,contentType:'application/json'});
        return res.json(view(next));
      }
      const bytes=Buffer.from(String(input.backgroundPhoto||''),'base64');
      if(bytes.length>2500000||bytes[0]!==255||bytes[1]!==216)throw bad('Choose a smaller background image.');
      const pathname='recipient-backgrounds/'+id+'/'+randomBytes(12).toString('hex')+'.jpg';
      await put(pathname,bytes,{access:'private',allowOverwrite:true,contentType:'image/jpeg',cacheControlMaxAge:60});
      if(c.backgroundPath)await del(c.backgroundPath);
      const next={...c,backgroundPath:pathname,version:randomBytes(12).toString('hex')};
      await put(pathFor(id),JSON.stringify(next),{access:'private',allowOverwrite:true,contentType:'application/json'});
      return res.json(view(next));
    }
    let next;
    if(day){
      if(!c)throw bad('Select a calendar.');
      const category=categories([input.category])[0];
      const old=c.doors[day-1];
      const background=input.background?requireChoice(input.background,backgrounds):'';
      next={...c,doors:[...c.doors]};
      next.doors[day-1]={...old,category,background,note:personalText(input.note??old.note,320),custom:true};
      if(input.browse){
        const matches=await findGifs(category,{needed:25,exclude:new Set([old.media?.id])});
        return res.json({options:matches.map(media=>({media,proof:signature(JSON.stringify([id,day,c.version,category,media]),'animation-option')}))});
      }
      if(input.selection){
        const {media,proof}=input.selection;
        if(!media||proof!==signature(JSON.stringify([id,day,c.version,category,media]),'animation-option'))throw bad('Browse animations again before saving.');
        next.doors[day-1].media=media;
        next.doors[day-1].preferAnimation=true;
      }else if(input.replace){
        const alternatives=await findGifs(category,{needed:25,exclude:new Set([old.media?.id])});
        const used=new Set(c.doors.map(d=>d.media?.id));
        const replacement=alternatives.find(m=>!used.has(m.id))||alternatives[0];
        if(!replacement)return res.status(422).send('No different animation was found. Your current window is still saved. Try another interest or upload a photo.');
        next.doors[day-1].media=replacement;
        next.doors[day-1].preferAnimation=true;
      }else if(category!==old.category)await populate(next.doors,[day-1]);
    }else{
      const email=String(input.email||'').trim();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw bad('Enter a valid email.');
      const interests=(input.interests==null || (Array.isArray(input.interests)&&!input.interests.length))?[]:categories(input.interests),background=requireChoice(input.background,backgrounds);
      const topicsChanged=JSON.stringify(c?.interests||[])!==JSON.stringify(interests);
      const indexes=[];
      const doors=Array.from({length:25},(_,i)=>{
        const old=c?.doors[i],category=interests.length?interests[i%interests.length]:'Christmas';
        if(!interests.length && !old?.custom){
          const scene=backgrounds[i%backgrounds.length];
          return {category,background:'',note:old?.note||'',custom:false,media:{id:'scene:'+scene,scene,title:scene,matchType:'festive'}};
        }
        if(old&&(old.custom||(!topicsChanged&&c.interests?.length&&old.category===category)))return old;
        indexes.push(i);return {category,background:'',note:old?.note||'',custom:false};
      });
      await populate(doors,indexes);
      next={id:c?.id||randomBytes(16).toString('hex'),email,interests,background,experience:c?.experience,backgroundPath:c?.backgroundPath||'',doors,recipientName:personalText(input.recipientName??c?.recipientName,60),senderName:personalText(input.senderName??c?.senderName,60),dedication:personalText(input.dedication??c?.dedication,400)};
    }
    next.organiser=session.account.email;
    next.version=randomBytes(12).toString('hex');
    // Detect an intervening edit while online search was running.
    if(c&&(await read(pathFor(id)))?.version!==c.version)return res.status(409).send('Calendar changed. Reopen it before saving.');
    await put(pathFor(next.id),JSON.stringify(next),{access:'private',allowOverwrite:!!c,contentType:'application/json'});
    return res.json(view(next));
  }catch(e){return res.status(e.status||503).send(e.status?e.message:'Calendar or content search temporarily unavailable. Please retry.')}
}
