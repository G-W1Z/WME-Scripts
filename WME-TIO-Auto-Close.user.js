
// ==UserScript==
// @name         WME TIO Auto Close
// @namespace    wme-tio-auto-close
// @version      1.0.2
// @description  Close the Turn menu after selecting a turn instruction override.
// @match        https://www.waze.com/*editor*
// @match        https://beta.waze.com/*editor*
// @grant        none
// @run-at       document-idle
// @author       G_W1Z
// @license      MIT
// @homepageURL  https://github.com/G-W1Z/WME-Scripts
// @supportURL   https://github.com/G-W1Z/WME-Scripts/issues
// ==/UserScript==

(() => {
  'use strict';
  const values = new Set(['CONTINUE','EXIT_LEFT','EXIT_RIGHT','KEEP_LEFT','KEEP_RIGHT','NONE','TURN_LEFT','TURN_RIGHT','UTURN']);
  let timer;
  function deepFind(root, selector) {
    const direct = root.querySelector(selector);
    if (direct) return direct;
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) {
        const found = deepFind(el.shadowRoot, selector);
        if (found) return found;
      }
    }
    return null;
  }
  function parent(el) {
    return el.parentElement || el.getRootNode()?.host || null;
  }
  document.addEventListener('click', event => {
    const path = event.composedPath();
    const option = path.find(el => el.localName === 'wz-option');
    if (!option) return;
    let select = path.find(el => el.localName === 'wz-select');
    if (!select) {
      for (let el = parent(option); el; el = parent(el)) {
        if (el.localName === 'wz-select') { select = el; break; }
      }
    }
    if (!select) return;
    const options = [...select.querySelectorAll('wz-option')];
    if (![...values].every(v => options.some(o => o.getAttribute('value') === v))) return;
    let close = null;
    for (let el = parent(select); el && el !== document.body; el = parent(el)) {
      if ((el.innerText || el.textContent || '').includes('Turn menu')) {
        close = deepFind(el, 'wz-button[aria-label="Close"]');
        if (close) break;
      }
    }
    if (!close) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!close.isConnected || !select.isConnected) return;
      const button = close.shadowRoot?.querySelector('button') || close;
      button.click();
    }, 180);
  }, true);
})();
