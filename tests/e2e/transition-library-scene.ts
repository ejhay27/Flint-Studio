import {sceneMaskGlow} from './scenes';

const artwork=(incoming:boolean)=>`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g"><stop stop-color="${incoming?'#183c9b':'#c82a35'}"/><stop offset="1" stop-color="${incoming?'#e3b128':'#23bda5'}"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><path d="${incoming?'M35 20h210v19H35zM60 50h27v100H60z':'M20 10H80V150H20zM120 20h30v40h-30zM170 90h100v15H170z'}" fill="${incoming?'#ff78ca':'#18ff36'}"/><circle cx="${incoming?245:220}" cy="${incoming?125:55}" r="23" fill="#fff"/><path d="${incoming?'M110 10L300 80':'M10 170L300 130'}" stroke="#101020" stroke-width="7"/></svg>`;

/** Reusable matched screenshot state: 1366×900 viewport, frame13 (ruler x52). */
export const transitionLibrarySeekFrame=13;
export const transitionLibraryScene={
  ...sceneMaskGlow,name:'Transition library proof',width:320,height:180,duration:4,transitions:[],
  layers:[false,true].map(incoming=>({
    ...sceneMaskGlow.layers[0],id:incoming?'incoming':'outgoing',name:incoming?'Incoming':'Outgoing',
    kind:'image',src:'data:image/svg+xml;base64,'+Buffer.from(artwork(incoming)).toString('base64'),
    x:160,y:90,z:0,scale:2,rotation:0,masks:[],effects:[],keys:[],start:0,duration:120,
  })),
};
