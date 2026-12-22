/* Docks the question list before the content is drawn, if the student keeps it beside the page (the default): the
   page's bundled script runs too late for that, so the page would appear without it and then jump sideways, and a
   page transition would show that jump. Runs at the top of the content, where .canvas is already open, so the window
   can line up with it at once. An inline script on the paper and topic pages (add its hash to the page's CSP).
   The same rule and the same saved choices as explorerDock.ts; change both together. It also sets the question size
   the student picked (cropSize.ts) for the same reason: set later, the question would jump to its new size. */
import { DOCK_MIN } from '../../components/ui/sidebar/dock';

export const EX_BOOT = `(function(){var r=document.documentElement,off=false,w=0;try{off=localStorage.getItem('arsenal-paper-tree-hidden')==='true'||localStorage.getItem('arsenal-paper-tree-mode')==='"drop"';w=parseInt(localStorage.getItem('arsenal-paper-tree-w'),10);var z=parseFloat(localStorage.getItem('arsenal-question-size'));if(z>1&&z<=1.5)r.style.setProperty('--crop-z',String(z))}catch(e){}if(w>0)r.style.setProperty('--ex-want',w+'px');if(w>330)r.setAttribute('data-ex-wide','');if(off||r.getAttribute('data-surface')!=='desktop'||innerWidth<${DOCK_MIN.left})return;r.setAttribute('data-explorer','');var c=document.querySelector('.flat .canvas');if(c)r.style.setProperty('--ex-top',c.getBoundingClientRect().top+'px')})()`;
