import { useEffect, useRef, useState } from 'react';
import type { ReactNode, FormEvent } from 'react';
export function Modal({title,children,onClose}:{title:string,children:ReactNode,onClose:()=>void}) {
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current!;d.showModal();return()=>{d.close();};},[]);
 return <dialog ref={ref} onCancel={onClose} aria-label={title}><div className="modal-head"><h2>{title}</h2><button type="button" className="icon" onClick={onClose} aria-label="Sluiten">×</button></div>{children}</dialog>;
}
export function Field({label,children}:{label:string,children:ReactNode}){return <label className="field"><span>{label}</span>{children}</label>;}
export function Form({children,onSubmit}:{children:ReactNode,onSubmit:(data:FormData)=>void|Promise<void>}){
 const [error,setError]=useState('');
 return <form onSubmit={async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();setError('');try{await onSubmit(new FormData(e.currentTarget));}catch{setError('Opslaan niet gelukt. Controleer de ingevoerde waarden; pagina’s mogen het totaal niet overschrijden.');}}}>{children}{error&&<p role="alert" className="error">{error}</p>}</form>;
}
export const text=(f:FormData,k:string)=>String(f.get(k)||'').trim();
export function Empty({children}:{children:ReactNode}){return <div className="empty">{children}</div>;}
export function Menu({children}:{children:ReactNode}){return <details className="menu"><summary aria-label="Meer acties">•••</summary><div>{children}</div></details>;}
export function Delete({onClick,label='Verwijderen'}:{onClick:()=>void,label?:string}){return <button type="button" className="danger" onClick={()=>{if(confirm('Weet je zeker dat je dit wilt verwijderen?'))onClick();}}>{label}</button>;}
