
# WME Scripts by G_W1Z

A collection of lightweight userscripts for Waze Map Editor (WME), designed to improve editing efficiency, usability, and everyday workflows.

![License](https://img.shields.io/badge/License-MIT%20%7C%20GPLv3-green)
![Platform](https://img.shields.io/badge/Platform-Waze%20Map%20Editor-33CCFF)
![Maintained](https://img.shields.io/badge/Maintained-Yes-brightgreen)
![Scripts](https://img.shields.io/badge/Scripts-4-blue)

## Available Scripts

| Script | Version | Installation | Source Code | License |
|---|---|---|---|---|
| WME TIO Auto Close | 1.0.4 | [Greasy Fork](https://greasyfork.org/en/scripts/612617-wme-tio-auto-close) | [View Code](WME-TIO-Auto-Close.user.js) | MIT |
| WME PUR Auto Close | 1.0.8 | [Greasy Fork](https://greasyfork.org/en/scripts/612619-wme-pur-auto-close) | [View Code](WME-PUR-Auto-Close.user.js) | MIT |
| WME Sharp Curve Shortcut | 1.0.6 | [Greasy Fork](https://greasyfork.org/en/scripts/612622-wme-sharp-curve-shortcut) | [View Code](WME-Sharp-Curve-Shortcut.user.js) | MIT |
| WME GIS Layers UI Enhancer | 1.0.3 | [Greasy Fork](https://greasyfork.org/en/scripts/612623-wme-gis-layers-ui-enhancer) | [View Code](WME-GIS-Layers-UI-Enhancer.user.js) | GPL-3.0-only |

## 🔀 WME TIO Auto Close

Automatically closes the Turn menu after selecting a Turn Instruction Override (TIO), eliminating the need to click elsewhere on the map.

- Supports TIO selections.
- Eliminates unnecessary mouse clicks.
- Requires no configuration.
- Does not automatically save edits.

[Install from Greasy Fork](https://greasyfork.org/en/scripts/612617-wme-tio-auto-close)

## 📍 WME PUR Auto Close

Automatically closes the Place Update Request (PUR) window after manually approving or rejecting a request, without advancing to the next PUR or moving the map. This allows editors to continue editing the current place.

- Supports both approval and rejection.
- Eliminates the need to manually click Done.
- Requires no configuration.
- Does not automatically approve or reject requests.
- Does not automatically save edits.

[Install from Greasy Fork](https://greasyfork.org/en/scripts/612619-wme-pur-auto-close)

## ⚠️ WME Sharp Curve Shortcut

Adds a keyboard shortcut for the native Sharp Curve permanent hazard drawing tool.

- Press **Shift+X** to activate the Sharp Curve tool.
- Replaces the existing Narrow Bridge shortcut.
- Activates the drawing tool without visible menu flashing.
- Preserves normal manual menu behavior.
- Reduces unnecessary navigation and mouse clicks.
- Does not automatically place hazards.
- Does not automatically save edits.

[Install from Greasy Fork](https://greasyfork.org/en/scripts/612622-wme-sharp-curve-shortcut) | [Waze Discuss — Feedback & Support](https://www.waze.com/discuss/t/script-wme-sharp-curve-shortcut/421463)

## 🗺️ WME GIS Layers UI Enhancer

A companion userscript for WME GIS Layers (GIS-L) that improves the layer management interface and makes saved layer groupings more accessible.

- Moves Layer Groupings into the main Layers tab.
- Provides inline access to saved layer groupings.
- Provides access to native group actions.
- Reduces unnecessary navigation and mouse clicks.
- Supports dark mode.
- Preserves existing saved layer groupings.
- Handles interface rebuilds.

**Requirement:** The original WME GIS Layers (GIS-L) script must be installed and enabled.

This is a companion script, not a replacement for GIS-L.

[Install from Greasy Fork](https://greasyfork.org/en/scripts/612623-wme-gis-layers-ui-enhancer)

## ⌨️ Keyboard Shortcuts

| Shortcut | Action | Script |
|---|---|---|
| Shift+X | Open Sharp Curve hazard drawing tool | WME Sharp Curve Shortcut |

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Visit the desired script's Greasy Fork page.
3. Click Install this script.
4. Refresh Waze Map Editor.

## Updates

All scripts include built-in update notifications within Waze Map Editor.

- Automatically check Greasy Fork for newer versions.
- Display dismissible notifications at the top center of WME.
- Provide clickable update installation links.
- Stack notifications when multiple updates are available.
- No Waze editing or account data is transmitted.

Scripts are maintained on GitHub and synchronized with Greasy Fork.

## Design Principles

- Lightweight, focused functionality.
- Fewer unnecessary mouse clicks.
- Preserve native WME editing workflows.
- No automatic saving of map edits.
- Minimal configuration.
- Open-source development.

## Feedback and Support

Bug reports, feature requests, and suggestions are welcome.

When reporting a bug, please include the script name, version, a description of the issue, and screenshots or console errors when applicable.

- [Report an issue](https://github.com/G-W1Z/WME-Scripts/issues)
- [View source code](https://github.com/G-W1Z/WME-Scripts)
- [Greasy Fork profile](https://greasyfork.org/en/users/159872)

## License

The scripts in this repository are individually licensed:

- **WME TIO Auto Close:** MIT
- **WME PUR Auto Close:** MIT
- **WME Sharp Curve Shortcut:** MIT
- **WME GIS Layers UI Enhancer:** GPL-3.0-only

See the [MIT License](LICENSE) and the [GNU General Public License v3.0](LICENSE-GPL-3.0) for the applicable terms.

Individual userscript license declarations identify the license applicable to each script.

## Author

**G_W1Z**

Developed by a Waze map editor, for Waze map editors.

---

These scripts are independently developed and are not officially affiliated with Waze or Google.
