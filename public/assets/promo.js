'use strict';
(() => {
  const promo = document.querySelector('#promo-dialog');
  if (!promo) return;
  let pending = false;
  let dismissed = false;
  const open = () => {
    if (promo.open || document.querySelector('dialog[open]')) return false;
    if (typeof promo.showModal === 'function') promo.showModal();
    else { promo.setAttribute('open',''); promo.setAttribute('role','dialog'); promo.setAttribute('aria-modal','true'); }
    return true;
  };
  const close = () => {
    dismissed = true;
    pending = false;
    if (typeof promo.close === 'function') promo.close();
    else promo.removeAttribute('open');
  };
  promo.querySelector('[data-promo-close]')?.addEventListener('click',close);
  promo.querySelector('a.button')?.addEventListener('click',()=>{ dismissed=true; pending=false; });
  promo.addEventListener('cancel',()=>{ dismissed=true; pending=false; });
  promo.addEventListener('click',event=>{ if(event.target===promo) close(); });
  document.querySelectorAll('[data-promo-open]').forEach(button=>button.addEventListener('click',()=>{ if(!promo.open) open(); }));
  // Show once per homepage visit. If another dialog is open, wait for it to close.
  if (document.body.dataset.page === 'home') {
    setTimeout(()=>{ if(!dismissed && !open()) pending=true; },2200);
    document.addEventListener('close',event=>{
      if(event.target!==promo && pending && !dismissed) setTimeout(()=>{ if(open()) pending=false; },0);
    },true);
  }
})();
