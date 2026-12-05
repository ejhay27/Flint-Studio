import type {PixelFrame,TemporalSink} from './cinematic';
type CoreExports={
 memory:WebAssembly.Memory;
 flint_abi_version:()=>number;
 flint_begin:(w:number,h:number)=>number;
 flint_buffer_ptr:()=>number;
 flint_buffer_len:()=>number;
 flint_add:()=>number;
 flint_finish:()=>number;
 flint_release:()=>void;
};
export type TemporalFactory=(width:number,height:number)=>TemporalSink;
/** Optional local build artifact. No remote model/API, no native code execution
 * through the browser. One instance per export, released after its final frame. */
export async function loadNativeTemporalFactory():Promise<TemporalFactory|undefined>{
 if(typeof WebAssembly==='undefined'||typeof document==='undefined')return;
 try{
  const url=new URL('flint-core.wasm',document.baseURI);
  const response=await fetch(url,{credentials:'same-origin',mode:'same-origin'});
  if(!response.ok)return;
  const bytes=await response.arrayBuffer();
  if(bytes.byteLength>4*1024*1024)return;
  const {instance}=await WebAssembly.instantiate(bytes,{});
  const e=instance.exports as unknown as CoreExports;
  if(!(e.memory instanceof WebAssembly.Memory)||e.flint_abi_version()!==1||typeof e.flint_release!=='function')return;
  let busy=false;
  return (width,height)=>{
   if(busy)throw Error('Rust temporal core is already in use');
   if(e.flint_begin(width,height)!==1)throw Error('Rust temporal core could not allocate frame buffers');
   busy=true;let released=false;
   const view=()=>{if(released)throw Error('Rust temporal session released');const len=e.flint_buffer_len();if(len!==width*height*4)throw Error('Rust temporal buffer length mismatch');return new Uint8Array(e.memory.buffer,e.flint_buffer_ptr(),len)};
   return {
    add(frame:PixelFrame){if(frame.width!==width||frame.height!==height||frame.data.length!==width*height*4)throw Error('Invalid temporal sample');view().set(frame.data);if(e.flint_add()!==1)throw Error('Rust temporal sample rejected')},
    finish(){if(released||e.flint_finish()!==1)throw Error('Rust temporal output unavailable');return {width,height,data:view().slice()}},
    dispose(){if(!released){released=true;try{e.flint_release()}finally{busy=false}}}
   };
  };
 }catch{return undefined}
}
