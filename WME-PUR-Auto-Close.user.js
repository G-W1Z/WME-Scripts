
// ==UserScript==
// @name         WME PUR Auto Close
// @namespace    G_W1Z
// @version      1.0.5
// @description  Finish a PUR after a manually selected approval or rejection.
// @author       G_W1Z
// @match        https://www.waze.com/*editor*
// @match        https://beta.waze.com/*editor*
// @grant        none
// @license      MIT
// @homepageURL  https://github.com/G-W1Z/WME-Scripts
// @supportURL   https://github.com/G-W1Z/WME-Scripts/issues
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
   if (!panel) return;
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
   const inner=done.shadowRoot?.querySelector('button');
   if (inner?.disabled) return;
   pending=null;
   (inner || done).click();
   console.log(prefix,'Done clicked');
 },100);
 console.log(prefix,'v1.0.3 loaded');
})();
