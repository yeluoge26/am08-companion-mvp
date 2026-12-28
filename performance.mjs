const pages=new Set(['home','profile','chat','other']);
const measures=new Set(['screen','api','first']);
const local=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);

// The reverse proxy overwrites X-Real-IP. Never infer geography from language.
// These values are for aggregate monitoring only, never for access control.
export function delivery(req,proxy=process.env.RUM_EDGE_PROXY){
 const h=req.headers;
 const trusted=proxy&&local.has(req.socket.remoteAddress)&&h['x-real-ip']===proxy;
 const edge=trusted&&/^[0-9a-f]{12,24}-([A-Z]{3})$/i.exec(h['cf-ray']||'')?.[1]?.toUpperCase();
 const country=h['cf-ipcountry'];
 if(!edge||!/^[A-Z]{2}$/.test(country)||country==='XX')return {country:'ZZ',edge:'UNK'};
 return {country,edge};
}

export function createPerformance({db,now,transaction,fail}){
 db.exec("CREATE TABLE IF NOT EXISTS performance_bins(day TEXT,country TEXT,edge TEXT,page TEXT,metric TEXT,ms INTEGER,n INTEGER NOT NULL,PRIMARY KEY(day,country,edge,page,metric,ms)) WITHOUT ROWID");
 const add=db.prepare('INSERT INTO performance_bins VALUES(?,?,?,?,?,?,1) ON CONFLICT DO UPDATE SET n=n+1');
 const read=db.prepare('SELECT country,edge,page,metric,ms,SUM(n) n FROM performance_bins WHERE day BETWEEN ? AND ? GROUP BY country,edge,page,metric,ms');
 const clean=db.prepare("DELETE FROM performance_bins WHERE day < date(?,'-92 days')");
 let lastClean='';
 function prune(day=now().slice(0,10)){
  clean.run(day);
  lastClean=day;
 }
 function record(req,body){
  const {samples}=body;
  if(Object.keys(body).length!==1||!Array.isArray(samples)||samples.length>24)fail(400,'Invalid measurements');
  for(const sample of samples){
   if(!Array.isArray(sample)||sample.length!==3)fail(400,'Invalid measurement');
   const [page,metric,ms]=sample;
   if(!pages.has(page)||!measures.has(metric)||!Number.isInteger(ms)||ms<1||ms>120000||
    metric==='first'&&page!=='chat'||metric==='screen'&&page==='other')fail(400,'Invalid measurement');
  }
  const {country,edge}=delivery(req);
  if(!samples.length)return {country,edge};
  const day=now().slice(0,10);
  transaction(()=>{
   if(day!==lastClean)clean.run(day);
   for(const [page,metric,ms] of samples){
    const step=ms<=3000?25:ms<=10000?100:1000;
    add.run(day,country,edge,page,metric,Math.ceil(ms/step)*step);
   }
  });
  lastClean=day;
  return {country,edge};
 }
 function report({from,to}){
  const groups=new Map();
  for(const row of read.iterate(from,to)){
   const {country,edge,page,metric,ms,n}=row;
   const key=[country,edge,page,metric].join('/');
   if(!groups.has(key))groups.set(key,{country,edge,page,metric,bins:[]});
   groups.get(key).bins.push([ms,n]);
  }
  return [...groups.values()];
 }
 return {record,report,prune};
}
