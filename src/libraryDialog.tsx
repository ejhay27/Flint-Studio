import React,{useLayoutEffect,useRef} from 'react';
import {X} from 'lucide-react';

// Native modal containment plus explicit restoration. Ignore stale close events
// from StrictMode's effect replay after the same dialog has already reopened.
export default function LibraryDialog({title,children,onClose}:{title:string;children:React.ReactNode;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  const opener=useRef(document.activeElement as HTMLElement|null);
  useLayoutEffect(()=>{
    const d=ref.current;if(d&&!d.open)d.showModal();
    return()=>{d?.close();if(opener.current?.isConnected)opener.current.focus()};
  },[]);
  return <dialog ref={ref} className="library-dialog" aria-label={title}
    onCancel={e=>{e.preventDefault();onClose()}}
    onClose={e=>{if(!e.currentTarget.open)onClose()}}>
    <div className="library-dialog-head"><h2>{title}</h2><button type="button" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><X size={18}/></button></div>
    {children}
  </dialog>;
}
