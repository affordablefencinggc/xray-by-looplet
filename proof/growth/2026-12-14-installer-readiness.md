# Windows Tauri Installer & Offline/Firewall Readiness Report (#49)

**Date:** 2026-12-14  
**Repository:** `C:\repos\xray-engine-codex-t1`  
**Branch / Commit:** `feature/architect-stair-direction-dec12` (`cfa3d457d`)  
**Status:** **PARTIAL / CONDITIONAL PASS** — Desktop SPA build, sidecar contract dry-run, 10/10 desktop build-contract tests, offline localhost/in-process posture, and `currentUser` NSIS configuration all pass locally; **PyInstaller** (for frozen `xray-engine.exe` sidecar) and an **Authenticode code-signing certificate** are not present on this workstation.

---

## 1. Executed Local Checks (No Network Downloads / No Installs)

| Check | Command | Exit | Elapsed / Details |
|---|---|---:|---|
| Desktop SPA Build | `npm run build:desktop` (`vite build --config vite.config.spa.ts`) | `0` | `5835 ms` wall (`4.02 s` Vite, 3409 modules -> `dist/`) |
| Sidecar Dry Run | `npm run build:sidecar:dry` (`node scripts/build-sidecar.mjs --dry-run`) | `0` | Target `x86_64-pc-windows-msvc` (`xray-engine-x86_64-pc-windows-msvc.exe`), verified `engine/python/xray/__main__.py` |
| Desktop Build Contract | `node --test scripts/desktop-build-contract.test.mjs` | `0` | `10 / 10` tests passed (`104.8 ms`) |
| Authenticode Check | `Get-AuthenticodeSignature` on `.exe` & setup `.exe` | `0` | Both report `Status: NotSigned` |

---

## 2. Configuration & Bundling Inspection

### 2.1 NSIS & Windows Installer (`src-tauri/tauri.conf.json`, `src-tauri/tauri.windows.conf.json`)
- **Product / Identifier:** `X-Ray by Looplet` v`0.1.0` (`com.looplet.xray`).
- **NSIS Install Mode:** `"installMode": "currentUser"` — installs per-user under `%LOCALAPPDATA%` with **no UAC administrator elevation prompt** required.
- **Language / UX:** `"languages": ["English"]`, `"displayLanguageSelector": false`, custom `icons/icon.ico` for installer & uninstaller.
- **Windows Platform Overlay (`tauri.windows.conf.json`):** `beforeBuildCommand` runs `npm run build:cad && npm run build:desktop`, compiling the local `.NET 4.8` `XRayCad.exe` + `ACadSharp 3.7.1` DWG translator into `engine/cad/bin/` before building the SPA `dist/`.
- **WebView2 Bootstrapper:** `webviewInstallMode` is `{ "type": "downloadBootstrapper", "silent": true }`. Machines that already have Microsoft Edge WebView2 Runtime (standard on Windows 10/11) install cleanly offline; fresh air-gapped VMs without WebView2 Runtime would need `offlineInstaller` or `fixedRuntime` instead of `downloadBootstrapper`.

### 2.2 Sidecar & Resource Bundling (`scripts/build-sidecar.mjs`, `src-tauri/Cargo.toml`, `src-tauri/src/bundled_engine.rs`)
- **Configured `bundle.resources`:**
  - `../engine/bin/` → `engine/bin/`
  - `../engine/python` → `engine/python`
  - `../engine/cad/bin/` → `engine/cad/`
