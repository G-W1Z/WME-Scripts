// ==UserScript==
// @name         WME Sharp Curve Shortcut
// @namespace    vince.wme.sharp-curve-shortcut
// @version      1.0.6
// @description  Shift+X opens the native Sharp Curve hazard drawing tool; never places or saves an edit.
// @match        https://www.waze.com/*editor*
// @match        https://beta.waze.com/*editor*
// @exclude      https://*.waze.com/editor/sdk/*
// @exclude      https://*.waze.com/user/editor*
// @exclude      https://*.waze.com/discuss/*
// @grant        unsafeWindow
// @run-at       document-start
// @author       G_W1Z
// @license      MIT
// @homepageURL  https://github.com/G-W1Z/WME-Scripts
// @supportURL   https://github.com/G-W1Z/WME-Scripts/issues
// @grant        GM_xmlhttpRequest
// @grant        GM_info
// @connect      api.greasyfork.org
// ==/UserScript==
(function(){
 'use strict';
 const SCRIPT='WME Sharp Curve Shortcut', ID='vince-sharp-curve-draw';
 const MENU_ITEM='wz-menu-item,wz-menu-sub-menu,[role="menuitem"],.wz-menu-item,.wz-menu-sub-menu';
 const BUTTON='wz-button,button,[role="button"],[aria-haspopup="menu"],[aria-haspopup="true"]';
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const normalize=s=>String(s||'').replace(/\s+/g,' ').trim().toLowerCase();
 const curveLabels=new Set(['sharp curve','dangerous curve','add sharp curve','add new sharp curve','add dangerous curve','add new dangerous curve']);
 const hazardLabels=new Set(['hazard','hazards','permanent hazard','permanent hazards']);
 const createLabels=new Set(['create','create new','add','add new','add new object','draw','draw new']);
 const parent=e=>e?.assignedSlot||e?.parentElement||e?.getRootNode?.()?.host||null;
 function closestDeep(e,selector){const used=new Set();for(;e&&!used.has(e);e=parent(e)){used.add(e);if(e.matches?.(selector))return e;}return null;}
 function allDeep(root,selector){
   const out=[],seen=new Set();
   function walk(r){if(!r||seen.has(r))return;seen.add(r);if(r.matches?.(selector))out.push(r);
     for(const e of r.querySelectorAll?.(selector)||[])out.push(e);
     for(const e of r.querySelectorAll?.('*')||[]){if(e.shadowRoot)walk(e.shadowRoot);}
     if(r.shadowRoot)walk(r.shadowRoot);
   }
   walk(root);return [...new Set(out)];
 }
 function labelMatches(e,set){
   const labels=[e.getAttribute?.('aria-label'),e.getAttribute?.('title'),e.getAttribute?.('label'),e.textContent,
     e.shadowRoot?.querySelector?.('.label,.menu-item-label,[part="label"]')?.textContent,
     [...(e.childNodes||[])].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' '),
     ...[...(e.children||[])].filter(n=>!n.matches?.('wz-menu,wz-menu-item,wz-menu-sub-menu,[role="menu"]')&&!n.querySelector?.('wz-menu-item,wz-menu-sub-menu,[role="menuitem"]')).map(n=>n.textContent)];
   return labels.some(s=>set.has(normalize(s)));
 }
 function visible(e){
   if(!e?.isConnected)return false;
   const rect=e.getBoundingClientRect(),cs=getComputedStyle(e);
   if(!rect.width||!rect.height||cs.visibility==='hidden'||cs.display==='none'||!e.getClientRects().length)return false;
   return !closestDeep(e,'[hidden],[aria-hidden="true"],[inert]');
 }
 function disabled(e){return !!closestDeep(e,'[disabled],[aria-disabled="true"]')||e.disabled===true;}
 function unique(items){const a=[...new Set(items)];return a.length===1?a[0]:null;}
 function findMenuItem(doc,labels){
   const found=allDeep(doc,MENU_ITEM).filter(e=>visible(e)&&!disabled(e)&&labelMatches(e,labels));
   // Prefer Waze menu component rather than its inner role/class duplicate.
   const hosts=found.filter(e=>e.matches('wz-menu-item,wz-menu-sub-menu'));
   return unique(hosts.length?hosts:found);
 }
 function findCreate(doc){
   const area=doc.querySelector('#drawer')||doc.querySelector('#app-head');
   if(!area)return null;
   const items=allDeep(area,BUTTON).filter(e=>visible(e)&&!disabled(e)&&!closestDeep(e,MENU_ITEM));
   const plus=items.filter(e=>e.querySelector?.('.w-icon-plus')&&!closestDeep(e,'.zoom-bar-container,#overlay-buttons,#map,.olMap'));
   const named=items.filter(e=>labelMatches(e,createLabels));
   const containers=items.filter(e=>closestDeep(e,'[class*="menuContainer--"]')&&e.matches('[aria-haspopup="menu"],[aria-haspopup="true"]'));
   // Never choose one of several unrelated plus/menu controls.
   return unique(plus)||unique(named)||unique(containers);
 }
 function activateClick(e){
   if(!e||!visible(e)||disabled(e))return false;
   const face=e.shadowRoot?.querySelector?.('button:not([disabled]),[role="menuitem"],[role="button"],.wz-menu-item');
   (face&&visible(face)&&!disabled(face)?face:e).click();return true;
 }
 function hover(e){
   const face=e.shadowRoot?.querySelector?.('.wz-menu-sub-menu,button,[role="menuitem"]');
   for(const target of [e,face].filter(Boolean)){
     target.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,composed:true}));
     target.dispatchEvent(new MouseEvent('mouseenter',{bubbles:false,composed:true}));
   }
 }
 function editingTarget(e){return !!closestDeep(e,'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="dialog"],[aria-modal="true"]');}
 function notify(msg){console.warn('['+SCRIPT+'] '+msg);
   const old=document.getElementById('vince-curve-shortcut-toast');old?.remove();
   const el=document.createElement('div');el.id='vince-curve-shortcut-toast';el.setAttribute('role','status');el.textContent=msg;
   Object.assign(el.style,{position:'fixed',bottom:'44px',left:'50%',transform:'translateX(-50%)',background:'#243747',color:'#fff',padding:'12px 16px',borderRadius:'7px',zIndex:'2147483647',maxWidth:'90vw',font:'14px system-ui',boxShadow:'0 2px 10px #0005',pointerEvents:'none'});
   document.body.appendChild(el);setTimeout(()=>el.remove(),5000);
 }
 async function waitFor(get,delay=650){
   const deadline=Date.now()+delay;do{const el=get();if(el)return el;await sleep(50);}while(Date.now()<deadline);return null;
 }
 // Conceal the native menus without removing them from layout or changing
 // their hit testing, visibility, focus, or event handlers.
 function concealMenus(doc){
   const css='wz-menu,wz-menu-item,wz-menu-sub-menu,[role="menu"],[role="menuitem"],.wz-menu-item,.wz-menu-sub-menu{opacity:0!important;}';
   const styles=new Map();
   let ended=false;
   function cover(root){
     if(!root||styles.has(root)||ended)return;
     const style=doc.createElement('style');
     style.textContent=css;
     const container=root===doc?(doc.head||doc.documentElement):root;
     if(!container)return;
     // Only scope to the document and roots that actually contain relevant controls.
     container.appendChild(style);styles.set(root,style);
   }
   function coverControl(el){
     const seen=new Set();
     for(let p=el;p&&!seen.has(p);p=parent(p)){
       seen.add(p);cover(p.getRootNode?.());
       if(p.shadowRoot)cover(p.shadowRoot);
     }
   }
   function restore(){
     if(ended)return;ended=true;
     for(const style of styles.values())style.remove();
     styles.clear();
     doc.removeEventListener('pointerdown',onPointer,true);
   }
   function onPointer(event){if(event.isTrusted)restore();}
   cover(doc);
   doc.addEventListener('pointerdown',onPointer,true);
   return {coverControl,restore};
 }
 function makeActivator(doc,sdk,dependencies={}){
   const find=dependencies.findMenuItem||findMenuItem,create=dependencies.findCreate||findCreate;
   const click=dependencies.click||activateClick,enter=dependencies.hover||hover,wait=dependencies.wait||waitFor;
   const warn=dependencies.notify||notify, editTarget=dependencies.editingTarget||editingTarget;
   const conceal=dependencies.conceal||concealMenus;
   let busy=false;
   return async function(){
     if(busy||editTarget(doc.activeElement))return false;busy=true;
     let mask=null, dispatched=false;
     try{
       if(await sdk?.Editing?.isDrawingInProgress?.())return false;
       if(await sdk?.Editing?.isEditingAllowed?.()===false){warn('Editing is unavailable in the current WME mode.');return false;}
       let item=find(doc,curveLabels);
       if(item)return click(item); // Already-open manual menu: do not hide it.
       mask=conceal(doc);
       let hazard=find(doc,hazardLabels);
       if(!hazard){
         const trigger=create(doc);
         if(!trigger){warn('Sharp Curve menu not found. Open the Create menu and press Shift+X again.');return false;}
         mask.coverControl(trigger);
         enter(trigger);hazard=await wait(()=>find(doc,hazardLabels),300);
         if(!hazard){click(trigger);hazard=await wait(()=>find(doc,hazardLabels));}
       }
       if(!hazard){warn('Hazard submenu not found. Open Create > Hazard and press Shift+X again.');return false;}
       mask.coverControl(hazard);
       enter(hazard);item=await wait(()=>find(doc,curveLabels),350);
       if(!item){click(hazard);item=await wait(()=>find(doc,curveLabels));}
       if(!item){warn('Sharp Curve option unavailable. Check editing permissions and the Hazard menu.');return false;}
       mask.coverControl(item);
       dispatched=click(item);return dispatched;
     }catch(error){console.error('['+SCRIPT+']',error);warn('Could not activate Sharp Curve. Use the native Create > Hazard menu.');return false;}
     finally{
       if(mask){
         // Let the normal native close animation settle before removing the mask.
         try{if(dispatched)await sleep(220);}finally{mask.restore();}
       }
       busy=false;
     }
   }
 }
 function keyboardOverride(target, doc, run){
   let held=false;
   function isX(event){return event.code==='KeyX'||String(event.key).toLowerCase()==='x';}
   function block(event){event.preventDefault();event.stopImmediatePropagation();}
   target.addEventListener('keydown',event=>{
     if(!isX(event))return;
     if(event.repeat){if(held)block(event);return;}
     held=false;
     if(!event.shiftKey||event.ctrlKey||event.altKey||event.metaKey)return;
     if(event.defaultPrevented||event.isComposing||doc.readyState==='loading'||
       (event.composedPath?.()||[event.target]).some(editingTarget)||editingTarget(doc.activeElement))return;
     held=true;block(event);void run();
   },true);
   // Block subsequent events from the same press, including when Shift is released first.
   target.addEventListener('keypress',event=>{if(held&&isX(event))block(event);},true);
   target.addEventListener('keyup',event=>{if(held&&isX(event)){block(event);held=false;}},true);
   target.addEventListener('blur',()=>{held=false;});
 }
 async function getSdk(page,timeout=10000){
   const deadline=Date.now()+timeout;
   while(Date.now()<deadline){
     // The page promise may exist before the SDK factory is exposed.
     if(page.SDK_INITIALIZED){
       const remain=Math.max(0,deadline-Date.now());
       const ready=await Promise.race([Promise.resolve(page.SDK_INITIALIZED).then(()=>true,()=>false),sleep(remain).then(()=>false)]);
       if(!ready)return null;
     }
     if(typeof page.getWmeSdk==='function'){
       try{return await page.getWmeSdk({scriptId:ID,scriptName:SCRIPT,mode:'async'});}
       catch(e){console.warn('['+SCRIPT+'] SDK factory unavailable yet',e);}
     }
     await sleep(250);
   }
   return null;
 }
 async function init(){
   const page=typeof unsafeWindow!=='undefined'?unsafeWindow:window;
   if(page.__vinceSharpCurveShortcut)return;
   page.__vinceSharpCurveShortcut=true;
   let sdk=null;
   // The user explicitly chose to override native Shift+X. Install capture immediately,
   // without removing or altering WME's native assignment. Other shortcuts are untouched.
   const guard={Editing:{
     isDrawingInProgress:()=>sdk?.Editing?.isDrawingInProgress?.(),
     isEditingAllowed:()=>sdk?.Editing?.isEditingAllowed?.()
   }};
   keyboardOverride(window,document,makeActivator(document,guard));
   console.info('['+SCRIPT+'] Shift+X override active (Narrow Bridge keyboard shortcut intercepted).');
   if(document.readyState==='loading')await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
   try{sdk=await getSdk(page);if(sdk)console.info('['+SCRIPT+'] SDK editing guards available');}
   catch(e){console.warn('['+SCRIPT+'] SDK unavailable; native menu shortcut remains active',e);}
 }
 if(typeof module==='object'&&module.exports){module.exports={makeActivator,normalize,curveLabels,hazardLabels,getSdk,keyboardOverride};return;}
 void init();
})();

