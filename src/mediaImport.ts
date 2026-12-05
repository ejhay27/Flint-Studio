/** Classify local picker files even when Android supplies no MIME type. */
export type MediaKind='image'|'video'|'audio';
export function classifyMedia(name:string,mime:string):MediaKind|undefined{
 const type=mime.toLowerCase(),ext=name.split('.').pop()?.toLowerCase()||'';
 if(type.startsWith('image/')||/^(png|jpe?g|webp|gif|bmp|avif|svg|heic|heif)$/.test(ext))return 'image';
 if(type.startsWith('video/')||/^(mp4|mov|m4v|webm|mkv|3gp|avi)$/.test(ext))return 'video';
 if(type.startsWith('audio/')||/^(wav|mp3|ogg|m4a|aac|flac|opus)$/.test(ext))return 'audio';
}
export function importLimit(kind:MediaKind,mobile:boolean){
 return (mobile?(kind==='image'?32:kind==='audio'?48:256):1024)*1024*1024;
}
/** Common raster headers, read before invoking the decoder; unknown formats
 * are validated after decode instead. JPEG scans bounded header bytes. */
export function rasterDimensions(bytes:Uint8Array):{width:number;height:number}|undefined{
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(bytes.length>=24&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(12)===0x49484452)return {width:v.getUint32(16),height:v.getUint32(20)};
 if(bytes.length>=10&&String.fromCharCode(...bytes.subarray(0,3))==='GIF')return {width:v.getUint16(6,true),height:v.getUint16(8,true)};
 if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216){
  let p=2;
  while(p+3<bytes.length){
   if(bytes[p++]!==255)break;while(bytes[p]===255)p++;
   const marker=bytes[p++];if(marker===0xd9||marker===0xda)break;
   if(marker===0x01||marker>=0xd0&&marker<=0xd7)continue;
   if(p+2>bytes.length)break;const n=v.getUint16(p);if(n<2||p+n>bytes.length)break;
   if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&n>=7)return {width:v.getUint16(p+5),height:v.getUint16(p+3)};
   p+=n;
  }
 }
}
export function validateRaster(w:number,h:number,mobile:boolean){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)throw Error('Image has invalid dimensions');
 if(mobile&&(w>8192||h>8192||w*h>16000000))throw Error('Image exceeds Android alpha limit (16 megapixels). Resize a copy and import it again.');
}
export async function inspectImage(file:Blob,mobile:boolean){
 const head=rasterDimensions(new Uint8Array(await file.slice(0,262144).arrayBuffer()));if(head)validateRaster(head.width,head.height,mobile);
 const url=URL.createObjectURL(file),image=new Image();
 try{
  await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Image decode timed out')),15000);image.onload=()=>{clearTimeout(timer);resolve()};image.onerror=()=>{clearTimeout(timer);reject(Error('Unsupported or damaged image'))};image.src=url});
  validateRaster(image.naturalWidth,image.naturalHeight,mobile);
 }finally{image.onload=image.onerror=null;image.removeAttribute('src');URL.revokeObjectURL(url)}
}
export async function inspectMediaDuration(file:Blob,kind:'video'|'audio'){
 const url=URL.createObjectURL(file),el=document.createElement(kind);el.preload='metadata';el.muted=true;
 try{
  return await new Promise<number>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Media metadata timed out')),15000);el.onloadedmetadata=()=>{clearTimeout(timer);if(!Number.isFinite(el.duration)||el.duration<=0)reject(Error('Invalid media duration'));else resolve(el.duration)};el.onerror=()=>{clearTimeout(timer);reject(Error('Unsupported or damaged '+kind))};el.src=url});
 }finally{el.onloadedmetadata=el.onerror=null;el.removeAttribute('src');el.load();URL.revokeObjectURL(url)}
}
