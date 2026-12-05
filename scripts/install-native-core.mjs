import {copyFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const source=new URL('native/target/wasm32-unknown-unknown/release/flint_core.wasm',root);
const dest=new URL('public/flint-core.wasm',root);
await mkdir(new URL('public/',root),{recursive:true});
await copyFile(source,dest);
console.log('Installed local Rust WASM core:',fileURLToPath(dest));
