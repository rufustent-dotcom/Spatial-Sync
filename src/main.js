import * as THREE from 'three';

const app = document.getElementById('app');
const UPLOAD_ENDPOINT = 'http://127.0.0.1:8000/upload';

// 1. Rear Camera Video Layer
const video = document.createElement('video');
video.setAttribute('playsinline', '');
video.muted = true;
video.autoplay = true;
Object.assign(video.style, {
  position: 'fixed',
  inset: '0',
  width: '100vw',
  height: '100vh',
  objectFit: 'cover',
  zIndex: '1'
});
app.appendChild(video);

async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: false
    });
    video.srcObject = stream;
    await video.play();
  } catch (err) {
    console.error('Camera access failed:', err);
    const banner = document.createElement('div');
    banner.textContent = `Camera error: ${err.message}`;
    Object.assign(banner.style, {
      position: 'fixed',
      top: '16px',
      left: '16px',
      right: '16px',
      padding: '12px',
      background: 'rgba(220, 38, 38, 0.85)',
      color: '#fff',
      fontFamily: 'monospace',
      fontSize: '13px',
      borderRadius: '8px',
      zIndex: '10'
    });
    app.appendChild(banner);
  }
}

// 2. Transparent Three.js Viewport Overlay
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.z = 3.2;

const renderer = new THREE.WebGLRenderer({
  alpha: true,
  antialias: true,
  preserveDrawingBuffer: true
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
Object.assign(renderer.domElement.style, {
  position: 'fixed',
  inset: '0',
  zIndex: '2',
  touchAction: 'none'
});
app.appendChild(renderer.domElement);

// 3. Wireframe Cube + Edge Highlight
const geometry = new THREE.BoxGeometry(1.2, 1.2, 1.2);
const edges = new THREE.EdgesGeometry(geometry);
const lineMaterial = new THREE.LineBasicMaterial({ color: 0x00f0ff });
const wireframeCube = new THREE.LineSegments(edges, lineMaterial);

const fillMaterial = new THREE.MeshBasicMaterial({
  color: 0x00f0ff,
  transparent: true,
  opacity: 0.08,
  depthWrite: false
});
wireframeCube.add(new THREE.Mesh(geometry, fillMaterial));
scene.add(wireframeCube);

// 4. Touch & Pointer Controls
let isDragging = false;
let prevX = 0;
let prevY = 0;
let velX = 0.004;
let velY = 0.006;
let initialPinchDist = null;
let initialScale = 1;

const canvas = renderer.domElement;

canvas.addEventListener('pointerdown', (e) => {
  isDragging = true;
  prevX = e.clientX;
  prevY = e.clientY;
  velX = 0;
  velY = 0;
});

canvas.addEventListener('pointermove', (e) => {
  if (!isDragging || initialPinchDist !== null) return;
  const dx = e.clientX - prevX;
  const dy = e.clientY - prevY;
  prevX = e.clientX;
  prevY = e.clientY;

  velY = dx * 0.008;
  velX = dy * 0.008;
  wireframeCube.rotation.y += velY;
  wireframeCube.rotation.x += velX;
});

window.addEventListener('pointerup', () => {
  isDragging = false;
});

canvas.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);

      if (initialPinchDist === null) {
        initialPinchDist = dist;
        initialScale = wireframeCube.scale.x;
      } else {
        const nextScale = THREE.MathUtils.clamp(
          initialScale * (dist / initialPinchDist),
          0.3,
          3.0
        );
        wireframeCube.scale.setScalar(nextScale);
      }
    }
  },
  { passive: true }
);

canvas.addEventListener('touchend', () => {
  initialPinchDist = null;
});

// 5. Offscreen Compositor + MediaRecorder
const compositeCanvas = document.createElement('canvas');
const compositeCtx = compositeCanvas.getContext('2d');

function syncCompositeSize() {
  compositeCanvas.width = window.innerWidth;
  compositeCanvas.height = window.innerHeight;
}
syncCompositeSize();

function drawVideoCover(ctx, vid, targetW, targetH) {
  if (vid.readyState < 2) return;
  const vw = vid.videoWidth;
  const vh = vid.videoHeight;
  if (!vw || !vh) return;

  const scale = Math.max(targetW / vw, targetH / vh);
  const drawW = vw * scale;
  const drawH = vh * scale;
  const offsetX = (targetW - drawW) / 2;
  const offsetY = (targetH - drawH) / 2;

  ctx.drawImage(vid, offsetX, offsetY, drawW, drawH);
}

let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;
let recordStartTime = 0;
let timerInterval = null;
let currentBlob = null;
let currentUrl = null;
let currentFilename = '';

const recordBtn = document.createElement('button');
recordBtn.textContent = '● REC';
Object.assign(recordBtn.style, {
  position: 'fixed',
  bottom: '28px',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: '10',
  padding: '12px 24px',
  borderRadius: '999px',
  border: '2px solid rgba(255, 255, 255, 0.4)',
  background: 'rgba(15, 23, 42, 0.78)',
  color: '#ff4d4f',
  fontFamily: 'monospace',
  fontSize: '15px',
  fontWeight: '700',
  letterSpacing: '0.05em',
  backdropFilter: 'blur(6px)',
  cursor: 'pointer'
});
app.appendChild(recordBtn);