- **Local Artifact Inventory:**
  - `engine/cad/bin/`: **Present** (`XRayCad.exe`, `ACadSharp.dll`, `System.*.dll`, `XRayCad.exe.config`, `THIRD-PARTY-NOTICES.txt` — 8 files ready).
  - `engine/bin/` & `src-tauri/bin/`: **Empty / absent** because `PyInstaller` is not installed in local `Python 3.12.14` (`No module named PyInstaller`), and `scripts/build-sidecar.mjs` requires PyInstaller to freeze `engine/python/xray/__main__.py` into `xray-engine-x86_64-pc-windows-msvc.exe` and copy it to `engine/bin/xray-engine.exe`.
  - **Attested Fail-Closed Selection (`src-tauri/src/bundled_engine.rs`):** `SelectedEngine::new` verifies `resource_dir/engine/bin/xray-engine.exe` SHA-256 against compile-time `option_env!("XRAY_BUNDLED_ENGINE_SHA256")` and rejects symlink/junction ancestors (`0x400`). Without `XRAY_BUNDLED_ENGINE_SHA256` at compile time (or explicit `XRAY_ENGINE_PATH`), the bundled Python BOM runner fails closed with `EngineUnavailable`, while browser/WASM & pure-TypeScript takeoff/BOM/Design engines remain available in the SPA.
  - **Existing NSIS Artifact on Disk:** `src-tauri\target\release\bundle\nsis\X-Ray by Looplet_0.1.0_x64-setup.exe` (`273,303,804` bytes / `260.6 MB`, timestamp `2026-12-14 12:23:02`) and `src-tauri\target\release\xray-by-looplet.exe` are present from an earlier local Cargo build, using cached bundlers at `%LOCALAPPDATA%\tauri\NSIS\makensis.exe` and `%LOCALAPPDATA%\tauri\WixTools314`.

---

## 3. Local Toolchain & Signing Inventory (Read-Only)

| Component | Local Status | Path / Evidence |
|---|---|---|
| Rust (`cargo`, `rustc`) | **FOUND** | `C:\Users\danie\.cargo\bin\cargo.exe`, `rustc.exe` |
| Tauri CLI (`@tauri-apps/cli`) | **FOUND** | `tauri-cli 2.11.4` (`npx --no-install tauri --version`) |
| Tauri Bundler Cache (NSIS / WiX) | **FOUND** | `%LOCALAPPDATA%\tauri\NSIS\makensis.exe`, `%LOCALAPPDATA%\tauri\WixTools314` |
| Python | **FOUND** | `Python 3.12.14` (and `3.12.10` in codex runtime) |
| `PyInstaller` | **NOT FOUND** | `No module named PyInstaller` (blocks frozen `xray-engine.exe` sidecar compilation offline) |
| `signtool` / `makensis` on `PATH` | **NOT FOUND** | Not in `PATH` (`makensis.exe` exists inside Tauri's cache only) |
| Windows Code-Signing Certs | **NONE** | `0` certs in `Cert:\CurrentUser\My` and `Cert:\LocalMachine\My` |

---

## 4. Offline Startup, Loopback & Windows Firewall Posture

- **Offline / No-Server Release Startup:** Release builds serve `frontendDist: "../dist"` directly via Tauri's embedded custom WebView protocol (`http://tauri.localhost` / `tauri://localhost`); `devUrl: "http://127.0.0.1:8080"` is used only in `tauri dev`.
- **Zero Inbound Listening Sockets:** Static inspection of `src-tauri/src/*.rs` confirms **zero** `TcpListener`, `0.0.0.0`, or HTTP server binds. Local Python (`xray-engine-host`) and C# DWG (`XRayCad.exe`) sidecars communicate via bounded subprocess invocation + stdin/stdout/temp files, never opening TCP ports.
- **Firewall Posture:** Because the desktop shell opens **no inbound listening ports**, Windows Defender Firewall **will not** trigger an inbound network access prompt on startup or during local offline CAD, takeoff, 3D viewer, or quoting workflows.
- **Outbound Network Posture:** Outbound HTTPS (`reqwest` with `rustls` and `reqwest::redirect::Policy::none()`) is strictly user-initiated (Gemini / MiniMax / ChatGPT assistant, Google 3D Tiles, QLD/NSW/Terrarium DEM elevation) and degrades cleanly offline.
- **SmartScreen / Authenticode Signing Posture (Honest Gap):** Both `xray-by-looplet.exe` and `X-Ray by Looplet_0.1.0_x64-setup.exe` are currently **`NotSigned`**. Distributing unsigned executables to external Windows users will trigger **Microsoft Defender SmartScreen** ("Windows protected your PC") warnings. Before external pilot/customer distribution, sign both the inner app binary (`xray-by-looplet.exe`, `XRayCad.exe`, `xray-engine.exe`) and the outer NSIS setup `.exe` using an EV/OV Authenticode certificate (or Azure Trusted Signing) with RFC 3161 timestamping, and freeze `xray-engine.exe` via PyInstaller with `XRAY_BUNDLED_ENGINE_SHA256` set at compile time.
