// ==UserScript==
// @name         WME GIS Layers UI Enhancer
// @namespace    https://waze.com/editor/gisl-ui-enhancer
// @version      1.0.3
// @description  Put GIS-L saved layer groups and native group actions on the Layers tab.
// @match        *://*.waze.com/*editor*
// @exclude      *://*.waze.com/user/editor*
// @exclude      *://*.waze.com/editor/sdk/*
// @run-at       document-idle
// @author       G_W1Z
// @license      GPL-3.0-only
// @homepageURL  https://github.com/G-W1Z/WME-Scripts
// @supportURL   https://github.com/G-W1Z/WME-Scripts/issues
// @grant        GM_xmlhttpRequest
// @grant        GM_info
// @connect      api.greasyfork.org
// ==/UserScript==

(() => {
  'use strict';

  // Designed against WME GIS Layers 2026.11.22.00. No dependency on its
  // private JavaScript scope or edits to GIS-L storage. Update metadata is checked separately.
  const ROOT = 'gisle-groupings';
  const STYLE = 'gisle-styles';
  const PREF = 'wme_gisl_ui_enhancer_collapsed_v1';
  const GIS_STORAGE = 'wme_gis_layers_fl';
  const DIALOG = 'gis-layer-group-dialog';
  const SELECT = 'gis-layer-group-select';
  const POLL_MS = 400;
  const LOAD_REVEAL_MS = 10000;

  // Also guards against duplicate execution in the same document.
  if (document.getElementById(STYLE)) return;
  const style = document.createElement('style');
  style.id = STYLE;
  style.textContent = `
    /* Keep native controls attached in Settings so their original handlers
       remain intact. Hide only when the replacement UI actually exists. */
    .wme-gis-panel:has(#gisle-groupings) #panel-gis-layers-settings
      .settings-section:has(#gis-manager-launch-btn):has(#gis-load-all-btn) {
      display: none !important;
    }
    #gisle-groupings { margin: 8px 0; }
    #gisle-groupings .gisle-heading {
      box-sizing: border-box; width: 100%; padding: 8px;
      display: flex; align-items: center; justify-content: space-between;
      text-align: left; font: inherit; cursor: pointer;
      border: 0; border-bottom: 1px solid #e0e0e0;
      background: linear-gradient(#f8f9fa, #f0f1f3);
    }
    #gisle-groupings .gisle-heading:hover { background: #e8e9eb; }
    #gisle-groupings .gisle-heading:focus-visible,
    #gisle-groupings button:focus-visible,
    #gisle-groupings select:focus-visible { outline: 2px solid #1686dc; outline-offset: -2px; }
    #gisle-groupings .gisle-body { display: grid; gap: 6px; }
    #gisle-groupings.collapsed .gisle-body { display: none; }
    #gisle-groupings .gisle-select {
      width: 100%; min-width: 0; box-sizing: border-box; border: 1px solid;
      border-radius: 4px; padding: 7px 6px; font-size: 12px;
      white-space: nowrap; text-overflow: ellipsis;
    }
    #gisle-groupings .btn-full { padding: 7px 6px; font-size: 11px; line-height: 1.4; }
    #gisle-groupings .gisle-actions { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: 5px; }
    #gisle-groupings .gisle-manage { background: #edf1f5; color: #334155; border: 1px solid #c2cbd5; }
    #gisle-groupings .gisle-manage:hover { background: #e1e7ee; }
    #gisle-groupings .gisle-all { background: linear-gradient(#5d934a, #548342); border: 1px solid #406927; }
    #gisle-groupings button:disabled { opacity: .55; cursor: not-allowed; transform: none; }
    #gisle-groupings .gisle-status { font-size: 11px; color: #526373; overflow-wrap: anywhere; }
    #gisle-groupings .gisle-status:empty { display: none; }
    [wz-theme="dark"] #gisle-groupings .gisle-heading {
      background: linear-gradient(#3c4043, #202124); border-bottom-color: #55595e;
    }
    [wz-theme="dark"] #gisle-groupings .gisle-heading:hover { background: #55595e; }
    [wz-theme="dark"] #gisle-groupings .gisle-manage {
      background: #3c4043; color: #e8eaed; border-color: #656a70;
    }
    [wz-theme="dark"] #gisle-groupings .gisle-status { color: #c1c7cf; }
    #gis-layer-group-dialog.gisle-inline-loading { display: none !important; }
  `;
  (document.head || document.documentElement).append(style);

  let collapsed = false;
  try { collapsed = localStorage.getItem(PREF) === '1'; } catch { /* session only */ }
  let selectedName = null;
  let cachedRaw;
  let cachedNames = null;
  let pendingLoad = null;
  let allSource = null;
  let status = '';
  let ui = null;

  const byId = id => document.getElementById(id);
  function anchors() {
    const layers = byId('panel-gis-subL1-layers');
    const settings = byId('panel-gis-layers-settings');
    const region = layers?.querySelector('.region-selector');
    const filter = region?.querySelector('#gis-viewport-filter')?.closest('.region-quick-actions')?.parentElement;
    const manager = settings?.querySelector('#gis-manager-launch-btn');
    const all = settings?.querySelector('#gis-load-all-btn');
    if (!region || !filter || filter.parentElement !== region || !manager || !all ||
        !manager.closest('.settings-section') ||
        manager.closest('.settings-section') !== all.closest('.settings-section')) return null;
    return { region, filter, manager, all };
  }

  function savedNames() {
    // An open native manager has the most accurate current list (including
    // just-saved/deleted entries). Never read or mutate its private state.
    const native = byId(SELECT);
    if (native) return Array.from(native.options).filter(o => !o.disabled).map(o => o.value);
    try {
      const raw = localStorage.getItem(GIS_STORAGE);
      if (raw === cachedRaw) return cachedNames;
      cachedRaw = raw;
      const groups = raw ? JSON.parse(raw)?.layerGroups : null;
      cachedNames = groups && typeof groups === 'object' && !Array.isArray(groups)
        ? Object.keys(groups) : [];
    } catch { cachedNames = null; }
    return cachedNames;
  }

  function setCollapsed(value) {
    collapsed = value;
    try { localStorage.setItem(PREF, value ? '1' : '0'); } catch { /* session only */ }
    render();
  }

  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function button(className, label, action) {
    const el = make('button', className, label);
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
  }

  function build() {
    const root = make('section', 'settings-section');
    root.id = ROOT;
    root.setAttribute('aria-label', 'Layer Groupings');
    // Deliberately do not use GIS-L's settings-section-header class: its
    // global jQuery binding would add a second toggle on Settings rebuilds.
    const header = button('gisle-heading', '', () => setCollapsed(!collapsed));
    header.setAttribute('aria-controls', 'gisle-body');
    const title = make('span', 'settings-section-title');
    const icon = make('i', 'fa fa-layer-group');
    icon.setAttribute('aria-hidden', 'true');
    title.append(icon, make('span', '', 'Layer Groupings'));
    const chevron = make('i', 'fa section-toggle-icon');
    chevron.setAttribute('aria-hidden', 'true');
    header.append(title, chevron);

    const body = make('div', 'settings-section-body gisle-body');
    body.id = 'gisle-body';
    const select = make('select', 'gis-dialog-select gisle-select');
    select.setAttribute('aria-label', 'Saved layer group');
    select.addEventListener('change', () => {
      selectedName = select.selectedIndex > 0 ? select.value : null;
      status = '';
      render();
    });

    const actions = make('div', 'gisle-actions');
    const load = button('btn-full', 'Load Group', loadGroup);
    const manage = button('btn-full gisle-manage', 'Manage Groups', manageGroups);
    manage.title = 'Open the original GIS-L manager to save, overwrite, delete or clear groups';
    actions.append(load, manage);
    const all = button('btn-full gisle-all', 'Load All Layers', loadAll);
    all.title = 'Load ALL country/state/region layers for custom grouping (slower)';
    const message = make('div', 'gisle-status');
    message.setAttribute('role', 'status');
    body.append(select, actions, all, message);
    root.append(header, body);
    return { root, header, chevron, select, load, manage, all, message, namesKey: null };
  }

  function render(a = anchors()) {
    if (!ui || !ui.root.isConnected) return;
    const names = savedNames();
    const key = JSON.stringify(names);
    if (key !== ui.namesKey) {
      ui.namesKey = key;
      if (!names?.includes(selectedName)) selectedName = null;
      const placeholder = new Option(names === null ? 'Use Manage Groups to view groups'
        : names.length ? 'Select saved group…' : 'No groups saved', '');
      placeholder.disabled = true;
      const options = (names || []).map(name => {
        const option = new Option(name, name);
        option.title = name;
        return option;
      });
      ui.select.replaceChildren(placeholder, ...options);
      // Compare index instead of value, so an unusual empty-string group
      // name can never be confused with the placeholder.
      ui.select.selectedIndex = selectedName === null ? 0 : names.indexOf(selectedName) + 1;
    }
    ui.root.classList.toggle('collapsed', collapsed);
    ui.header.setAttribute('aria-expanded', String(!collapsed));
    ui.chevron.classList.toggle('fa-chevron-down', !collapsed);
    ui.chevron.classList.toggle('fa-chevron-right', collapsed);
    ui.chevron.style.transform = 'none';
    const busy = Boolean(pendingLoad || allSource?.disabled || a?.all.disabled);
    ui.select.disabled = !names?.length || busy;
    ui.load.disabled = !a || selectedName === null || !names?.includes(selectedName) || busy;
    ui.manage.disabled = !a || Boolean(allSource?.disabled || a?.all.disabled);
    ui.all.disabled = !a || busy;
    const loadText = pendingLoad ? 'Loading…' : 'Load Group';
    const allText = allSource?.disabled || a?.all.disabled ? 'Loading…' : 'Load All Layers';
    if (ui.load.textContent !== loadText) ui.load.textContent = loadText;
    if (ui.all.textContent !== allText) ui.all.textContent = allText;
    if (ui.message.textContent !== status) ui.message.textContent = status;
  }

  function manageGroups() {
    const a = anchors();
    if (!a) return;
    const dialog = byId(DIALOG);
    if (dialog) {
      // If a native inline load is slow, allow the user to inspect it.
      dialog.classList.remove('gisle-inline-loading');
    } else {
      a.manager.click();
    }
    render(a);
  }

  function loadAll() {
    const a = anchors();
    if (!a || pendingLoad || allSource?.disabled || a.all.disabled) return;
    status = '';
    allSource = a.all;
    // Native GIS-L does the actual fetch, rendering, errors and confirmation.
    a.all.click();
    render(a);
  }

  function loadGroup() {
    const a = anchors();
    if (!a || selectedName === null || pendingLoad || allSource?.disabled || a.all.disabled) return;
    status = '';
    const alreadyOpen = Boolean(byId(DIALOG));
    if (!alreadyOpen) a.manager.click();
    const dialog = byId(DIALOG);
    const nativeSelect = dialog?.querySelector('#' + SELECT);
    const nativeLoad = dialog?.querySelector('button[title="Load selected group"]');
    const option = nativeSelect && Array.from(nativeSelect.options)
      .find(o => !o.disabled && o.value === selectedName);
    if (!dialog || !nativeSelect || !nativeLoad || !option || nativeLoad.disabled) {
      // Fail open: do not guess at internal settings or invoke an unknown action.
      status = 'Group unavailable. Check Manage Groups.';
      render(a);
      return;
    }
    nativeSelect.selectedIndex = option.index;
    nativeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    pendingLoad = { dialog, started: Date.now(), revealed: alreadyOpen };
    if (!alreadyOpen) dialog.classList.add('gisle-inline-loading');
    try {
      // GIS-L owns all changes to its settings, storage, map, and dialog.
      nativeLoad.click();
    } catch (error) {
      dialog.classList.remove('gisle-inline-loading');
      pendingLoad = null;
      status = 'Could not start loading. Use Manage Groups.';
      console.warn('[GIS-L UI Enhancer]', error);
    }
    render(a);
  }

  function reconcile() {
    if (pendingLoad) {
      if (!pendingLoad.dialog.isConnected) {
        pendingLoad = null;
        status = '';
      } else if (!pendingLoad.revealed && Date.now() - pendingLoad.started >= LOAD_REVEAL_MS) {
        pendingLoad.dialog.classList.remove('gisle-inline-loading');
        pendingLoad.revealed = true;
        status = 'Still loading; check the original group manager.';
      }
    }
    if (allSource && !allSource.disabled) allSource = null;

    const a = anchors();
    if (!a) {
      if (ui?.root.isConnected) ui.root.remove();
      ui = null;
      return;
    }
    if (!ui || !ui.root.isConnected || ui.root.parentElement !== a.region) {
      ui?.root.remove();
      // Remove a stale enhancer element, never a native element.
      byId(ROOT)?.remove();
      ui = build();
    }
    if (ui.root.nextElementSibling !== a.filter) a.region.insertBefore(ui.root, a.filter);
    render(a);
  }

  // A bounded, inexpensive poll handles GIS-L's synchronous DOM rebuilds,
  // late initialization, and localStorage updates in the same browser tab.
  // No global mutation listener, no wrapping original functions or handlers.
  function tick() {
    try { reconcile(); }
    catch (error) {
      // Restore original Settings UI if markup changes unexpectedly.
      ui?.root.remove();
      ui = null;
      if (pendingLoad) pendingLoad.dialog.classList.remove('gisle-inline-loading');
      console.warn('[GIS-L UI Enhancer] Could not enhance panel:', error);
    }
  }
  tick();
  setInterval(tick, POLL_MS);
})();

// G_W1Z update notification — independent of the WME editing functionality.
(() => {
  'use strict';
  const SCRIPT_ID = 612623;
  const SCRIPT_NAME = "WME GIS Layers UI Enhancer";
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
