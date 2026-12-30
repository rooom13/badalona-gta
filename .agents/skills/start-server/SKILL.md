---
name: start-server
description: Start and verify the local Vite HTTPS dev server for badalona-gta (desktop + mobile LAN access on port 5173).
---

# Start Local Dev Server (`badalona-gta`)

Use this workflow when asked to start or serve the local development server.

## 1. Check If Already Running
Before spawning a new daemon, check `manage_task` (`Action: "list"`) or port `5173` so we don't start a duplicate server:

```bash
ss -tln | grep -q ':5173 ' && echo "ALREADY_RUNNING" || echo "PORT_FREE"
hostname -I | awk '{print $1}'
```

## 2. Start the Daemon (`IsDaemon: true`)
If port `5173` is free, launch `npm run dev` (`vite --host 0.0.0.0 --port 5173` with `@vitejs/plugin-basic-ssl` HTTPS):
- Call `run_command` with:
  - `CommandLine`: `npm run dev`
  - `IsDaemon`: `true`
  - `WaitMsBeforeAsync`: `3000`
  - `toolSummary`: `Start Vite HTTPS dev server`
- Never set `NotificationTimeoutSeconds` on a daemon command.

## 3. Verify & Report URLs
Wait briefly or check `manage_task` (`Action: "status"`) to confirm Vite printed its `Local:` / `Network:` URLs, then reply concisely with:
- **Desktop:** `https://localhost:5173/` (and `https://localhost:5173/models` for the 3D landmark inspector)
- **Mobile / LAN:** `https://<LAN-IP>:5173/` (note: HTTPS uses a self-signed cert via `@vitejs/plugin-basic-ssl` so `DeviceOrientationEvent` gyroscope tilt works on phones; accept the browser warning on first visit).
