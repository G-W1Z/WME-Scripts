// ==UserScript==
// @name         WME GIS Layers UI Enhancer
// @namespace    https://waze.com/editor/gisl-ui-enhancer
// @version      1.0.2
// @description  Put GIS-L saved layer groups and native group actions on the Layers tab.
// @match        *://*.waze.com/*editor*
// @exclude      *://*.waze.com/user/editor*
// @exclude      *://*.waze.com/editor/sdk/*
// @run-at       document-idle
// @grant        none
// @author       G_W1Z
// @license      GPL-3.0-only
// @homepageURL  https://github.com/G-W1Z/WME-Scripts
// @supportURL   https://github.com/G-W1Z/WME-Scripts/issues
// ==/UserScript==

(() => {
  'use strict';

  // Designed against WME GIS Layers 2026.11.22.00. No dependency on its
  // private JavaScript scope, no network requests, no edits to GIS-L storage.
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