// G_W1Z update notification — independent of the WME editing functionality.
(() => {
  'use strict';
  const SCRIPT_ID = 612622;
  const SCRIPT_NAME = "WME Sharp Curve Shortcut";
  const API = 'https://api.greasyfork.org/en/scripts/' + SCRIPT_ID + '.json';
  const INSTALL_PAGE = 'https://greasyfork.org/en/scripts/' + SCRIPT_ID;
  const STACK_ID = 'gw1z-script-update-stack';
  const CHECKED = 'data-gw1z-update-checked-' + SCRIPT_ID;
  const DISMISSED = 'gw1z-update-dismissed-' + SCRIPT_ID;

  // Numeric dotted versions, including date-based versions; ignore malformed data.
  function newer(remote, current) {
    const valid = v => typeof v === 'string' && /^\d{1,15}(?:\.\d{1,15}){0,7}$/.test(v);
    if (!valid(remote) || !valid(current)) return false;
    const a = remote.split('.').map(Number), b = current.split('.').map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const diff = (a[i] || 0) - (b[i] || 0);
      if (diff) return diff > 0;
    }
    return false;
  }

  function installURL(value) {
    try {
      const url = new URL(value);
      // Never navigate to an arbitrary URL returned by a remote service.
      if (url.origin === 'https://update.greasyfork.org' &&
          url.pathname.startsWith('/scripts/' + SCRIPT_ID + '/') &&
          url.pathname.endsWith('.user.js') && !url.username && !url.password) {
        return url.href;
      }
    } catch { /* use the known listing instead */ }
    return INSTALL_PAGE;
  }

  function show(version, url) {
    try {
      if (sessionStorage.getItem(DISMISSED) === version) return;
    } catch { /* session storage unavailable: still show once per page */ }
    let host = document.getElementById(STACK_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = STACK_ID;
      Object.assign(host.style, {
        position: 'fixed', top: '72px', left: '50%',
transform: 'translateX(-50%)',
        width: 'min(500px, calc(100vw - 32px))',
        maxHeight: 'calc(100vh - 88px)', zIndex: '2147483646',
        pointerEvents: 'none'
      });
      const shadow = host.attachShadow({mode: 'open'});
      const style = document.createElement('style');
      style.textContent = `
        :host { all: initial; }
        .stack { display: grid; gap: 8px; }
        .notice { box-sizing: border-box; display: flex; align-items: center;
          gap: 12px; color: #fff; background: rgba(34,139,171,.96);
          padding: 15px 16px; border-radius: 2px;
          box-shadow: 0 2px 8px #0003; font: 14px/1.45 Arial,sans-serif;
          pointer-events: auto; position: relative; }
        .symbol { flex: 0 0 21px; width: 21px; height: 21px; border-radius: 50%;
          background: #eaf4f6; color: #2588a4; font: bold 15px/21px Georgia,serif;
          text-align: center; }
        .copy { min-width: 0; flex: 1; padding-right: 24px; }
        .name { display: block; font-weight: 700; }
        a { color: inherit; text-decoration: underline; font-weight: 600; }
        button { position: absolute; top: 8px; right: 9px; background: none;
          border: 0; color: inherit; font: bold 22px/1 Arial,sans-serif;
          cursor: pointer; padding: 4px; }
        a:focus-visible, button:focus-visible { outline: 2px solid white; outline-offset: 3px; }
        @media (max-height: 400px) { .notice { padding: 8px 12px; } }
      `;
      const stack = document.createElement('div');
      stack.className = 'stack';
      shadow.append(style, stack);
      document.body.append(host);
    }
    const stack = host.shadowRoot?.querySelector('.stack');
    if (!stack || stack.querySelector('[data-script-id="' + SCRIPT_ID + '"]')) return;
    const card = document.createElement('div');
    card.className = 'notice';
    card.dataset.scriptId = String(SCRIPT_ID);
    card.setAttribute('role', 'status');
    const icon = document.createElement('span');
    icon.className = 'symbol';
    icon.textContent = 'i';
    icon.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('div');
    copy.className = 'copy';
    const title = document.createElement('strong');
    title.className = 'name';
    title.textContent = SCRIPT_NAME;
    const line = document.createElement('div');
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Version ' + version;
    line.append(link, ' is available.');
    const message = document.createElement('div');
    message.textContent = 'Update now to get the latest features and fixes.';
    copy.append(title, line, message);
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Dismiss ' + SCRIPT_NAME + ' update');
    close.addEventListener('click', () => {
      try { sessionStorage.setItem(DISMISSED, version); } catch { /* optional */ }
      card.remove();
      if (!stack.children.length) host.remove();
    });
    card.append(icon, copy, close);
    stack.append(card);
  }

  function check() {
    if (!document.body || !document.getElementById('editor-container')) return;
    const root = document.documentElement;
    if (root.hasAttribute(CHECKED)) return;
    root.setAttribute(CHECKED, '');
    // Read the actual installed metadata, so future version bumps need no code edit.
    const installed = typeof GM_info !== 'undefined' ? GM_info.script?.version : null;
    if (!installed || typeof GM_xmlhttpRequest !== 'function') return;
    try {
      GM_xmlhttpRequest({
        method: 'GET', url: API, anonymous: true, timeout: 10000,
        onload(response) {
          try {
            if (response.status !== 200) return;
            const data = JSON.parse(response.responseText);
            if (!data || data.id !== SCRIPT_ID || data.deleted || !newer(data.version, installed)) return;
            show(data.version, installURL(data.code_url));
          } catch { /* malformed or unavailable update metadata: fail silently */ }
        },
        onerror() {}, ontimeout() {}, onabort() {}
      });
    } catch { /* updater must never interfere with map editing */ }
  }

  // WME can take time to mount its editor. Bound the wait rather than polling forever.
  function start() {
    let tries = 0;
    const wait = () => {
      if (document.getElementById('editor-container') && document.body) check();
      else if (++tries < 30) setTimeout(wait, 1000);
    };
    setTimeout(wait, 3000);
  }
  if (window.top !== window.self || !/(?:^|\/)editor(?:\/|$)/.test(location.pathname) ||
      /\/user\/editor(?:\/|$)|\/editor\/sdk(?:\/|$)/.test(location.pathname)) return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
