import {createHash} from "node:crypto";
let busy=false;
export async function receiptImage(data,fail){
  if(typeof data!=="string"||data.length>2800000||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(data))fail(400,"Invalid receipt image");
  if(busy)fail(429,"OCR busy");
  busy=true;
  let worker;
  try{
    const {default:sharp}=await import("sharp");
    const bytes=Buffer.from(data.split(",")[1],"base64");
    const image=sharp(bytes,{limitInputPixels:16000000,failOn:"error"});
    const meta=await image.metadata();
    if(!["png","jpeg","webp"].includes(meta.format))fail(400,"Unsupported receipt");
    const clean=await image.rotate().resize({width:2000,height:2600,fit:"inside",withoutEnlargement:true}).flatten({background:"white"}).png().toBuffer();
    const preview=await sharp(clean).resize({width:1400,withoutEnlargement:true}).jpeg({quality:85}).toBuffer();
    const result={digest:createHash("sha256").update(clean).digest("hex"),preview,hash:null};
    try{
      const {createWorker}=await import("tesseract.js");
      const {default:eng}=await import("@tesseract.js-data/eng");
      worker=await createWorker("eng",1,{langPath:eng.langPath,cacheMethod:"none",gzip:true});
      await worker.setParameters({tessedit_pageseg_mode:"6"});
      const {data:{text}}=await worker.recognize(clean);
      result.fragments=text.split(/\r?\n/).map(line=>line.toLowerCase().replace(/\s/g,"").replace(/[oil]/g,x=>x==="o"?"0":"1")).filter(line=>line.length>=24&&line.length<=90).slice(0,8);
      const found=text.match(/(?:^|[^a-z0-9])(?:0x)?([a-f0-9]{64})(?![a-z0-9])/i);
      result.hash=found?.[1]?.toLowerCase()||null;
      if(!result.hash){
        await worker.setParameters({tessedit_char_whitelist:"0123456789abcdefABCDEFx"});
        const retry=await worker.recognize(clean);
        result.hash=retry.data.text.match(/^(?:0x)?([a-f0-9]{64})$/im)?.[1]?.toLowerCase()||null;
      }
    }catch{ /* Always allow a finance review if recognition fails. */ }
    return result;
  }catch{fail(400,"Cannot decode receipt");}
  finally{busy=false;if(worker)await worker.terminate();}
}
