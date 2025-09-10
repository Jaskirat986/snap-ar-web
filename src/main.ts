const app = document.getElementById('app') as HTMLDivElement;

app.innerHTML = `
  <div id="root" style="position:fixed; inset:0; display:grid; grid-template-rows:1fr auto;">
    <div id="stage" style="position:relative; overflow:hidden; background:#000;">
      <video id="camera" autoplay playsinline muted style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; transform:scaleX(-1);"></video>
      <canvas id="overlay" style="position:absolute; inset:0; width:100%; height:100%;"></canvas>
    </div>
    <div id="controls" style="display:flex; gap:12px; padding:12px; justify-content:center; align-items:center; background:rgba(0,0,0,0.4); backdrop-filter: blur(8px);">
      <button id="btnArOnly" style="padding:10px 14px; border-radius:999px; border:none; background:white;">AR only</button>
      <button id="btnNone" style="padding:10px 14px; border-radius:999px; border:none; background:white;">None</button>
      <button id="btnGlasses" style="padding:10px 14px; border-radius:999px; border:none; background:white;">Glasses</button>
      <button id="btnMask" style="padding:10px 14px; border-radius:999px; border:none; background:white;">Mask</button>
      <button id="btnShot" style="padding:10px 14px; border-radius:999px; border:none; background:#4ade80; color:black;">Capture</button>
    </div>
  </div>
`;

type FilterKind = 'none' | 'glasses' | 'mask';

const video = document.getElementById('camera') as HTMLVideoElement;
const canvas = document.getElementById('overlay') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

let selectedFilter: FilterKind = 'none';
let isArOnly = false;

async function setupCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user' },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
}

function resizeCanvas() {
  const { videoWidth, videoHeight } = video;
  if (!videoWidth || !videoHeight) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resizeCanvas);

// Simple placeholder "tracking" using face bounding via FaceDetector if available
// Falls back to center overlay if unsupported
const supportsFaceDetector = 'FaceDetector' in window;
// @ts-ignore
const faceDetector = supportsFaceDetector ? new (window as any).FaceDetector({ fastMode: true, maxDetectedFaces: 1 }) : null;

function drawGlasses(x: number, y: number, w: number, h: number) {
  const r = Math.max(12, Math.min(w, h) * 0.06);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#00e5ff';
  ctx.fillStyle = 'rgba(0,229,255,0.15)';
  const left = { x: x + w * 0.25, y: y + h * 0.4, w: w * 0.22, h: h * 0.18 };
  const right = { x: x + w * 0.53, y: y + h * 0.4, w: w * 0.22, h: h * 0.18 };
  const bridgeY = y + h * 0.48;
  // lenses
  const drawLens = (lx: number, ly: number, lw: number, lh: number) => {
    ctx.beginPath();
    ctx.roundRect(lx, ly, lw, lh, r);
    ctx.fill();
    ctx.stroke();
  };
  drawLens(left.x, left.y, left.w, left.h);
  drawLens(right.x, right.y, right.w, right.h);
  // bridge
  ctx.beginPath();
  ctx.moveTo(left.x + left.w, bridgeY);
  ctx.lineTo(right.x, bridgeY);
  ctx.stroke();
}

function drawMask(x: number, y: number, w: number, h: number) {
  const mx = x + w * 0.2;
  const my = y + h * 0.55;
  const mw = w * 0.6;
  const mh = h * 0.35;
  ctx.fillStyle = 'rgba(255, 99, 132, 0.35)';
  ctx.strokeStyle = 'rgba(255, 99, 132, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 20);
  ctx.fill();
  ctx.stroke();
}

async function renderLoop() {
  if (!video.videoWidth) {
    requestAnimationFrame(renderLoop);
    return;
  }
  resizeCanvas();

  // Draw camera unless AR-only is enabled
  if (!isArOnly) {
    ctx.save();
    // mirror video to match front camera UX
    const rect = canvas.getBoundingClientRect();
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const cw = rect.width;
    const ch = rect.height;
    // cover logic maintaining aspect ratio
    const videoAspect = vw / vh;
    const canvasAspect = cw / ch;
    let dw = cw, dh = ch;
    if (videoAspect > canvasAspect) {
      dh = cw / videoAspect;
    } else {
      dw = ch * videoAspect;
    }
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;
    ctx.translate(cw, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, dx, dy, dw, dh);
    ctx.restore();
  } else {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  let face: { x: number; y: number; width: number; height: number } | null = null;
  try {
    if (faceDetector) {
      const faces = await faceDetector.detect(video as unknown as CanvasImageSource);
      if (faces && faces[0]) {
        // @ts-ignore
        const b = faces[0].boundingBox;
        const rect = canvas.getBoundingClientRect();
        // map from video space to canvas space using draw logic approximation
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const cw = rect.width;
        const ch = rect.height;
        const videoAspect = vw / vh;
        const canvasAspect = cw / ch;
        let dw = cw, dh = ch;
        if (videoAspect > canvasAspect) {
          dh = cw / videoAspect;
        } else {
          dw = ch * videoAspect;
        }
        const dx = (cw - dw) / 2;
        const dy = (ch - dh) / 2;
        const scale = dw / vw; // same for width; height uses dh/vh
        face = {
          x: dx + (vw - (b.x + b.width)) * scale, // mirrored
          y: dy + b.y * (dh / vh),
          width: b.width * scale,
          height: b.height * (dh / vh),
        };
      }
    }
  } catch {}

  if (!face) {
    // fallback to center box
    const rect = canvas.getBoundingClientRect();
    const cw = rect.width;
    const ch = rect.height;
    const w = Math.min(cw, ch) * 0.5;
    face = { x: (cw - w) / 2, y: ch * 0.25, width: w, height: w * 1.2 };
  }

  if (selectedFilter === 'glasses') {
    drawGlasses(face.x, face.y, face.width, face.height);
  } else if (selectedFilter === 'mask') {
    drawMask(face.x, face.y, face.width, face.height);
  }

  requestAnimationFrame(renderLoop);
}

function setupControls() {
  (document.getElementById('btnNone') as HTMLButtonElement).onclick = () => selectedFilter = 'none';
  (document.getElementById('btnGlasses') as HTMLButtonElement).onclick = () => selectedFilter = 'glasses';
  (document.getElementById('btnMask') as HTMLButtonElement).onclick = () => selectedFilter = 'mask';
  (document.getElementById('btnArOnly') as HTMLButtonElement).onclick = () => isArOnly = !isArOnly;

  (document.getElementById('btnShot') as HTMLButtonElement).onclick = () => {
    const a = document.createElement('a');
    a.download = 'snap-ar.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  };
}

(async () => {
  await setupCamera();
  resizeCanvas();
  setupControls();
  renderLoop();
})();