// 6. In-App Preview Modal
const previewModal = document.createElement('div');
Object.assign(previewModal.style, {
  position: 'fixed',
  inset: '0',
  zIndex: '20',
  display: 'none',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '14px',
  padding: '18px',
  background: 'rgba(2, 6, 23, 0.92)',
  backdropFilter: 'blur(8px)',
  fontFamily: 'monospace',
  color: '#e2e8f0'
});

const previewVideo = document.createElement('video');
previewVideo.controls = true;
previewVideo.loop = true;
previewVideo.playsInline = true;
Object.assign(previewVideo.style, {
  maxWidth: '100%',
  maxHeight: '62vh',
  borderRadius: '12px',
  border: '1px solid rgba(0, 240, 255, 0.35)',
  background: '#000'
});

const statusText = document.createElement('div');
statusText.style.fontSize = '12px';
statusText.style.color = '#94a3b8';
statusText.style.textAlign = 'center';

const btnRow = document.createElement('div');
Object.assign(btnRow.style, {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  justifyContent: 'center'
});

function makeActionBtn(label, bg, color = '#fff') {
  const b = document.createElement('button');
  b.textContent = label;
  Object.assign(b.style, {
    padding: '10px 16px',
    borderRadius: '8px',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    background: bg,
    color,
    fontFamily: 'monospace',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer'
  });
  return b;
}

const downloadBtn = makeActionBtn('⬇ Download', '#0284c7');
const uploadBtn = makeActionBtn('⬆ POST to Local', '#0f766e');
const closeBtn = makeActionBtn('✕ Discard / Close', '#334155');

btnRow.append(downloadBtn, uploadBtn, closeBtn);
previewModal.append(previewVideo, statusText, btnRow);
app.appendChild(previewModal);

function openPreview(blob, filename) {
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentBlob = blob;
  currentFilename = filename;
  currentUrl = URL.createObjectURL(blob);
  previewVideo.src = currentUrl;
  const mb = (blob.size / (1024 * 1024)).toFixed(2);
  statusText.textContent = `${filename} (${mb} MB)`;
  previewModal.style.display = 'flex';
  recordBtn.style.display = 'none';
  previewVideo.play().catch(() => {});
}

function closePreview() {
  previewVideo.pause();
  previewVideo.removeAttribute('src');
  previewVideo.load();
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
  currentBlob = null;
  previewModal.style.display = 'none';
  recordBtn.style.display = 'block';
}

downloadBtn.addEventListener('click', () => {
  if (!currentUrl) return;
  const a = document.createElement('a');
  a.href = currentUrl;
  a.download = currentFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  statusText.textContent = `Downloaded ${currentFilename}`;
});

uploadBtn.addEventListener('click', async () => {
  if (!currentBlob) return;
  uploadBtn.disabled = true;
  statusText.textContent = `Uploading to ${UPLOAD_ENDPOINT}...`;
  try {
    const formData = new FormData();
    formData.append('file', currentBlob, currentFilename);
    const res = await fetch(UPLOAD_ENDPOINT, {
      method: 'POST',
      body: formData
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    statusText.textContent = `Uploaded OK → ${UPLOAD_ENDPOINT}`;
  } catch (err) {
    statusText.textContent = `Upload failed: ${err.message} (check HTTPS/CORS)`;
  } finally {
    uploadBtn.disabled = false;
  }
});

closeBtn.addEventListener('click', closePreview);

function getSupportedMimeType() {
  const types = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm'
  ];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
}

function startRecording() {
  recordedChunks = [];
  const stream = compositeCanvas.captureStream(30);
  const mimeType = getSupportedMimeType();

  mediaRecorder = mimeType
    ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 })
    : new MediaRecorder(stream);

  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      recordedChunks.push(e.data);
    }
  };

  mediaRecorder.onstop = () => {
    const blob = new Blob(recordedChunks, {
      type: mimeType || 'video/webm'
    });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    openPreview(blob, `spatial-sync-${stamp}.webm`);
  };

  mediaRecorder.start(200);
  isRecording = true;
  recordStartTime = Date.now();
  recordBtn.style.background = 'rgba(220, 38, 38, 0.9)';
  recordBtn.style.color = '#fff';
  recordBtn.textContent = '■ STOP 00:00';

  timerInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - recordStartTime) / 1000);
    const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const secs = String(elapsed % 60).padStart(2, '0');
    recordBtn.textContent = `■ STOP ${mins}:${secs}`;
  }, 500);
}

function stopRecording() {
  if (!mediaRecorder || mediaRecorder.state === 'inactive') return;
  mediaRecorder.stop();
  isRecording = false;
  clearInterval(timerInterval);
  recordBtn.style.background = 'rgba(15, 23, 42, 0.78)';
  recordBtn.style.color = '#ff4d4f';
  recordBtn.textContent = '● REC';
}

recordBtn.addEventListener('click', () => {
  if (isRecording) {
    stopRecording();
  } else {
    startRecording();
  }
});

// 7. Resize & Render Loop
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  syncCompositeSize();
});

function animate() {
  requestAnimationFrame(animate);

  if (!isDragging) {
    wireframeCube.rotation.y += velY;
    wireframeCube.rotation.x += velX;
    velX *= 0.94;
    velY *= 0.94;
  }

  renderer.render(scene, camera);

  if (isRecording) {
    const w = compositeCanvas.width;
    const h = compositeCanvas.height;
    compositeCtx.clearRect(0, 0, w, h);
    drawVideoCover(compositeCtx, video, w, h);
    compositeCtx.drawImage(renderer.domElement, 0, 0, w, h);
  }
}

startCamera();
animate();
