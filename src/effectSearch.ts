import type {EffectDefinition} from './effects';
const normalize=(value:string)=>value.toLowerCase().replace(/[-_\/]+/g,' ').trim();
const aliases:Record<string,string>={
 'frame-echo':'ghost trail afterimage','time-trail':'afterimage motion trail','depth-fog':'haze atmosphere distance','color-despill':'green screen spill key','chroma-key':'green screen bluescreen remove background',
 'lens-bokeh-blur':'aperture focus defocus','radial-spin-blur':'rotation spin circular','radial-zoom-blur':'zoom motion speed','alpha-erode':'choke shrink matte','alpha-expand':'dilate grow matte','alpha-feather':'soften matte edge','backdrop-light-wrap':'composite background edge light','noise-disintegrate':'dissolve breakup','highlight-rolloff':'highlight shoulder compression','film-gate-weave':'film jitter shake','holographic-foil':'iridescent rainbow','unsharp-mask':'sharpen detail'
};
export function filterEffects(effects:EffectDefinition[],query:string,category:string,favorites:string[],recent:string[],kind?:string,compatibleOnly=false,sort:'library'|'name'='library'){
 const q=normalize(query),terms=q.split(/\s+/).filter(Boolean);
 const rows=effects.map((f,index)=>{
  if(category==='Favorites'&&!favorites.includes(f.id)||category==='Recent'&&!recent.includes(f.id)||!['All','Favorites','Recent'].includes(category)&&f.category!==category)return null;
  if(compatibleOnly&&kind&&!f.kinds.includes(kind))return null;
  const name=normalize(f.name),id=normalize(f.id),cat=normalize(f.category),extra=normalize([f.description,aliases[f.id]||'',...f.params.map(p=>p.label)].join(' '));
  const hay=[name,id,cat,extra].join(' ');
  if(!terms.every(t=>hay.includes(t)))return null;
  const score=!q?0:name===q||id===q?1000:name.startsWith(q)?500:terms.reduce((sum,t)=>sum+(name.split(/\s+/).includes(t)?40:name.includes(t)?20:cat.includes(t)?8:2),0);
  return {f,index,score};
 }).filter((r):r is NonNullable<typeof r>=>r!==null);
 return rows.sort((a,b)=>b.score-a.score||(category==='Recent'?recent.indexOf(a.f.id)-recent.indexOf(b.f.id):sort==='name'?a.f.name.localeCompare(b.f.name):a.index-b.index)).map(r=>r.f);
}
export function validEffectIds(value:unknown,defs:EffectDefinition[],limit=defs.length):string[]{
 if(!Array.isArray(value))return [];
 const known=new Set(defs.map(d=>d.id));
 return [...new Set(value.filter((id):id is string=>typeof id==='string'&&known.has(id)))].slice(0,limit);
}
