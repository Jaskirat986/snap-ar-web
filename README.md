# Snap AR (Web)

A minimal Snapchat-like AR demo for the web.

## Features
- Full-screen, mirrored front camera
- Simple AR overlays: glasses, mask
- Toggle AR-only mode (hide camera, show overlays only)
- Capture snapshot (downloads PNG)
- Uses built-in FaceDetector API if available; falls back to centered overlay

## Requirements
- Node.js 18+
- Camera permissions
- Modern browser (Chrome/Edge recommended). Safari may not support `FaceDetector`.

## Run locally
```bash
npm install
npm run dev
```
Open the printed `http://localhost:5173` URL and grant camera permission.

If camera fails on non-localhost, use `localhost` or run over HTTPS.

## Build
```bash
npm run build
npm run preview
```

## Notes
For higher-fidelity tracking (landmarks, mesh), integrate MediaPipe FaceMesh or a WebAR framework.
