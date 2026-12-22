import {useEffect,useRef} from 'react'
import {X} from 'lucide-react'
export function Modal({title,close,children}){
 const ref=useRef(null)
 useEffect(()=>{const el=ref.current;el.showModal();return()=>el.close()},[])
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
  <div className="modal"><div className="modalHead"><h2>{title}</h2><button className="plain icon" aria-label="Close" onClick={close}><X/></button></div>{children}</div>
 </dialog>
}
