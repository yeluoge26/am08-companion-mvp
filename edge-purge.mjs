// Capture previous public URLs in the same transaction as a moderation change.
export function edgePurge(db,{zone=process.env.CF_ZONE_ID,token=process.env.CF_API_TOKEN,
 origin=process.env.PUBLIC_ORIGIN,send=fetch}={}){
 db.exec('CREATE TABLE IF NOT EXISTS edge_invalidations(seq INTEGER PRIMARY KEY AUTOINCREMENT,cid TEXT,image TEXT,created INTEGER DEFAULT(unixepoch()))');
 function trigger(name,event,select){
  db.exec('CREATE TRIGGER IF NOT EXISTS edge_'+name+' AFTER '+event+
    ' BEGIN INSERT INTO edge_invalidations(cid,image) '+select+'; END');
 }
 const rows='SELECT id,image FROM characters WHERE owner_id IS NULL AND ';
 const old="SELECT OLD.id,OLD.image WHERE OLD.owner_id IS NULL";
 trigger('deleted','DELETE ON characters',old);
 trigger('image','UPDATE OF image,owner_id,settings ON characters WHEN OLD.image IS NOT NEW.image OR NEW.owner_id IS NOT NULL OR json_extract(OLD.settings,\'$.contentRating\') IS NOT json_extract(NEW.settings,\'$.contentRating\')',old);
 for(const [suffix,event] of [['add','INSERT'],['change','UPDATE']]){
  trigger('publish_'+suffix,event+" ON character_admin WHEN NEW.status<>'published'",rows+'id=NEW.character_id');
  trigger('rate_'+suffix,event+" ON character_ratings WHEN NEW.rating<>'standard'",rows+'id=NEW.character_id');
  trigger('hide_'+suffix,event+" ON moderation_decisions WHEN NEW.active=1 AND NEW.action='hide'",
   rows+"id IN (SELECT target_id FROM reports WHERE id=NEW.report_id AND target_type='character')");
 }
 trigger('restrict','INSERT ON restricted_assets',rows+"ltrim(image,'/')=ltrim(NEW.path,'/')");
 const enabled=Boolean(token&&/^[0-9a-f]{32}$/i.test(zone||'')&&/^https:\/\/am08\.one\/?$/.test(origin||''));
 let running=false,next=0,delay=1000;
 async function flush(){
  if(running||Date.now()<next)return;
  running=true;
  try{
   db.exec('DELETE FROM edge_invalidations WHERE created<unixepoch()-120');
   if(!enabled)return;
   const batch=db.prepare('SELECT * FROM edge_invalidations ORDER BY seq LIMIT 10').all();
   if(!batch.length)return;
   const files=new Set();
   for(const {cid,image} of batch){
    const name=/^\/?assets\/cardland\/([a-f0-9]{64}\.(?:jpe?g|webp|png))$/.exec(image)?.[1];
    if(!name||!/^[\w-]+$/.test(cid))continue;
    for(const size of ['','.small'])files.add('https://am08.one/square-thumb/'+cid+'/'+name+size+'.webp');
   }
   if(files.size){
    const res=await send('https://api.cloudflare.com/client/v4/zones/'+zone+'/purge_cache',{
     method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
     headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
     body:JSON.stringify({files:[...files]})
    });
    if(!res.ok||!(await res.json()).success)throw Error('purge rejected');
   }
   db.prepare('DELETE FROM edge_invalidations WHERE seq<=?').run(batch.at(-1).seq);
   delay=1000;
  }catch{
   next=Date.now()+delay;delay=Math.min(delay*2,30000);
   console.warn('Thumbnail purge pending. Retrying within the edge TTL window.');
  }finally{running=false}
 }
 return {flush,enabled};
}
