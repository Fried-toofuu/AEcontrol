# Changelog

## 0.3.1 — AEcontrol release candidate

- New application shell and navigation (two-level destination rail, profile header, workspace layouts) with the accepted dark theme, yellow selection and blue focus language.
- Rebuilt workspaces: Quick Settings, Profiles, Actuation, Rapid Trigger, RGB, Remap, Advanced Keys, Switch Selector, Gamepad (Pro XInput), Settings, Macro, Calibration, Key Test, Typing, Diagnostics and Firmware.
- Original AE64 keyboard presentation with live legends, per-key actuation metrics and Rapid Trigger readability.
- 11 themes plus custom accent colours with a palette-revisioned accent cache (schema v2) that migrates stale derived tokens while preserving the user's picked colour.
- EN/VI interface, wallpaper support, zoom and saved-preference persistence.
- Accessibility and responsive work: keyboard and roving focus, dialog focus trapping, named scroll regions, compact layouts down to 960 px and a read-only generic-board experience.
- Same device protocol and behavior guarantees as the upstream driver: 350 ms synchronization debounce, read-back verification, flush-before-profile-switch, undo/redo, capability guards.
- Verified with 2,893 passing tests (7 external-fixture skips), typecheck, web production build and desktop frontend build on Node 22.23.5. Physical hardware acceptance and native desktop packaging remain pending.

The working name "AE64 Control" was published as **AEcontrol**; internal package names, storage keys, protocol identifiers and the accent-cache schema are intentionally retained for compatibility.
