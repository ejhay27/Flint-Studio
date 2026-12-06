/** Parse local SRT and basic WebVTT into editable, timed caption layers.
 * No network or speech recognition; captions are user-supplied text. */
export type CaptionCue={start:number;end:number;text:string};
const stamp=(s:string)=>{
 const parts=s.replace(',','.').split(':').map(Number);
 if(parts.length<2||parts.length>3||parts.some(n=>!Number.isFinite(n)||n<0))return NaN;
 const seconds=parts.pop()!,minutes=parts.pop()!,hours=parts.pop()||0;
 if(seconds>=60||minutes>=60)return NaN;
 return hours*3600+minutes*60+seconds;
};
export function parseCaptions(input:string):CaptionCue[]{
 if(input.length>2_000_000)throw new Error('Subtitle file exceeds 2 MB text limit');
 const clean=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 const blocks=clean.split(/\n[ \t]*\n/),out:CaptionCue[]=[];
 for(const block of blocks){
  const lines=block.split('\n');
  if(/^(WEBVTT|NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/.test(lines[0]))continue;
  const i=lines.findIndex(l=>l.includes('-->'));if(i<0)continue;
  const m=lines[i].match(/^\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})(?:\s.*)?$/);
  if(!m)throw new Error('Invalid subtitle timing: '+lines[i]);
  const start=stamp(m[1]),end=stamp(m[2]),text=lines.slice(i+1).join('\n').replace(/<\/?(?:b|i|u|c(?:\.[^>]+)?|v(?:\s[^>]+)?|lang(?:\s[^>]+)?)>/gi,'').trim();
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw new Error('Invalid subtitle interval');
  if(text){if(out.length>=2000)throw new Error('Subtitle import is limited to 2000 cues');out.push({start,end,text})}
 }
 if(!out.length)throw new Error('No valid subtitle cues found');
 return out.sort((a,b)=>a.start-b.start);
}
export function captionFrames(cues:CaptionCue[],fps:number,total:number){
 if(!Number.isFinite(fps)||fps<=0||!Number.isFinite(total)||total<1)throw new Error('Invalid composition timebase');
 return cues.flatMap(c=>{const start=Math.max(0,Math.round(c.start*fps)),end=Math.min(total,Math.max(start+1,Math.round(c.end*fps)));return start<end?[{text:c.text,start,duration:end-start}]:[]});
}
