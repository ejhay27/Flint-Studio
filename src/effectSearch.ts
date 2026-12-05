import type {EffectDefinition} from './effects';
export function filterEffects(effects:EffectDefinition[],query:string,category:string,favorites:string[],recent:string[],kind?:string,compatibleOnly=false){
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const rows=effects.filter(f=>{
  if(category==='Favorites'&&!favorites.includes(f.id)||category==='Recent'&&!recent.includes(f.id)||!['All','Favorites','Recent'].includes(category)&&f.category!==category)return false;
  if(compatibleOnly&&kind&&!f.kinds.includes(kind))return false;
  const hay=[f.name,f.category,f.description,...f.params.map(p=>p.label)].join(' ').toLowerCase();
  return terms.every(t=>hay.includes(t));
 });
 return category==='Recent'?rows.sort((a,b)=>recent.indexOf(a.id)-recent.indexOf(b.id)):rows;
}
