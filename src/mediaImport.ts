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
 // WebP files can contain huge canvases despite small compressed sizes.
 if(bytes.length>=20&&v.getUint32(0)===0x52494646&&v.getUint32(8)===0x57454250){
  const chunk=v.getUint32(12),size=v.getUint32(16,true);
  if(chunk===0x56503858&&size===10&&bytes.length>=30){
   const u24=(p:number)=>bytes[p]+bytes[p+1]*256+bytes[p+2]*65536;
   return {width:1+u24(24),height:1+u24(27)};
  }
  if(chunk===0x5650384c&&size>=5&&bytes.length>=25&&bytes[20]===0x2f){
   const bits=v.getUint32(21,true);
   return {width:1+(bits&0x3fff),height:1+((bits>>>14)&0x3fff)};
  }
  if(chunk===0x56503820&&size>=10&&bytes.length>=30&&(bytes[20]&1)===0&&bytes[23]===0x9d&&bytes[24]===1&&bytes[25]===0x2a)
   return {width:v.getUint16(26,true)&0x3fff,height:v.getUint16(28,true)&0x3fff};
 }
 // Windows BMP and OS/2 core headers. Negative Windows height means top-down.
 if(bytes.length>=18&&bytes[0]===0x42&&bytes[1]===0x4d){
  const dib=v.getUint32(14,true);
  if(dib===12&&bytes.length>=22)return {width:v.getUint16(18,true),height:v.getUint16(20,true)};
  if([40,52,56,108,124].includes(dib)&&bytes.length>=26)return {width:v.getInt32(18,true),height:Math.abs(v.getInt32(22,true))};
 }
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
