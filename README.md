# AEcontrol

AEcontrol is an independent, Wootility-inspired keyboard configurator for supported **Everglide AE64** keyboards. It runs entirely in your browser, talks to the keyboard over WebHID, and keeps everything local: no account, no telemetry of its own, no cloud sync.

> **Production website:** https://aecontrol-app.pages.dev

AEcontrol is an independent keyboard configurator for supported Everglide AE64 keyboards. It is not affiliated with, endorsed by, or an official product of Everglide or Wooting.

## Supported hardware

| Device | Support |
| --- | --- |
| Everglide AE64 Max (board `0030000d`) | Full configuration: profiles, actuation, Rapid Trigger, RGB, remap, advanced keys, macros, calibration, key test, firmware update flow |
| Everglide AE64 Pro (board `0030000a`) | Full configuration plus the Pro XInput gamepad surface |
| Other keyboards on the same platform (generic boards) | **Read-only view**: overview, profiles list, diagnostics and firmware tools; no writes are issued |

Physical hardware acceptance for this redesign has **not** yet been performed; the application has been verified against the built-in demo/mock transports and automated test suites. Treat device writes as you would with any keyboard configurator.

## Browser requirements

- A Chromium-based browser with **WebHID** (current Chrome or Edge).
- A secure context (HTTPS, or `localhost` during development).
- Windows, macOS or Linux desktop; WebHID is not available on most mobile browsers.

## Connecting

1. Open the site and grant the WebHID device picker permission for the keyboard.
2. AEcontrol reads the device identity and capability report, then shows the workspaces your board supports.
3. To explore without hardware, choose a **demo** model on the connect screen (AE64 Pro, AE64 Max, Pro XInput or a generic board).

## Screenshots

| Quick Settings | Profiles |
| --- | --- |
| ![Quick Settings](docs/screenshots/overview.jpg) | ![Profiles](docs/screenshots/profiles.jpg) |
| **Actuation** | **RGB Settings** |
| ![Actuation](docs/screenshots/actuation.jpg) | ![RGB Settings](docs/screenshots/lighting.jpg) |

Captured from the production build with the built-in demo transport (no hardware attached).

## Features

- **Quick Settings** — actuation and Rapid Trigger essentials with live read-back.
- **Profiles** — onboard profiles, rename, switch, compare performance snapshots.
- **Actuation & Rapid Trigger** — per-key editing with travel previews and metrics.
- **RGB** — per-key lighting, effects and palettes for AE64 boards.
- **Remap** — layer-aware keycode editing with a searchable key picker.
- **Advanced Keys** — dynamic keystroke, multi-point triggers, SOCD and more.
- **Switch Selector** — per-board switch catalog and travel illustration.
- **Macro, Key Test, Typing, Calibration, Diagnostics, Firmware** — the full local toolkit.
- **Themes, custom accent colours, EN/VI interface, wallpaper support.**

Verified behavior includes 350 ms synchronization debounce, read-back verification, flush-before-profile-switch, undo/redo history, device-derived limits and capability guards.

## Development

Requirements: Node 22 (tested with 22.23.5).

```bash
npm ci
npm run dev        # http://127.0.0.1:5173
npm test           # Vitest suite
npm run typecheck
npm run build      # production web build -> dist/
npm run preview    # serve dist/ at http://127.0.0.1:4173
```

Desktop shell (Tauri 2, source included): `npm run build:desktop` builds the desktop frontend into `dist-desktop/`; a full native package needs the Rust/MSVC toolchain (`npm run desktop:build`).

Windows convenience: `start.cmd` installs, builds and serves the production preview.

## Architecture

- **Vue 3 + TypeScript + Pinia + Vue Router** (hash history), built with **Vite**.
- `src/protocol/` — the device protocol: pure encoders/decoders and command owners.
- `src/stores/` — device, synchronization, history and domain stores.
- `src/components/shell/`, `src/pages/` — application shell and workspaces.
- `public/` — early-boot theme/accent script, static service worker, web manifest, firmware manifest.
- `src-tauri/` — optional desktop shell configuration.
- Tests live in `tests/` with golden HID fixtures under `tests/golden/`.

See `docs/ARCHITECTURE.md` for the full folder map and runtime model.

## Known limitations

- **No physical-hardware acceptance yet** for the redesign; demo/mock transports and automated suites are the verification basis.
- Seven firmware/custom-switch fixture tests are skipped unless the external vendor fixtures are supplied (`AE64_FW_DIR`, `AE64_CSW_DIR`).
- Native desktop packaging requires a local Rust/MSVC toolchain and is not part of the web deployment.
- Compact 960 px layout is an intentional adaptation; generic boards keep a read-only experience.
- Firmware files are downloaded from the existing vendor host (hub.xsyd.top); AEcontrol does not re-host firmware. Flashing is performed by the existing verified update flow — use at your own risk.

## Safety

Device configuration writes are real. Verify the selected profile before saving bulk changes, keep backups of important profiles (the app can export them), and never disconnect the keyboard during a firmware update. AEcontrol is provided as-is under the MIT license; see below.

## License

Released under the **MIT License** — see [LICENSE](LICENSE). No proprietary Wootility assets, screenshots or code are included; the interface is an original design inspired by the Wootility workflow.
