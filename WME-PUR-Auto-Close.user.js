// ==UserScript==
// @name         WME PUR Auto Close
// @namespace    G_W1Z
// @version      1.0.8
// @description  Close a PUR after manual approval or rejection without advancing to the next request.
// @author       G_W1Z
// @match        https://www.waze.com/*editor*
// @match        https://beta.waze.com/*editor*
// @license      MIT
// @homepageURL  https://github.com/G-W1Z/WME-Scripts
// @supportURL   https://github.com/G-W1Z/WME-Scripts/issues
// @grant        GM_xmlhttpRequest
// @grant        GM_info
// @connect      api.greasyfork.org
// ==/UserScript==

(() => {
 'use strict';
 const prefix = '[PUR Auto Close]';
 const selector = '#ISSUE_WINDOW_PLACE_UPDATE_REQUEST';
 let pending = null;
 document.addEventListener('click', e => {
   if (!e.isTrusted) return;
   const label = e.composedPath().find(n => n instanceof Element && n.matches('label[for="approved-true"],label[for="approved-false"]'));
   if (!label) return;
   const panel = label.closest(selector);
   if (!panel || panel.getAttribute('data-window-hidden') === 'true') return;
   if (panel.querySelector('.controls-container .status.approved, .controls-container .status.rejected')) return;
   pending = {panel, decision: label.htmlFor === 'approved-true' ? 'approved' : 'rejected', deadline: Date.now()+4000};
   console.log(prefix, 'Decision clicked:', pending.decision);
 }, true);
 setInterval(() => {
   if (!pending) return;
   const {panel, decision, deadline} = pending;
   if (!panel.isConnected || panel.getAttribute('data-window-hidden') === 'true' || Date.now()>deadline) {
     pending=null; console.warn(prefix,'Decision or navigation not confirmed; left open.'); return;
   }
   const status=panel.querySelector('.controls-container .status');
   if (!status || !status.classList.contains(decision)) return;
   const done=[...panel.querySelectorAll('.navigation wz-button')].find(b=>b.textContent.trim().toLowerCase()==='done');
   if (!done || done.disabled || done.hasAttribute('disabled') || done.getAttribute('aria-disabled')==='true') return;
   const doneInner=done.shadowRoot?.querySelector('button');
   if (doneInner?.disabled) return;
   // Done is only a readiness signal. Clicking it can advance the issue tracker.
   // Use the native X in this PUR's draggable header instead.
   const closes=panel.querySelectorAll('[aria-roledescription="draggable"] wz-button[aria-label="Close"]');
   if (closes.length !== 1) return;
   const close=closes[0];
   if (!close.isConnected || close.closest(selector) !== panel ||
       close.disabled || close.hasAttribute('disabled') ||
       close.getAttribute('aria-disabled') === 'true') return;
   const inner=close.shadowRoot?.querySelector('button');
   if (close.shadowRoot && !inner) return;
   if (inner?.disabled || inner?.getAttribute('aria-disabled') === 'true') return;
   pending=null;
   (inner || close).click();
   console.log(prefix,'Closed PUR without clicking Done');
 },100);
 console.log(prefix,'loaded');
})();

// G_W1Z update notification — independent of the WME editing functionality.
(() => {
  'use strict';
  const SCRIPT_ID = 612619;
  const SCRIPT_NAME = "WME PUR Auto Close";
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
