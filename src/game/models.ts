import * as THREE from 'three';
import type { CharacterData, VehicleState } from './constants';

export const isSoftwareGl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.2)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e222a';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = 'rgba(9,11,16,0.34)';
  ctx.fillRect(88, 0, 88, 512);
  ctx.fillRect(336, 0, 88, 512);

  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 20 + Math.floor(Math.random() * 42);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(8,10,14,0.38)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 28;
      cy += Math.random() * 24;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9ea6b1';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(240,244,248,0.2)' : 'rgba(65,72,82,0.18)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(60,65,74,0.52)';
  ctx.lineWidth = 3;
  for (let p = 0; p <= 256; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.26)';
  ctx.lineWidth = 1.5;
  for (let p = 2; p < 256; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2d7a40';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(98,180,104,0.28)' : 'rgba(20,68,32,0.26)';
    ctx.fillRect(x, y, 2, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSandTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#edd7a4';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,250,228,0.32)' : 'rgba(182,144,86,0.24)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 28);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBuildingFacadeTexture(
  baseHex: string,
  neonHex: string | null,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 6, 256);
  }

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(0, y + 4, 256, 1.5);
  }

  for (let row = 0; row < 8; row++) {
    const isGround = row === 7;
    for (let col = 0; col < 6; col++) {
      const wx = 9 + col * 41;
      const wy = 7 + row * 32;
      const ww = 30;
      const wh = isGround ? 24 : 20;
      const roll = Math.random();

      // Dark recessed window frame
      ctx.fillStyle = '#090f1a';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 3);

      // Glass interior gradient (warm lit apartment, cool reflective office, or sky mirror)
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (isGround && neonHex) {
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(1, neonHex);
        ctx.globalAlpha = 0.55;
      } else if (roll > 0.72) {
        grad.addColorStop(0, '#fef3c7');
        grad.addColorStop(1, '#d97706');
      } else if (roll > 0.44) {
        grad.addColorStop(0, '#e0f2fe');
        grad.addColorStop(1, '#0284c7');
      } else if (roll > 0.2) {
        grad.addColorStop(0, '#475569');
        grad.addColorStop(1, '#0f172a');
      } else {
        grad.addColorStop(0, '#1e293b');
        grad.addColorStop(1, '#090d16');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.globalAlpha = 1;

      // Diagonal crisp glass sky reflection streak
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + ww * 0.55, wy);
      ctx.lineTo(wx + ww * 0.15, wy + wh);
      ctx.lineTo(wx, wy + wh);
      ctx.closePath();
      ctx.fill();

      // Cross mullions & sill ledge
      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      ctx.fillRect(wx, wy + wh * 0.52, ww, 1.5);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(wx - 2, wy + wh + 1, ww + 4, 2.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// --- PROCEDURAL HAIR & SCALP HELPERS (Zero eye clipping, real braided relief!) ---
const HEAD_RX = 0.1866;
const HEAD_RY = 0.2173;
const HEAD_RZ = 0.1968;

let cachedBraidBumpTex: THREE.CanvasTexture | null = null;
let cachedBraidAlbedoTex: THREE.CanvasTexture | null = null;

function getBraidTextures(): { bump: THREE.CanvasTexture; map: THREE.CanvasTexture } {
  if (cachedBraidBumpTex && cachedBraidAlbedoTex) {
    return { bump: cachedBraidBumpTex, map: cachedBraidAlbedoTex };
  }
  const size = 128;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#555555';
  bCtx.fillRect(0, 0, size, size);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.fillStyle = '#d4d4d4';
  aCtx.fillRect(0, 0, size, size);

  // Repeating chevron / twisted plait segments along U (length) and V (wrap)
  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    // Left plait lobe
    const gradL = bCtx.createLinearGradient(0, y, size * 0.5, y + rowH);
    gradL.addColorStop(0, '#383838');
    gradL.addColorStop(0.5, '#f0f0f0');
    gradL.addColorStop(1, '#303030');
    bCtx.fillStyle = gradL;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size * 0.5, y + rowH * 0.55);
    bCtx.lineTo(size * 0.5, y + rowH * 1.15);
    bCtx.lineTo(0, y + rowH * 0.6);
    bCtx.closePath();
    bCtx.fill();

    // Right plait lobe
    const gradR = bCtx.createLinearGradient(size, y, size * 0.5, y + rowH);
    gradR.addColorStop(0, '#383838');
    gradR.addColorStop(0.5, '#e8e8e8');
    gradR.addColorStop(1, '#303030');
    bCtx.fillStyle = gradR;
    bCtx.beginPath();
    bCtx.moveTo(size, y);
    bCtx.lineTo(size * 0.5, y + rowH * 0.55);
    bCtx.lineTo(size * 0.5, y + rowH * 1.15);
    bCtx.lineTo(size, y + rowH * 0.6);
    bCtx.closePath();
    bCtx.fill();

    // Matching subtle neutral albedo shading so ANY hairColor tints cleanly!
    aCtx.strokeStyle = 'rgba(70,70,70,0.48)';
    aCtx.lineWidth = 2.6;
    aCtx.beginPath();
    aCtx.moveTo(0, y + rowH * 0.1);
    aCtx.lineTo(size * 0.5, y + rowH * 0.65);
    aCtx.lineTo(size, y + rowH * 0.1);
    aCtx.stroke();

    aCtx.strokeStyle = 'rgba(255,255,255,0.28)';
    aCtx.lineWidth = 1.6;
    aCtx.beginPath();
    aCtx.moveTo(0, y + rowH * 0.42);
    aCtx.lineTo(size * 0.5, y + rowH * 0.94);
    aCtx.lineTo(size, y + rowH * 0.42);
    aCtx.stroke();
  }

  cachedBraidBumpTex = new THREE.CanvasTexture(bCanvas);
  cachedBraidBumpTex.wrapS = THREE.RepeatWrapping;
  cachedBraidBumpTex.wrapT = THREE.RepeatWrapping;
  cachedBraidBumpTex.repeat.set(3, 1);

  cachedBraidAlbedoTex = new THREE.CanvasTexture(aCanvas);
  cachedBraidAlbedoTex.wrapS = THREE.RepeatWrapping;
  cachedBraidAlbedoTex.wrapT = THREE.RepeatWrapping;
  cachedBraidAlbedoTex.colorSpace = THREE.SRGBColorSpace;
  cachedBraidAlbedoTex.repeat.set(3, 1);

  return { bump: cachedBraidBumpTex, map: cachedBraidAlbedoTex };
}

function headSurfacePoint(theta: number, u: number, pad = 0.008): THREE.Vector3 {
  const rx = HEAD_RX + pad;
  const ry = HEAD_RY + pad;
  const rz = HEAD_RZ + pad;
  return new THREE.Vector3(
    Math.sin(theta) * Math.sin(u) * rx,
    Math.cos(theta) * ry,
    Math.sin(theta) * Math.cos(u) * rz
  );
}

/**
 * Analytic hairline thetaMax(u):
 * - u = 0 is FRONT center (+Z): kept strictly HIGH above eyebrows (frontY >= 0.132 vs brows top 0.098!)
 * - u = ±π/2 are TEMPLES/SIDES: curves cleanly behind outer brows above the ears
 * - u = π is BACK/NAPE (-Z): sweeps smoothly down behind neck so zero bald patch shows
 */
function hairlineThetaMax(u: number, frontY = 0.132, backY = -0.092): number {
  const cosFront = Math.max(-0.92, Math.min(0.92, frontY / HEAD_RY));
  const cosBack = Math.max(-0.92, Math.min(0.92, backY / HEAD_RY));
  const thetaFront = Math.acos(cosFront);
  const thetaBack = Math.acos(cosBack);
  const f = (1 - Math.cos(u)) * 0.5; // 0 front -> 0.5 sides -> 1 back
  return thetaFront + (thetaBack - thetaFront) * Math.pow(f, 1.38);
}

function createHairCapGeo(
  pad = 0.008,
  frontY = 0.132,
  backY = -0.092,
  uSegs = 36,
  vSegs = 14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let v = 0; v <= vSegs; v++) {
    const vf = v / vSegs;
    for (let uIdx = 0; uIdx <= uSegs; uIdx++) {
      const uf = uIdx / uSegs;
      const u = uf * Math.PI * 2;
      const tMax = hairlineThetaMax(u, frontY, backY);
      const theta = vf * tMax;
      const p = headSurfacePoint(theta, u, pad);
      positions.push(p.x, p.y, p.z);
      uvs.push(uf * 2, vf);
    }
  }

  const stride = uSegs + 1;
  for (let v = 0; v < vSegs; v++) {
    for (let uIdx = 0; uIdx < uSegs; uIdx++) {
      const a = v * stride + uIdx;
      const b = (v + 1) * stride + uIdx;
      const c = v * stride + (uIdx + 1);
      const d = (v + 1) * stride + (uIdx + 1);
      // Outward winding: (b-a) x (c-a) = dP/dv x dP/du -> outward!
      indices.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

let cachedCoilBumpTex: THREE.CanvasTexture | null = null;
let cachedCoilMapTex: THREE.CanvasTexture | null = null;
let cachedWaveBumpTex: THREE.CanvasTexture | null = null;
let cachedWaveMapTex: THREE.CanvasTexture | null = null;

function getAfroCoilTextures(): { bump: THREE.CanvasTexture; map: THREE.CanvasTexture } {
  if (cachedCoilBumpTex && cachedCoilMapTex) {
    return { bump: cachedCoilBumpTex, map: cachedCoilMapTex };
  }
  const size = 128;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#3d3d3d';
  bCtx.fillRect(0, 0, size, size);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.fillStyle = '#b8b8b8';
  aCtx.fillRect(0, 0, size, size);

  // Tight organic 4C/4B overlapping micro-coils (deterministic PRNG so texture never flickers)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 3.2 + rand() * 3.8;
    const v = 175 + Math.floor(rand() * 80);
    // Tile cleanly across borders
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (cx + ox < -r || cx + ox > size + r || cy + oy < -r || cy + oy > size + r) continue;
        bCtx.fillStyle = '#1d1d1d';
        bCtx.beginPath();
        bCtx.arc(cx + ox, cy + oy, r + 1.0, 0, Math.PI * 2);
        bCtx.fill();
        bCtx.fillStyle = `rgb(${v},${v},${v})`;
        bCtx.beginPath();
        bCtx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
        bCtx.fill();

        aCtx.strokeStyle = 'rgba(40,40,40,0.52)';
        aCtx.lineWidth = 1.1;
        aCtx.beginPath();
        aCtx.arc(cx + ox, cy + oy, r, 0.3, Math.PI * 1.65);
        aCtx.stroke();

        aCtx.fillStyle = `rgba(255,255,255,${0.08 + rand() * 0.14})`;
        aCtx.beginPath();
        aCtx.arc(cx + ox - r * 0.2, cy + oy - r * 0.2, r * 0.55, 0, Math.PI * 2);
        aCtx.fill();
      }
    }
  }

  cachedCoilBumpTex = new THREE.CanvasTexture(bCanvas);
  cachedCoilBumpTex.wrapS = THREE.RepeatWrapping;
  cachedCoilBumpTex.wrapT = THREE.RepeatWrapping;
  cachedCoilBumpTex.repeat.set(3, 3);

  cachedCoilMapTex = new THREE.CanvasTexture(aCanvas);
  cachedCoilMapTex.wrapS = THREE.RepeatWrapping;
  cachedCoilMapTex.wrapT = THREE.RepeatWrapping;
  cachedCoilMapTex.colorSpace = THREE.SRGBColorSpace;
  cachedCoilMapTex.repeat.set(3, 3);

  return { bump: cachedCoilBumpTex, map: cachedCoilMapTex };
}

function getWaveTextures(): { bump: THREE.CanvasTexture; map: THREE.CanvasTexture } {
  if (cachedWaveBumpTex && cachedWaveMapTex) {
    return { bump: cachedWaveBumpTex, map: cachedWaveMapTex };
  }
  const size = 128;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  const bImg = bCtx.createImageData(size, size);
  const aImg = aCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Smooth 360 wave ripples flowing around the scalp
      const wave = 0.5 + 0.5 * Math.sin((y / size) * Math.PI * 2 * 10 + Math.sin((x / size) * Math.PI * 2 * 2) * 1.1);
      const ridge = Math.pow(wave, 1.35);
      const bv = Math.floor(45 + ridge * 205);
      const av = Math.floor(165 + ridge * 85);
      const idx = (y * size + x) * 4;
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
      aImg.data[idx] = av;
      aImg.data[idx + 1] = av;
      aImg.data[idx + 2] = av;
      aImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);

  cachedWaveBumpTex = new THREE.CanvasTexture(bCanvas);
  cachedWaveBumpTex.wrapS = THREE.RepeatWrapping;
  cachedWaveBumpTex.wrapT = THREE.RepeatWrapping;
  cachedWaveBumpTex.repeat.set(2, 2);

  cachedWaveMapTex = new THREE.CanvasTexture(aCanvas);
  cachedWaveMapTex.wrapS = THREE.RepeatWrapping;
  cachedWaveMapTex.wrapT = THREE.RepeatWrapping;
  cachedWaveMapTex.colorSpace = THREE.SRGBColorSpace;
  cachedWaveMapTex.repeat.set(2, 2);

  return { bump: cachedWaveBumpTex, map: cachedWaveMapTex };
}

/**
 * Exact front-of-head ellipsoid Z for a given (x, y) outside the cranium.
 */
function foreheadZ(x: number, y: number, pad = 0.0085): number {
  const rx = HEAD_RX + pad;
  const ry = HEAD_RY + pad;
  const rz = HEAD_RZ + pad;
  const rem = 1 - (x * x) / (rx * rx) - (y * y) / (ry * ry);
  return Math.sqrt(Math.max(0.001, rem)) * rz;
}

/**
 * Crisp sculpted Afro / Sponge-coil volume with subtle multi-frequency coil bumpiness
 * and a clean flattened front edge sitting strictly behind the barbershop lineup!
 */
function createSculptedAfroGeo(
  rx: number,
  ry: number,
  rz: number,
  centerY: number,
  centerZ: number,
  noiseAmp = 0.014,
  flatFrontY = 0.136,
  segsU = 38,
  segsV = 24
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, segsU, segsV);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    // Subtle organic 4C curl lumpiness (never big protruding balls!)
    const n1 = Math.sin(nx * 13.7 + ny * 9.3) * Math.cos(nz * 11.4 + nx * 5.2);
    const n2 = Math.sin(ny * 19.1 - nz * 15.8) * Math.cos(nx * 17.3);
    const disp = 1 + (n1 * 0.65 + n2 * 0.35) * (noiseAmp / Math.max(0.18, rx));

    let x = nx * rx * disp;
    let y = ny * ry * disp + centerY;
    let z = nz * rz * disp + centerZ;

    // Clean crisp barbershop taper at the lower front edge so afro never hangs over forehead/eyes!
    if (z > 0.02 && y < flatFrontY) {
      y = THREE.MathUtils.lerp(y, flatFrontY, Math.min(1, (z - 0.02) / 0.08));
      // Tuck slightly into forehead hairline
      z = Math.min(z, foreheadZ(x, flatFrontY, 0.018));
    }
    // Slight natural flat-ish underside at nape
    if (y < -0.065) {
      y = THREE.MathUtils.lerp(y, -0.065, 0.55);
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Razor-sharp barbershop lineup / edge-up across the forehead with crisp 90° vertical temple corners
 * and tapered sideburns curving cleanly toward the ears!
 */
function buildCrispLineup(lineMat: THREE.Material, yLine = 0.132, halfWidth = 0.118, sideburnLen = 0.128): THREE.Group {
  const g = new THREE.Group();
  const pad = 0.0095;
  const frontPts: THREE.Vector3[] = [];
  for (let i = -8; i <= 8; i++) {
    const x = (i / 8) * halfWidth;
    frontPts.push(new THREE.Vector3(x, yLine, foreheadZ(x, yLine, pad)));
  }
  const frontBar = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(frontPts), 16, 0.0075, 6, false),
    lineMat
  );
  g.add(frontBar);

  // Crisp vertical temple bars + tapered C-cup sideburns on both sides
  [-1, 1].forEach((side) => {
    const cornerX = side * halfWidth;
    const tPts: THREE.Vector3[] = [];
    const steps = 8;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const y = THREE.MathUtils.lerp(yLine, yLine - sideburnLen, t);
      // Clean vertical drop, then crisp C-curve tucked just in front of the ear
      const x = side * THREE.MathUtils.lerp(halfWidth, HEAD_RX - 0.005, Math.pow(t, 0.65));
      const zCurve = foreheadZ(x, y, pad) * (1 - t * 0.42);
      tPts.push(new THREE.Vector3(x, y, Math.max(0.015, zCurve)));
    }
    const bar = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tPts), 10, 0.0068, 6, false),
      lineMat
    );
    g.add(bar);

    // Sharp 90-degree hairline corner dot
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.014), lineMat);
    corner.position.set(cornerX, yLine, foreheadZ(cornerX, yLine, pad));
    g.add(corner);
  });

  return g;
}

export function buildWeaponMesh(weaponId: string): THREE.Group {
  const g = new THREE.Group();
  const id = (weaponId || 'glock').toLowerCase();
  const gunMetal = new THREE.MeshStandardMaterial({ color: '#1b2432', roughness: 0.28, metalness: 0.88 });
  const slideSteel = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.22, metalness: 0.92 });
  const polymer = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.62, metalness: 0.22 });
  const accent = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.2, metalness: 0.9 });
  const glowGreen = new THREE.MeshBasicMaterial({ color: '#4ade80' });
  const glowRed = new THREE.MeshBasicMaterial({ color: '#f87171' });

  if (id.includes('blade') || id.includes('knife') || id.includes('switch')) {
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.048, 0.14),
      new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.55, metalness: 0.35 })
    );
    handle.position.set(0, -0.6, 0.07);
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.056, 0.025), accent);
    bolster.position.set(0, -0.6, 0.14);
    const button = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.042, 8), new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.9, roughness: 0.2 }));
    button.rotation.z = Math.PI / 2;
    button.position.set(0, -0.6, 0.11);
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.14, metalness: 0.96 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.034, 0.2), bladeMat);
    blade.position.set(0, -0.594, 0.25);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.065, 4), bladeMat);
    tip.rotation.x = Math.PI / 2;
    tip.rotation.y = Math.PI / 4;
    tip.scale.set(0.35, 1.0, 1.0);
    tip.position.set(0, -0.594, 0.38);
    g.add(handle, bolster, button, blade, tip);
    return g;
  }

  if (id.includes('smg')) {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.34), gunMetal);
    receiver.position.set(0, -0.575, 0.18);
    const upperRail = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.02, 0.3), polymer);
    upperRail.position.set(0, -0.52, 0.18);
    const redDotBase = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.032, 0.075), polymer);
    redDotBase.position.set(0, -0.495, 0.14);
    const redDotLens = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.026, 0.008), new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.4 }));
    redDotLens.position.set(0, -0.48, 0.165);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), glowRed);
    dot.position.set(0, -0.48, 0.165);

    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.072, 0.18), slideSteel);
    shroud.position.set(0, -0.575, 0.41);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.14, 10), accent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.568, 0.54);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.055, 10), gunMetal);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, -0.568, 0.61);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.125, 0.068), polymer);
    grip.position.set(0, -0.66, 0.07);
    grip.rotation.x = 0.24;
    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.095, 0.048), polymer);
    foregrip.position.set(0, -0.645, 0.38);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.058), gunMetal);
    mag.position.set(0, -0.68, 0.25);
    mag.rotation.x = -0.22;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.22), polymer);
    stock.position.set(0, -0.575, -0.08);
    const stockPad = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.11, 0.03), polymer);
    stockPad.position.set(0, -0.59, -0.19);
    g.add(receiver, upperRail, redDotBase, redDotLens, dot, shroud, barrel, muzzle, grip, foregrip, mag, stock, stockPad);
    return g;
  }

  if (id.includes('shotgun')) {
    const wood = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.65 });
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.3), gunMetal);
    receiver.position.set(0, -0.57, 0.16);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.56, 10), slideSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.545, 0.52);
    const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 10), gunMetal);
    magTube.rotation.x = Math.PI / 2;
    magTube.position.set(0, -0.595, 0.46);
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 10), wood);
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, -0.595, 0.44);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.12, 0.28), wood);
    stock.position.set(0, -0.615, -0.1);
    stock.rotation.x = 0.18;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), glowRed);
    bead.position.set(0, -0.515, 0.78);
    g.add(receiver, barrel, magTube, pump, stock, bead);
    return g;
  }

  if (id.includes('rifle') || id.includes('carbine') || id.includes('ar')) {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.38), gunMetal);
    receiver.position.set(0, -0.57, 0.18);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.34), polymer);
    handguard.position.set(0, -0.565, 0.52);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.24, 10), accent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.56, 0.75);
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 10), gunMetal);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, -0.56, 0.88);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.048, 0.095), polymer);
    optic.position.set(0, -0.495, 0.16);
    const opticDot = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), glowGreen);
    opticDot.position.set(0, -0.492, 0.19);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.065), gunMetal);
    mag.position.set(0, -0.695, 0.26);
    mag.rotation.x = -0.25;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.13, 0.068), polymer);
    grip.position.set(0, -0.665, 0.06);
    grip.rotation.x = 0.26;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.125, 0.26), polymer);
    stock.position.set(0, -0.585, -0.14);
    g.add(receiver, handguard, barrel, suppressor, optic, opticDot, mag, grip, stock);
    return g;
  }

  const lowerFrame = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.042, 0.26), polymer);
  lowerFrame.position.set(0, -0.605, 0.16);
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.052, 0.275), slideSteel);
  slide.position.set(0, -0.56, 0.162);
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.024, 0.068), accent);
  port.position.set(0.027, -0.556, 0.155);
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.042, 0.01), polymer);
    rib.position.set(0, -0.56, 0.055 + i * 0.018);
    g.add(rib);
  }
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.014), glowGreen);
  frontSight.position.set(0, -0.529, 0.285);
  const rearSightL = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.014), glowGreen);
  rearSightL.position.set(-0.015, -0.529, 0.04);
  const rearSightR = rearSightL.clone();
  rearSightR.position.x = 0.015;
  const guardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.075), polymer);
  guardBottom.position.set(0, -0.648, 0.13);
  const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.036, 0.012), polymer);
  guardFront.position.set(0, -0.632, 0.166);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.028, 0.01), accent);
  trigger.position.set(0, -0.625, 0.12);
  trigger.rotation.x = 0.25;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.12, 0.068), polymer);
  grip.position.set(0, -0.662, 0.055);
  grip.rotation.x = 0.24;
  const magBase = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.018, 0.074), gunMetal);
  magBase.position.set(0, -0.72, 0.038);
  const railLight = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.03, 0.07), gunMetal);
  railLight.position.set(0, -0.634, 0.235);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.055, 10), gunMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, -0.562, 0.312);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.01, 8), new THREE.MeshBasicMaterial({ color: '#020617' }));
  bore.position.set(0, -0.562, 0.341);

  g.add(lowerFrame, slide, port, frontSight, rearSightL, rearSightR, guardBottom, guardFront, trigger, grip, magBase, railLight, barrel, bore);
  return g;
}

export interface CharacterRig {
  bodyGroup: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  wepMesh: THREE.Group;
  head: THREE.Group;
  duffelMesh: THREE.Group;
  vestMesh: THREE.Group;
}

export function buildCharacterMesh(char: Partial<CharacterData>, weaponId = 'glock'): THREE.Group {
  const root = new THREE.Group();
  const hScale = char.height === 'short' ? 0.9 : char.height === 'tall' ? 1.1 : 1.0;
  const wScale =
    char.build === 'skinny' ? 0.87 : char.build === 'muscular' ? 1.14 : char.build === 'chunky' ? 1.26 : 1.0;

  const outfit = char.outfitStyle || 'jacket';
  const hat = char.hat || 'none';
  const mask = char.mask || 'none';
  const gloves = char.gloves || 'none';
  const wearingDurag = hat === 'durag_black' || hat === 'durag_pink' || hat === 'durag_gold';
  const wearingSkiMask = mask === 'ski_mask';
  const wearingAnyHeadgear = hat !== 'none' || wearingSkiMask;

  const skinMat = new THREE.MeshStandardMaterial({ color: char.skinColor || '#c68642', roughness: 0.58, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: char.shirtColor || '#ec4899', roughness: 0.72, metalness: 0.04 });
  const shirtShadeMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(char.shirtColor || '#ec4899').multiplyScalar(0.76), roughness: 0.78 });
  const innerShirtMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.8, metalness: 0.0 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: char.pantsColor || '#1e293b', roughness: 0.84, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: char.shoesColor || '#f8fafc', roughness: 0.42, metalness: 0.08 });
  const hairMat = new THREE.MeshStandardMaterial({ color: char.hairColor || '#111111', roughness: 0.84, metalness: 0.05 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45, metalness: 0.35 });

  // Hand material respects equipped gloves cleanly!
  const handMat =
    gloves === 'doctor_gloves'
      ? new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.36, metalness: 0.08 })
      : gloves === 'tactical_gloves'
        ? new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6, metalness: 0.25 })
        : skinMat;

  const bodyGroup = new THREE.Group();
  bodyGroup.scale.set(wScale, hScale, wScale);
  root.add(bodyGroup);

  // --- HIPS / PELVIS ---
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.14, 8, 14), pantsMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.scale.set(0.78, 1.0, 0.82);
  pelvis.position.y = 0.87;
  pelvis.castShadow = !isSoftwareGl;
  bodyGroup.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.196, 0.056, 18), darkTrimMat);
  belt.scale.set(1.18, 1, 0.84);
  belt.position.y = 0.945;
  bodyGroup.add(belt);
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.082, 0.056, 0.03),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.18, metalness: 0.92 })
  );
  buckle.position.set(0, 0.945, 0.168);
  bodyGroup.add(buckle);

  // --- SCULPTED LEGS ---
  const makeLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.132, 0.84, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.088, 0.42, 14), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = !isSoftwareGl;

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), pantsMat);
    knee.position.y = -0.405;

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.072, 0.36, 14), pantsMat);
    calf.position.y = -0.57;
    calf.castShadow = !isSoftwareGl;

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.017, 6, 14), pantsMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.73;

    const shoe = new THREE.Group();
    shoe.position.set(0, -0.78, 0.048);
    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.046, 0.295),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.58 })
    );
    sole.position.y = -0.04;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.088, 0.24), shoeMat);
    upper.position.set(0, 0.02, -0.02);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), shoeMat);
    toe.scale.set(0.98, 0.65, 1.12);
    toe.position.set(0, 0.01, 0.098);
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.04, 0.09), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 }));
    tongue.position.set(0, 0.056, 0.025);
    tongue.rotation.x = -0.4;
    const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.042, 0.03), shirtMat);
    heelTab.position.set(0, 0.045, -0.13);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.154, 0.022, 0.105), shirtMat);
    stripe.position.set(0, 0.02, 0.005);
    shoe.add(sole, upper, toe, tongue, heelTab, stripe);

    leg.add(thigh, knee, calf, cuff, shoe);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  bodyGroup.add(legL, legR);

  // --- SCULPTED TORSO & OUTFIT ---
  const chestWidth = char.build === 'muscular' ? 0.26 : char.build === 'skinny' ? 0.195 : 0.225;
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(chestWidth, 0.185, 0.58, 18),
    outfit === 'jacket' ? innerShirtMat : shirtMat
  );
  torso.scale.set(1.16, 1, 0.79);
  torso.position.y = 1.24;
  torso.castShadow = !isSoftwareGl;
  bodyGroup.add(torso);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(chestWidth * 0.76, 16, 12), outfit === 'jacket' ? innerShirtMat : shirtMat);
  chest.scale.set(1.38, 0.62, 0.76);
  chest.position.set(0, 1.38, 0.05);
  bodyGroup.add(chest);

  const shoulders = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.118, chestWidth * 1.38, 8, 16),
    outfit === 'tank' ? skinMat : shirtMat
  );
  shoulders.rotation.z = Math.PI / 2;
  shoulders.scale.set(1, 1, 0.9);
  shoulders.position.set(0, 1.48, 0);
  shoulders.castShadow = !isSoftwareGl;
  bodyGroup.add(shoulders);

  if (outfit === 'jacket') {
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.56, 0.305), shirtMat);
    sideL.position.set(-0.148, 1.24, 0.0);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.56, 0.305), shirtMat);
    sideR.position.set(0.148, 1.24, 0.0);
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.56, 0.13), shirtMat);
    backPanel.position.set(0, 1.24, -0.09);
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.206, 0.198, 0.055, 18), shirtShadeMat);
    hem.scale.set(1.16, 1, 0.86);
    hem.position.set(0, 0.965, 0);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.034, 8, 18), shirtShadeMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.545, 0);
    const lapelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 });
    const zipL = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.54, 0.022), lapelMat);
    zipL.position.set(-0.052, 1.24, 0.158);
    const zipR = zipL.clone();
    zipR.position.x = 0.052;
    bodyGroup.add(sideL, sideR, backPanel, hem, collar, zipL, zipR);
  } else if (outfit === 'hoodie') {
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.196, 0.19, 0.055, 18), shirtShadeMat);
    hem.scale.set(1.14, 1, 0.82);
    hem.position.set(0, 0.965, 0);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.16, 0.052), shirtShadeMat);
    pocket.position.set(0, 1.1, 0.148);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.178, 14, 12), shirtMat);
    hood.scale.set(1.15, 0.68, 1.05);
    hood.position.set(0, 1.545, -0.1);
    const stringGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.21, 6);
    const stringMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
    const sL = new THREE.Mesh(stringGeo, stringMat);
    sL.position.set(-0.06, 1.39, 0.168);
    const sR = new THREE.Mesh(stringGeo, stringMat);
    sR.position.set(0.06, 1.39, 0.168);
    bodyGroup.add(hem, pocket, hood, sL, sR);
  } else if (outfit === 'tee') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 8, 18), shirtShadeMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.535, 0.01);
    bodyGroup.add(collar);
  }

  // --- SCULPTED ARMS WITH FITTED GLOVES ---
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * (chestWidth + 0.095), 1.47, 0);

    const upperMat = outfit === 'tank' ? skinMat : shirtMat;
    const lowerMat = outfit === 'jacket' || outfit === 'hoodie' ? shirtMat : skinMat;

    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), upperMat);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.069, 0.3, 12), upperMat);
    upper.position.y = -0.15;
    upper.castShadow = !isSoftwareGl;

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), lowerMat);
    elbow.position.y = -0.3;

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.056, 0.27, 12), lowerMat);
    forearm.position.y = -0.44;
    forearm.castShadow = !isSoftwareGl;

    if (outfit === 'jacket' || outfit === 'hoodie') {
      const wristCuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 6, 12), shirtShadeMat);
      wristCuff.rotation.x = Math.PI / 2;
      wristCuff.position.y = -0.555;
      arm.add(wristCuff);
    }

    // Glove wrist cuff cleanly hugging forearm when wearing gloves
    if (gloves !== 'none') {
      const gCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.061, 0.059, 0.06, 12), handMat);
      gCuff.position.y = -0.555;
      arm.add(gCuff);
      if (gloves === 'tactical_gloves') {
        const knuckle = new THREE.Mesh(
          new THREE.BoxGeometry(0.058, 0.022, 0.072),
          new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.7 })
        );
        knuckle.position.set(0, -0.602, 0.02);
        arm.add(knuckle);
      }
    }

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.094, 0.07), handMat);
    hand.position.set(0, -0.61, 0.012);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.032, 4, 6), handMat);
    thumb.position.set(-side * 0.028, -0.592, 0.044);
    thumb.rotation.x = 0.65;

    arm.add(shoulderBall, upper, elbow, forearm, hand, thumb);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const wepMesh = buildWeaponMesh(weaponId);
  armR.add(wepMesh);
  bodyGroup.add(armL, armR);

  // --- NECK & PRECISION-MEASURED HEAD ---
  // Exact skull outer radii: RX = 0.1866, RY = 0.2173, RZ = 0.1968
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.09, 0.145, 14), skinMat);
  neck.position.y = 1.605;
  bodyGroup.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.825, 0);
  bodyGroup.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.205, 28, 22), skinMat);
  cranium.scale.set(0.91, 1.06, 0.96);
  cranium.castShadow = !isSoftwareGl;
  head.add(cranium);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.142, 16, 12), skinMat);
  jaw.scale.set(0.94, 0.72, 0.88);
  jaw.position.set(0, -0.095, 0.046);
  head.add(jaw);

  // Ears positioned accurately outside cranium sides
  const earGeo = new THREE.SphereGeometry(0.04, 10, 8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.52, 1.12, 0.74);
  earL.position.set(-0.187, -0.005, -0.01);
  const earR = earL.clone();
  earR.position.x = 0.187;
  head.add(earL, earR);

  // Nose bridge & tip
  const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.064, 0.03), skinMat);
  noseBridge.position.set(0, 0.008, 0.188);
  noseBridge.rotation.x = -0.22;
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), skinMat);
  noseTip.scale.set(1.0, 0.82, 1.05);
  noseTip.position.set(0, -0.024, 0.2);
  head.add(noseBridge, noseTip);

  // Lips
  const lipMat = new THREE.MeshStandardMaterial({ color: '#944a45', roughness: 0.62 });
  const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.056, 4, 8), lipMat);
  upperLip.rotation.z = Math.PI / 2;
  upperLip.position.set(0, -0.088, 0.178);
  const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.048, 4, 8), lipMat);
  lowerLip.rotation.z = Math.PI / 2;
  lowerLip.position.set(0, -0.102, 0.174);
  head.add(upperLip, lowerLip);

  // Eyes with sclera, iris, pupil, catchlight & eyelid crease
  const scleraMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const irisMat = new THREE.MeshBasicMaterial({ color: char.eyeColor || '#3b2417' });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#09090b' });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  [-1, 1].forEach((side) => {
    const ex = side * 0.066;
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), scleraMat);
    white.scale.set(1.15, 0.82, 0.56);
    white.position.set(ex, 0.036, 0.174);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.018, 12), irisMat);
    iris.position.set(ex, 0.036, 0.194);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.009, 10), pupilMat);
    pupil.position.set(ex, 0.036, 0.196);
    const glint = new THREE.Mesh(new THREE.CircleGeometry(0.0035, 6), glintMat);
    glint.position.set(ex + 0.006, 0.042, 0.198);
    const eyelid = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.01, 0.018), darkTrimMat);
    eyelid.position.set(ex, 0.058, 0.186);
    head.add(white, iris, pupil, glint, eyelid);

    const browH = char.eyebrows === 'thick' ? 0.024 : char.eyebrows === 'thin' ? 0.011 : 0.016;
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.068, browH, 0.022), hairMat);
    brow.position.set(ex, 0.086, 0.18);
    brow.rotation.z = side * -0.06;
    head.add(brow);
  });

  // Facial hair (hidden neatly under full ski mask / surgical mask bottom)
  if (!wearingSkiMask && mask !== 'surgical_mask' && char.facialHair && char.facialHair !== 'none') {
    if (char.facialHair === 'full_beard') {
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.158, 18, 12), hairMat);
      beard.scale.set(1.06, 0.86, 0.96);
      beard.position.set(0, -0.098, 0.055);
      head.add(beard);
    } else if (char.facialHair === 'goatee') {
      const gt = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), hairMat);
      gt.scale.set(0.95, 1.0, 0.6);
      gt.position.set(0, -0.142, 0.145);
      head.add(gt);
    } else if (char.facialHair === 'mustache') {
      const st = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.072, 4, 8), hairMat);
      st.rotation.z = Math.PI / 2;
      st.position.set(0, -0.064, 0.19);
      head.add(st);
    } else {
      const stb = new THREE.Mesh(
        new THREE.SphereGeometry(0.155, 16, 10),
        new THREE.MeshStandardMaterial({ color: char.hairColor || '#111111', transparent: true, opacity: 0.4, roughness: 0.9 })
      );
      stb.scale.set(1.04, 0.72, 0.94);
      stb.position.set(0, -0.098, 0.05);
      head.add(stb);
    }
  }

  // --- REBUILT HIGH-HAIRLINE HAIRSTYLES (Crispy barbershop lineup + real 4C afros, waves, locs & cornrows!) ---
  // Automatically forces a clean BUZZ cut when wearing a durag or ski mask, and tucks bulky hair under hats!
  const rawHs = char.hairstyle || 'fade';
  const hs = wearingDurag || wearingSkiMask ? 'buzz' : wearingAnyHeadgear ? 'tucked' : rawHs;
  const braidTex = getBraidTextures();
  const coilTex = getAfroCoilTextures();
  const waveTex = getWaveTextures();

  const hairCol = new THREE.Color(char.hairColor || '#111111');
  const skinCol = new THREE.Color(char.skinColor || '#c68642');

  const braidMat = new THREE.MeshStandardMaterial({
    color: hairCol,
    map: braidTex.map,
    bumpMap: braidTex.bump,
    bumpScale: 0.018,
    roughness: 0.7,
    metalness: 0.08,
  });
  const coilMat = new THREE.MeshStandardMaterial({
    color: hairCol,
    map: coilTex.map,
    bumpMap: coilTex.bump,
    bumpScale: 0.024,
    roughness: 0.94,
    metalness: 0.02,
  });
  const waveMat = new THREE.MeshPhysicalMaterial({
    color: hairCol,
    map: waveTex.map,
    bumpMap: waveTex.bump,
    bumpScale: 0.014,
    roughness: 0.34,
    metalness: 0.1,
    clearcoat: 0.32,
    clearcoatRoughness: 0.45,
  });
  const scalpPartMat = new THREE.MeshStandardMaterial({
    color: skinCol.clone().lerp(hairCol, 0.42),
    roughness: 0.86,
    metalness: 0.02,
  });
  const fadeSideMat = new THREE.MeshStandardMaterial({
    color: skinCol.clone().lerp(hairCol, 0.62),
    map: coilTex.map,
    bumpMap: coilTex.bump,
    bumpScale: 0.008,
    roughness: 0.9,
  });
  const lineupMat = new THREE.MeshStandardMaterial({
    color: hairCol.clone().multiplyScalar(0.88),
    roughness: 0.86,
  });
  const beadMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.22, metalness: 0.88 });

  const hairGrp = new THREE.Group();
  const makeFittedCap = (pad = 0.0085, frontY = 0.132, backY = -0.092, mat: THREE.Material = hairMat) => {
    const cap = new THREE.Mesh(createHairCapGeo(pad, frontY, backY), mat);
    cap.material = mat;
    if (mat instanceof THREE.MeshStandardMaterial) {
      cap.castShadow = !isSoftwareGl;
    }
    return cap;
  };

  if (hs === 'buzz' || hs === 'tucked') {
    if (!wearingSkiMask) {
      // Snug close-cropped buzz strictly hugging inside durag/hat perimeter with razor-sharp lineup
      hairGrp.add(makeFittedCap(0.0045, 0.132, -0.088, coilMat));
      if (!wearingAnyHeadgear) {
        hairGrp.add(buildCrispLineup(lineupMat, 0.132, 0.118, 0.125));
      }
    }
  } else if (hs === 'afro') {
    // Real tapered coil afro: sculpted 4C-textured rounded crown + crispy barbershop lineup & temple taper!
    hairGrp.add(makeFittedCap(0.006, 0.132, -0.088, fadeSideMat));
    const afroGeo = createSculptedAfroGeo(0.242, 0.215, 0.232, 0.178, -0.036, 0.014, 0.136);
    const afroMesh = new THREE.Mesh(afroGeo, coilMat);
    afroMesh.castShadow = !isSoftwareGl;
    hairGrp.add(afroMesh);
    hairGrp.add(buildCrispLineup(lineupMat, 0.132, 0.12, 0.12));
  } else if (hs === 'short_afro' || hs === 'curly_fade') {
    // Crisp skin-fade sides tapering up into a tight textured sponge-curl crown!
    hairGrp.add(makeFittedCap(0.0055, 0.132, -0.072, fadeSideMat));
    const crownGeo = createSculptedAfroGeo(
      hs === 'curly_fade' ? 0.192 : 0.205,
      hs === 'curly_fade' ? 0.118 : 0.138,
      hs === 'curly_fade' ? 0.192 : 0.202,
      hs === 'curly_fade' ? 0.168 : 0.164,
      -0.022,
      0.011,
      0.138
    );
    const crown = new THREE.Mesh(crownGeo, coilMat);
    crown.castShadow = !isSoftwareGl;
    hairGrp.add(crown);
    hairGrp.add(buildCrispLineup(lineupMat, 0.132, 0.12, 0.118));
  } else if (hs === 'hightop') {
    // Iconic razor-sharp flat-top fade: faded sides + crisp vertical lineup + textured coil box-top!
    hairGrp.add(makeFittedCap(0.0055, 0.132, -0.056, fadeSideMat));
    const topGeo = new THREE.CylinderGeometry(0.168, 0.156, 0.145, 28, 4);
    const tPos = topGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vy = tPos.getY(i);
      const vz = tPos.getZ(i);
      // Slight subtle organic coil micro-relief along walls while keeping razor-clean flat top edge
      const wobble = 1 + Math.sin(vx * 24 + vy * 16) * Math.cos(vz * 22) * 0.018;
      tPos.setXYZ(i, vx * wobble, vy, vz * wobble * 1.03);
    }
    topGeo.computeVertexNormals();
    const top = new THREE.Mesh(topGeo, coilMat);
    top.position.set(0, 0.232, -0.012);
    top.castShadow = !isSoftwareGl;
    const flatCap = new THREE.Mesh(new THREE.CylinderGeometry(0.163, 0.168, 0.018, 28), coilMat);
    flatCap.scale.set(1, 1, 1.03);
    flatCap.position.set(0, 0.308, -0.012);
    hairGrp.add(top, flatCap, buildCrispLineup(lineupMat, 0.132, 0.122, 0.112));
  } else if (hs === 'dreadlocks' || hs === 'long_locs' || hs === 'box_braids' || hs === 'twists' || hs === 'two_strand_twists') {
    const isBox = hs === 'box_braids';
    const isLong = hs === 'long_locs' || isBox;
    const isTwist = hs === 'twists' || hs === 'two_strand_twists';
    const baseLen = hs === 'long_locs' ? 0.43 : isBox ? 0.46 : hs === 'dreadlocks' ? 0.29 : hs === 'two_strand_twists' ? 0.24 : 0.175;
    const locRad = isBox ? 0.0135 : isTwist ? 0.0175 : 0.0185;

    // Clean high-hairline scalp cap (slightly visible parted scalp for box braids!) + crisp front taper lineup
    hairGrp.add(makeFittedCap(0.006, 0.134, -0.095, isBox ? scalpPartMat : fadeSideMat));
    hairGrp.add(buildCrispLineup(lineupMat, 0.132, 0.118, 0.11));

    // Crisp central part line strip running straight front-to-back over top crown
    const partPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const phi = THREE.MathUtils.lerp(0.84, -0.35, s / 10);
      partPts.push(new THREE.Vector3(0, Math.cos(phi) * (HEAD_RY + 0.009), Math.sin(phi) * (HEAD_RZ + 0.009)));
    }
    const partStrip = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(partPts), 14, 0.0065, 6, false),
      new THREE.MeshStandardMaterial({ color: char.skinColor || '#c68642', roughness: 0.72 })
    );
    hairGrp.add(partStrip);

    // 3 organic layered tiers of curved TubeGeometry locks (strictly clearing eyes & forehead!)
    const addLoc = (uStart: number, thetaStart: number, archLift: number, drapeLen: number, seed: number, withBead: boolean) => {
      const root = headSurfacePoint(thetaStart, uStart, 0.009);
      const sideSign = Math.sin(uStart) >= 0 ? 1 : -1;
      const isBack = Math.cos(uStart) < -0.25;
      const outX = Math.sin(uStart) * (archLift + 0.036);
      const outZ = Math.cos(uStart) * (isBack ? archLift + 0.045 : archLift * 0.45);
      const midWaveX = Math.sin(seed * 3.17) * (isBox ? 0.008 : 0.019);
      const midWaveZ = Math.cos(seed * 2.41) * (isBox ? 0.008 : 0.017);

      const p0 = root.clone();
      const p1 = root.clone().add(new THREE.Vector3(outX * 0.9, 0.022 + archLift * 0.45, outZ * 0.75 - (isBack ? 0.018 : 0.025)));
      if (!isBack && Math.abs(p1.x) < 0.192) p1.x = sideSign * 0.192;

      const dropZ = isBack ? Math.cos(uStart) * (0.215 + archLift * 0.55) : -0.02 + Math.cos(uStart) * 0.11;
      const p2 = new THREE.Vector3(
        p1.x * 1.08 + midWaveX,
        p1.y - drapeLen * 0.48,
        Math.min(0.03, dropZ) + midWaveZ
      );
      const p3 = new THREE.Vector3(
        p1.x * (isBox ? 1.1 : 1.14) - midWaveX * 0.8,
        p1.y - drapeLen,
        Math.min(0.04, dropZ - (isLong ? 0.03 : 0.01)) - midWaveZ * 0.6
      );

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      const geo = new THREE.TubeGeometry(curve, isLong ? 12 : 9, locRad, 7, false);
      const mesh = new THREE.Mesh(geo, braidMat);
      mesh.castShadow = !isSoftwareGl;
      hairGrp.add(mesh);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(locRad * 0.94, 6, 6), braidMat);
      tip.position.copy(p3);
      hairGrp.add(tip);

      if (isBox) {
        const knot = new THREE.Mesh(new THREE.BoxGeometry(locRad * 1.9, locRad * 1.35, locRad * 1.9), hairMat);
        knot.position.copy(p0);
        knot.lookAt(0, 0, 0);
        hairGrp.add(knot);
      }

      if (withBead) {
        const bp = curve.getPoint(0.8);
        const bead = new THREE.Mesh(new THREE.CylinderGeometry(locRad + 0.0045, locRad + 0.0045, 0.028, 8), beadMat);
        bead.position.copy(bp);
        const tangent = curve.getTangent(0.8).normalize();
        bead.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
        hairGrp.add(bead);
      }
    };

    const crownPairs = isBox ? 5 : 4;
    for (let i = 0; i < crownPairs; i++) {
      const t = i / (crownPairs - 1);
      const zBias = 0.25 + t * 0.65;
      [-1, 1].forEach((side) => {
        const u = side * (0.68 + t * 1.85);
        const len = baseLen * (0.86 + (i % 2) * 0.14);
        addLoc(u, 0.42 + zBias * 0.12, 0.045, len, i * 1.7 + side * 3.1, isBox && i % 2 === 1);
      });
    }

    const midCount = isBox ? 14 : 12;
    for (let i = 0; i < midCount; i++) {
      const u = (i / midCount) * Math.PI * 2;
      if (Math.cos(u) > 0.64) continue;
      const len = baseLen * (0.94 + Math.sin(i * 1.9) * 0.1);
      addLoc(u, 0.78 + (1 - Math.cos(u)) * 0.16, 0.032, len, 10 + i * 1.37, (isBox || hs === 'long_locs') && i % 4 === 0);
    }

    const backCount = isBox ? 11 : 9;
    for (let i = 0; i < backCount; i++) {
      const uf = i / (backCount - 1);
      const u = Math.PI * 0.56 + uf * Math.PI * 0.88;
      const len = baseLen * (0.82 + Math.cos(i * 2.1) * 0.08);
      addLoc(u, 1.38, 0.022, len, 30 + i * 1.91, isBox && i % 3 === 1);
    }
  } else if (hs === 'cornrows') {
    // Authentic braided cornrows: visible scalp part lines + crisp front lineup + 9 parallel straight-back braids!
    hairGrp.add(makeFittedCap(0.004, 0.134, -0.095, scalpPartMat));
    hairGrp.add(buildCrispLineup(lineupMat, 0.132, 0.118, 0.108));

    const rowNorms = [-0.78, -0.585, -0.39, -0.195, 0.0, 0.195, 0.39, 0.585, 0.78];
    rowNorms.forEach((xNorm, idx) => {
      const absX = Math.abs(xNorm);
      const yzScale = Math.sqrt(Math.max(0.08, 1 - xNorm * xNorm));
      const pad = 0.0115;
      const rx = HEAD_RX + pad;
      const ry = HEAD_RY + pad;
      const rz = HEAD_RZ + pad;
      const phiFront = THREE.MathUtils.lerp(0.88, 0.62, absX);
      const phiBack = THREE.MathUtils.lerp(-2.06, -1.78, absX);

      const pts: THREE.Vector3[] = [];
      const steps = 14;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const phi = THREE.MathUtils.lerp(phiFront, phiBack, t);
        const napeTuck = 1 - 0.18 * Math.pow(Math.max(0, -Math.sin(phi)), 2) * (t > 0.6 ? 1 : 0);
        pts.push(
          new THREE.Vector3(
            xNorm * rx * napeTuck,
            Math.cos(phi) * yzScale * ry,
            Math.sin(phi) * yzScale * rz
          )
        );
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      const radius = absX < 0.05 ? 0.014 : absX > 0.65 ? 0.0115 : 0.013;
      const rowMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 8, false), braidMat);
      rowMesh.castShadow = !isSoftwareGl;
      hairGrp.add(rowMesh);

      const startCap = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.88, 6, 6), braidMat);
      startCap.position.copy(pts[0]);
      hairGrp.add(startCap);

      const last = pts[pts.length - 1];
      const tailCurve = new THREE.CatmullRomCurve3([
        last,
        new THREE.Vector3(last.x * 0.94, last.y - 0.042, last.z - 0.02),
        new THREE.Vector3(last.x * 0.9, last.y - 0.088, last.z - 0.026),
      ]);
      const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 6, radius * 0.82, 6, false), braidMat);
      hairGrp.add(tail);
      if (idx % 2 === 1 && absX < 0.45) {
        const bead = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.0025, radius + 0.0025, 0.018, 8), beadMat);
        bead.position.set(last.x * 0.92, last.y - 0.072, last.z - 0.024);
        hairGrp.add(bead);
      }
    });
  } else if (hs === 'straight_long' || hs === 'long_layered' || hs === 'wavy') {
    hairGrp.add(makeFittedCap(0.009, 0.134, -0.095));
    hairGrp.add(buildCrispLineup(lineupMat, 0.133, 0.114, 0.095));
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.195, 0.42, 10, 16), hairMat);
    back.scale.set(1.04, 1.0, 0.56);
    back.position.set(0, -0.1, -0.155);
    const sideL = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.34, 6, 12), hairMat);
    sideL.position.set(-0.192, -0.055, -0.015);
    const sideR = sideL.clone();
    sideR.position.x = 0.192;
    hairGrp.add(back, sideL, sideR);
  } else if (hs === 'ponytail' || hs === 'bun') {
    hairGrp.add(makeFittedCap(0.009, 0.134, -0.095));
    hairGrp.add(buildCrispLineup(lineupMat, 0.133, 0.114, 0.098));
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.013, 8, 14),
      new THREE.MeshStandardMaterial({ color: char.shirtColor || '#ec4899' })
    );
    band.position.set(0, hs === 'bun' ? 0.228 : 0.09, hs === 'bun' ? -0.135 : -0.214);
    const tail =
      hs === 'bun'
        ? new THREE.Mesh(new THREE.SphereGeometry(0.092, 16, 12), hairMat)
        : new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.26, 6, 12), hairMat);
    tail.position.set(0, hs === 'bun' ? 0.258 : -0.02, hs === 'bun' ? -0.145 : -0.255);
    if (hs !== 'bun') tail.rotation.x = 0.22;
    hairGrp.add(band, tail);
  } else if (hs === 'spiky') {
    hairGrp.add(makeFittedCap(0.008, 0.134, -0.08));
    hairGrp.add(buildCrispLineup(lineupMat, 0.132, 0.118, 0.115));
    for (let i = -2; i <= 2; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.145, 8), hairMat);
      sp.position.set(i * 0.055, 0.252, 0.025 - Math.abs(i) * 0.025);
      sp.rotation.x = 0.22;
      sp.rotation.z = -i * 0.12;
      hairGrp.add(sp);
    }
  } else if (hs === 'bob') {
    hairGrp.add(makeFittedCap(0.009, 0.134, -0.095));
    hairGrp.add(buildCrispLineup(lineupMat, 0.133, 0.114, 0.095));
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.212, 0.238, 0.235, 24, 1, false, Math.PI * 0.34, Math.PI * 1.32),
      hairMat
    );
    shell.position.set(0, 0.005, -0.02);
    hairGrp.add(shell);
  } else if (hs === 'waves') {
    // Authentic brushed 360 waves with glossy wave-ripple texture + razor-sharp lineup & temple fade!
    hairGrp.add(makeFittedCap(0.0068, 0.132, -0.088, waveMat));
    hairGrp.add(buildCrispLineup(lineupMat, 0.132, 0.12, 0.122));
  } else {
    // Sleek sculpted Fade, Undercut, Side Part, Middle Part, Slick Back, Messy, Straight Short with crispy lineup!
    hairGrp.add(makeFittedCap(0.0065, 0.132, -0.072, fadeSideMat));
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.178, 22, 14), hairMat);
    crown.scale.set(
      hs === 'undercut' ? 0.88 : 0.99,
      hs === 'messy' ? 0.5 : 0.4,
      hs === 'slick_back' ? 1.1 : 1.0
    );
    crown.position.set(hs === 'side_part' ? 0.02 : 0, 0.194, hs === 'slick_back' ? -0.036 : -0.008);
    const front = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.155, 6, 10), hairMat);
    front.rotation.z = Math.PI / 2;
    front.scale.set(0.68, 1.0, 0.86);
    front.position.set(0, 0.184, 0.095);
    hairGrp.add(crown, front, buildCrispLineup(lineupMat, 0.132, 0.12, 0.12));
  }
  head.add(hairGrp);

  // --- PRECISION-FITTED MASKS (Zero clipping!) ---
  if (mask === 'surgical_mask') {
    const medMat = new THREE.MeshStandardMaterial({ color: '#7dd3fc', roughness: 0.72, side: THREE.DoubleSide });
    const pleatMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.78 });
    const strapMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    // Curved wrap shell over nose & mouth
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.208, 0.194, 0.15, 18, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      medMat
    );
    shield.position.set(0, -0.068, 0.015);
    // 3 horizontal pleats
    [-0.032, -0.068, -0.104].forEach((py) => {
      const pleat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.212, 0.21, 0.012, 16, 1, true, -Math.PI * 0.32, Math.PI * 0.64),
        pleatMat
      );
      pleat.position.set(0, py, 0.015);
      head.add(pleat);
    });
    // White nose bridge wire + ear loops
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.212, 0.212, 0.012, 16, 1, true, -Math.PI * 0.26, Math.PI * 0.52),
      strapMat
    );
    wire.position.set(0, 0.008, 0.015);
    [-1, 1].forEach((side) => {
      const loopTop = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.009, 0.145), strapMat);
      loopTop.position.set(side * 0.184, -0.008, 0.06);
      loopTop.rotation.y = side * -0.18;
      const loopBot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.009, 0.15), strapMat);
      loopBot.position.set(side * 0.182, -0.072, 0.055);
      loopBot.rotation.x = -0.35;
      head.add(loopTop, loopBot);
    });
    head.add(shield, wire);
  } else if (mask === 'ski_mask') {
    const knitMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.94, side: THREE.DoubleSide });
    const seamMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.92 });
    // Full snug knit balaclava covering skull + neck cleanly
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.218, 26, 20), knitMat);
    hood.scale.set(0.935, 1.075, 0.99);
    hood.position.set(0, 0.005, -0.004);
    const neckWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.118, 0.22, 18), knitMat);
    neckWrap.position.set(0, -0.15, 0);
    // Clean cut-out style eye visor frame exposing bright eyes & skin clearly
    const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.064, 0.06), skinMat);
    eyeSlit.position.set(0, 0.036, 0.175);
    const browTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.065), seamMat);
    browTrim.position.set(0, 0.074, 0.172);
    const cheekTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.065), seamMat);
    cheekTrim.position.set(0, -0.002, 0.172);
    // Re-layer eyes right over eyeSlit so eyes pop crisply through the ski mask!
    [-1, 1].forEach((side) => {
      const ex = side * 0.064;
      const white = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), scleraMat);
      white.scale.set(1.12, 0.78, 0.52);
      white.position.set(ex, 0.036, 0.196);
      const iris = new THREE.Mesh(new THREE.CircleGeometry(0.017, 10), irisMat);
      iris.position.set(ex, 0.036, 0.214);
      const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.009, 8), pupilMat);
      pupil.position.set(ex, 0.036, 0.216);
      head.add(white, iris, pupil);
    });
    head.add(hood, neckWrap, eyeSlit, browTrim, cheekTrim);
  }

  // --- PRECISION-FITTED ACCESSORIES (Shades + Chain) ---
  if (char.accessory === 'sunglasses' || char.accessory === 'both') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.18, metalness: 0.88 });
    const lensMat = new THREE.MeshPhysicalMaterial({ color: '#0891b2', roughness: 0.05, metalness: 0.78, clearcoat: 1.0 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.024), frameMat);
    frame.position.set(0, 0.06, 0.212);
    const lLens = new THREE.Mesh(new THREE.BoxGeometry(0.106, 0.058, 0.022), lensMat);
    lLens.position.set(-0.072, 0.036, 0.214);
    const rLens = lLens.clone();
    rLens.position.x = 0.072;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.016, 0.024), frameMat);
    bridge.position.set(0, 0.044, 0.215);
    const armGL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.21), frameMat);
    armGL.position.set(-0.184, 0.048, 0.1);
    const armGR = armGL.clone();
    armGR.position.x = 0.184;
    head.add(frame, lLens, rLens, bridge, armGL, armGR);
  }
  if (char.accessory === 'chain' || char.accessory === 'both') {
    // Heavy draped interlocking Cuban Link Chain + iced-out pendant flush over collarbones & chest!
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#facc15',
      roughness: 0.16,
      metalness: 0.97,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    });
    const goldDarkMat = new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.28, metalness: 0.95 });
    const diamondMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 0.18,
      roughness: 0.04,
      metalness: 0.35,
      clearcoat: 1.0,
    });

    const frontZ = outfit === 'hoodie' ? 0.208 : outfit === 'jacket' ? 0.196 : 0.192;
    const chainGrp = new THREE.Group();
    const chainCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.568, -0.098),
        new THREE.Vector3(-0.088, 1.562, -0.068),
        new THREE.Vector3(-0.128, 1.538, 0.036),
        new THREE.Vector3(-0.092, 1.468, frontZ - 0.032),
        new THREE.Vector3(0, 1.388, frontZ),
        new THREE.Vector3(0.092, 1.468, frontZ - 0.032),
        new THREE.Vector3(0.128, 1.538, 0.036),
        new THREE.Vector3(0.088, 1.562, -0.068),
      ],
      true
    );

    const linkGeo = new THREE.TorusGeometry(0.0155, 0.0068, 8, 14);
    const linkCount = 30;
    const upVec = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < linkCount; i++) {
      const t = i / linkCount;
      const pos = chainCurve.getPointAt(t);
      const tan = chainCurve.getTangentAt(t).normalize();
      const link = new THREE.Mesh(linkGeo, i % 2 === 0 ? goldMat : goldDarkMat);
      link.position.copy(pos);
      link.quaternion.setFromUnitVectors(upVec, tan);
      // Slight alternating Cuban-link flat curb twist so every link interlocks visibly & catches light!
      link.rotateY(i % 2 === 0 ? 0.36 : -0.36);
      link.scale.set(1.25, 0.85, 0.72);
      chainGrp.add(link);
    }

    // Solid bail ring attaching medallion seamlessly to the lowest V link (zero floating gap!)
    const bottomPt = chainCurve.getPointAt(0.5);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0048, 8, 12), goldMat);
    bail.position.set(bottomPt.x, bottomPt.y - 0.014, bottomPt.z + 0.004);
    bail.rotation.y = Math.PI / 2;
    chainGrp.add(bail);

    // Chunky iced-out octagonal medallion pendant with recessed diamond plate + halo studs
    const pendY = bottomPt.y - 0.056;
    const pendZ = bottomPt.z + 0.008;
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.012, 8), goldMat);
    bezel.rotation.x = Math.PI / 2 - 0.08;
    bezel.position.set(0, pendY, pendZ);
    const innerPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.0135, 8), diamondMat);
    innerPlate.rotation.x = Math.PI / 2 - 0.08;
    innerPlate.position.set(0, pendY, pendZ + 0.001);
    const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.012, 0), diamondMat);
    centerGem.scale.set(1, 1, 0.55);
    centerGem.position.set(0, pendY, pendZ + 0.01);
    chainGrp.add(bezel, innerPlate, centerGem);

    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), diamondMat);
      stud.position.set(Math.cos(a) * 0.032, pendY + Math.sin(a) * 0.032, pendZ + 0.0085);
      chainGrp.add(stud);
    }

    bodyGroup.add(chainGrp);
  }

  // --- PRECISION-FITTED HATS & SILK DURAGS (High forehead clearance, zero eye overlap!) ---
  if (wearingDurag) {
    const duragHex = hat === 'durag_pink' ? '#ec4899' : hat === 'durag_gold' ? '#eab308' : '#0f172a';
    const duragMat = new THREE.MeshPhysicalMaterial({
      color: duragHex,
      roughness: 0.26,
      metalness: hat === 'durag_gold' ? 0.65 : 0.22,
      clearcoat: 0.65,
      side: THREE.DoubleSide,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(duragHex).multiplyScalar(0.8),
      roughness: 0.35,
    });
    // Full silk wave dome cleanly hugging above the eyebrows and down to the nape
    const cap = new THREE.Mesh(createHairCapGeo(0.012, 0.128, -0.098), duragMat);
    // Forehead line band tilted upward in front (rotation.x = PI/2 - 0.20 lifts front clear above brows!)
    const foreheadBand = new THREE.Mesh(new THREE.TorusGeometry(0.194, 0.018, 8, 28), bandMat);
    foreheadBand.rotation.x = Math.PI / 2 - 0.2;
    foreheadBand.scale.set(0.95, 1.02, 1.0);
    foreheadBand.position.set(0, 0.104, -0.008);
    // Center seam stitching ridge running straight front-to-back over exact durag contour
    const seamPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 14; s++) {
      const phi = THREE.MathUtils.lerp(0.92, -2.02, s / 14);
      seamPts.push(new THREE.Vector3(0, Math.cos(phi) * (HEAD_RY + 0.015), Math.sin(phi) * (HEAD_RZ + 0.015)));
    }
    const seam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seamPts), 22, 0.0065, 6, false), bandMat);
    // Flowing back cape drape + tied knot + two silk tails
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.21, 0.24, 16, 1, true, Math.PI * 0.65, Math.PI * 0.7), duragMat);
    cape.position.set(0, -0.05, -0.06);
    cape.rotation.x = 0.14;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), bandMat);
    knot.position.set(0, 0.02, -0.22);
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.016), duragMat);
    tailL.position.set(-0.028, -0.095, -0.238);
    tailL.rotation.z = -0.14;
    tailL.rotation.x = 0.14;
    const tailR = tailL.clone();
    tailR.position.x = 0.028;
    tailR.rotation.z = 0.14;
    head.add(cap, foreheadBand, seam, cape, knot, tailL, tailR);
  } else if (hat === 'cap') {
    const hatMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.62, side: THREE.DoubleSide });
    const accentMat = new THREE.MeshStandardMaterial({ color: char.shirtColor || '#ec4899', roughness: 0.55 });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.218, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45), hatMat);
    crown.scale.set(0.95, 0.92, 1.02);
    crown.position.set(0, 0.112, -0.008);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.202, 0.013, 6, 28), accentMat);
    band.rotation.x = Math.PI / 2 - 0.1;
    band.position.set(0, 0.128, -0.006);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.21, 0.02, 20, 1, false, -Math.PI * 0.44, Math.PI * 0.88), hatMat);
    brim.position.set(0, 0.132, 0.148);
    brim.rotation.x = 0.1;
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), accentMat);
    btn.position.set(0, 0.312, -0.008);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.024, 0.022), accentMat);
    strap.position.set(0, 0.106, -0.218);
    head.add(crown, band, brim, btn, strap);
  } else if (hat === 'bucket') {
    const hatMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72, side: THREE.DoubleSide });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#06b6d4', roughness: 0.55 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.135, 24), hatMat);
    crown.position.set(0, 0.188, -0.006);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.222, 0.03, 24), bandMat);
    band.position.set(0, 0.138, -0.006);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.325, 0.052, 26, 1, true), hatMat);
    brim.position.set(0, 0.12, -0.006);
    head.add(crown, band, brim);
  } else if (hat === 'fedora') {
    const hatMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.65, side: THREE.DoubleSide });
    const bandMat = new THREE.MeshStandardMaterial({ color: char.shirtColor || '#ec4899', roughness: 0.4 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.166, 0.21, 0.165, 24), hatMat);
    crown.scale.set(0.95, 1.0, 1.06);
    crown.position.set(0, 0.205, -0.005);
    const pinch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.26), new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.85 }));
    pinch.position.set(0, 0.278, -0.005);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.204, 0.21, 0.034, 24), bandMat);
    band.scale.set(0.96, 1.0, 1.06);
    band.position.set(0, 0.148, -0.005);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.02, 28), hatMat);
    brim.scale.set(0.96, 1.0, 1.08);
    brim.position.set(0, 0.128, -0.005);
    head.add(crown, pinch, band, brim);
  } else if (hat === 'beanie') {
    const knit = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.92, side: THREE.DoubleSide });
    const cuffMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.95 });
    const dome = new THREE.Mesh(createHairCapGeo(0.017, 0.13, -0.082), knit);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.204, 0.032, 10, 26), cuffMat);
    cuff.rotation.x = Math.PI / 2 - 0.18;
    cuff.scale.set(0.95, 1.02, 1.0);
    cuff.position.set(0, 0.112, -0.006);
    head.add(dome, cuff);
  }

  // Tactical heist duffel bag strapped across the back (hidden until player grabs cash!)
  const duffelMesh = new THREE.Group();
  const bagMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.78, metalness: 0.1 });
  const strapMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.9 });
  const zipMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3, metalness: 0.85 });
  const cashMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.65 });
  const bagBody = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.56, 16), bagMat);
  bagBody.rotation.z = Math.PI / 2 + 0.32;
  bagBody.scale.set(0.84, 1, 0.78);
  const strap1 = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.015, 6, 16), strapMat);
  strap1.rotation.y = Math.PI / 2;
  strap1.rotation.z = 0.32;
  strap1.position.x = -0.14;
  const strap2 = strap1.clone();
  strap2.position.x = 0.14;
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.022), zipMat);
  zip.rotation.z = 0.32;
  zip.position.set(0, 0.115, -0.04);
  const cashPeek = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.075), cashMat);
  cashPeek.rotation.z = 0.28;
  cashPeek.position.set(0.06, 0.135, -0.035);
  const sidePouchL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), strapMat);
  sidePouchL.rotation.z = Math.PI / 2 + 0.32;
  sidePouchL.position.set(-0.28, -0.09, 0);
  const sidePouchR = sidePouchL.clone();
  sidePouchR.position.set(0.28, 0.09, 0);
  duffelMesh.add(bagBody, strap1, strap2, zip, cashPeek, sidePouchL, sidePouchR);
  duffelMesh.position.set(0, 1.24, -0.245);
  duffelMesh.visible = false;
  bodyGroup.add(duffelMesh);

  // Visible Tactical Kevlar Vest (shown whenever player wears armor > 0)
  const vestMesh = new THREE.Group();
  const vestBaseMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.84, metalness: 0.08 });
  const vestPlateMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.68, metalness: 0.16 });
  const vestTrimMat = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.78, metalness: 0.1 });
  const vestPatchMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.45, emissive: '#0c4a6e', emissiveIntensity: 0.35 });

  // Wrap-around ballistic core & side cummerbund
  const vestCore = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.42, 0.31), vestBaseMat);
  vestCore.position.set(0, 1.24, 0.005);
  // Front & rear armor plates
  const plateFront = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.045), vestPlateMat);
  plateFront.position.set(0, 1.255, 0.155);
  const plateBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.35, 0.045), vestPlateMat);
  plateBack.position.set(0, 1.255, -0.145);
  // Heavy padded shoulder straps
  const vStrapL = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.16, 0.315), vestTrimMat);
  vStrapL.position.set(-0.15, 1.485, 0.005);
  const vStrapR = vStrapL.clone();
  vStrapR.position.x = 0.15;
  // Front MOLLE mag pouches (3 across abdomen)
  for (const px of [-0.115, 0, 0.115]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.125, 0.042), vestTrimMat);
    pouch.position.set(px, 1.155, 0.188);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.032, 0.046), vestBaseMat);
    flap.position.set(px, 1.208, 0.19);
    vestMesh.add(pouch, flap);
  }
  // Subtle Velcro chest badge & neck guard rim
  const chestPatch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.038, 0.012), vestPatchMat);
  chestPatch.position.set(0, 1.355, 0.18);
  const backPatch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.042, 0.012), vestPatchMat);
  backPatch.position.set(0, 1.355, -0.17);
  const neckGuard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.042, 0.25), vestBaseMat);
  neckGuard.position.set(0, 1.462, -0.005);
  // Side buckle clips
  const sideClipL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.075, 0.16), vestTrimMat);
  sideClipL.position.set(-0.252, 1.14, 0.005);
  const sideClipR = sideClipL.clone();
  sideClipR.position.x = 0.252;

  vestMesh.add(vestCore, plateFront, plateBack, vStrapL, vStrapR, chestPatch, backPatch, neckGuard, sideClipL, sideClipR);
  vestMesh.visible = false;
  bodyGroup.add(vestMesh);

  root.userData = { bodyGroup, legL, legR, armL, armR, wepMesh, head, duffelMesh, vestMesh } satisfies CharacterRig;
  return root;
}

/**
 * Compact seated NPC driver visible right through the tinted car windows!
 */
export function buildSeatedDriver(shirtColor = '#38bdf8', skinColor = '#c68642'): THREE.Group {
  const d = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.6 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.24), shirtMat);
  torso.position.y = 0.25;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), skinMat);
  head.scale.set(0.92, 1.04, 0.96);
  head.position.y = 0.68;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.172, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, 0.7, -0.01);
  // Arms reaching forward to hold the steering wheel
  [-0.22, 0.22].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.44, 8), shirtMat);
    arm.rotation.x = Math.PI / 2.5;
    arm.position.set(ax, 0.36, 0.22);
    d.add(arm);
  });
  d.add(torso, head, hair);
  return d;
}

export interface VehicleRig {
  body: THREE.Mesh;
  bodyMat: THREE.MeshPhysicalMaterial;
  cab: THREE.Mesh;
  hl1: THREE.Mesh;
  hl2: THREE.Mesh;
  smoke: THREE.Mesh;
  wheels: THREE.Group[];
  driverMesh: THREE.Group;
  baseColor: THREE.Color;
}

/**
 * Upgraded vehicle builder with LIGHTLY TINTED SEE-THROUGH WINDOWS,
 * full interior (seats, dash, steering wheel, console), seated NPC driver,
 * alloy wheels, brake calipers, mirrors, chrome grille, spoiler/rack/bed, exhausts & plate.
 */
export function buildVehicleMesh(
  v: Pick<VehicleState, 'cat' | 'color'> & { subtype?: string; hasDriver?: boolean; driverColor?: string }
): THREE.Group {
  const g = new THREE.Group();
  const isTruck = v.cat === 'truck';
  const isSuv = v.cat === 'suv';
  const isSport = !isTruck && !isSuv && ((v.subtype || '').toLowerCase().includes('sport') || v.color === '#ef4444' || v.color === '#ec4899');
  const w = isTruck ? 2.48 : isSuv ? 2.24 : 2.12;
  const h = isTruck ? 1.48 : isSuv ? 1.24 : isSport ? 0.78 : 0.86;
  const l = isTruck ? 5.35 : isSuv ? 4.65 : 4.45;
  const chassisY = isTruck ? 0.82 : isSuv ? 0.78 : 0.62;

  const baseColor = new THREE.Color(v.color || '#3b82f6');
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    roughness: 0.2,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55, metalness: 0.35 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.82 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.14, metalness: 0.96 });
  // Lightly tinted SEE-THROUGH glass windows!
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.32,
    roughness: 0.06,
    metalness: 0.18,
    clearcoat: 1.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#dbeafe', roughness: 0.18, metalness: 0.94 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: isSport ? '#ef4444' : '#facc15', roughness: 0.4, metalness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#0f1115', roughness: 0.92, metalness: 0.0 });
  const plateMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });

  // Lower chassis
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.62, l), bodyMat);
  body.position.y = chassisY;
  body.castShadow = !isSoftwareGl;
  body.receiveShadow = !isSoftwareGl;
  g.add(body);

  // Sloped hood deck
  const hoodLen = isTruck ? l * 0.34 : isSuv ? l * 0.3 : l * 0.33;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.18, hoodLen), bodyMat);
  hood.position.set(0, chassisY + h * 0.31, l / 2 - hoodLen / 2 - 0.08);
  hood.rotation.x = 0.08;
  g.add(hood);

  // Bumpers, lip & side skirts
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.28, 0.28), trimMat);
  fBump.position.set(0, chassisY - h * 0.22, l / 2 + 0.04);
  const fLip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.07, 0.22), isSport ? bodyMat : chromeMat);
  fLip.position.set(0, chassisY - h * 0.34, l / 2 + 0.1);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.28, 0.26), trimMat);
  rBump.position.set(0, chassisY - h * 0.22, -l / 2 - 0.04);
  const sideSkirtL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, l * 0.56), trimMat);
  sideSkirtL.position.set(-w / 2 - 0.02, chassisY - h * 0.24, 0);
  const sideSkirtR = sideSkirtL.clone();
  sideSkirtR.position.x = w / 2 + 0.02;
  g.add(fBump, fLip, rBump, sideSkirtL, sideSkirtR);

  // Chrome slatted grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, 0.28, 0.08), trimMat);
  grille.position.set(0, chassisY - 0.02, l / 2 + 0.02);
  g.add(grille);
  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.032, 0.095), chromeMat);
    slat.position.set(0, chassisY - 0.02 + i * 0.075, l / 2 + 0.025);
    g.add(slat);
  }

  // --- HOLLOW CABIN WITH ROOF, PILLARS, INTERIOR, STEERING WHEEL & SEATED DRIVER ---
  const cabLen = isTruck ? l * 0.38 : isSuv ? l * 0.6 : l * 0.52;
  const cabZ = isTruck ? 0.58 : isSuv ? -0.35 : -0.22;
  const cabH = isTruck ? h * 0.54 : isSuv ? h * 0.56 : h * 0.62;
  const beltY = chassisY + h * 0.31;
  const roofY = beltY + cabH;

  // Roof cap (kept as `cab` for VehicleRig compatibility)
  const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.12, cabLen), bodyMat);
  cab.position.set(0, roofY, cabZ);
  cab.castShadow = !isSoftwareGl;
  g.add(cab);

  // 4 thin roof pillars so windows are truly open/see-through!
  const pxOff = w * 0.4;
  const pzOff = cabLen * 0.45;
  [[-pxOff, pzOff], [pxOff, pzOff], [-pxOff, -pzOff], [pxOff, -pzOff]].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, cabH, 0.11), trimMat);
    pillar.position.set(px, beltY + cabH / 2, cabZ + pz);
    g.add(pillar);
  });

  // Interior dash, steering wheel & seats
  const dash = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.24, 0.4), interiorMat);
  dash.position.set(0, beltY + 0.08, cabZ + cabLen * 0.32);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 14), trimMat);
  wheel.position.set(-w * 0.21, beltY + 0.2, cabZ + cabLen * 0.18);
  wheel.rotation.x = 0.5;
  const seatFL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.16), seatMat);
  seatFL.position.set(-w * 0.21, beltY + 0.16, cabZ - 0.15);
  const seatFR = seatFL.clone();
  seatFR.position.x = w * 0.21;
  g.add(dash, wheel, seatFL, seatFR);

  // Seated NPC driver inside the car (visible through tinted windows!)
  const driverMesh = buildSeatedDriver(v.driverColor || '#06b6d4');
  driverMesh.position.set(-w * 0.21, beltY - 0.18, cabZ - 0.02);
  driverMesh.visible = !!v.hasDriver;
  g.add(driverMesh);

  // Lightly tinted transparent windows (front windshield, rear glass, side glass)
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.82, cabH * 0.96), glassMat);
  frontGlass.position.set(0, beltY + cabH / 2, cabZ + cabLen / 2);
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.82, cabH * 0.94), glassMat);
  rearGlass.position.set(0, beltY + cabH / 2, cabZ - cabLen / 2);
  rearGlass.rotation.y = Math.PI;
  const sideGlassL = new THREE.Mesh(new THREE.PlaneGeometry(cabLen * 0.94, cabH * 0.92), glassMat);
  sideGlassL.position.set(-w * 0.425, beltY + cabH / 2, cabZ);
  sideGlassL.rotation.y = -Math.PI / 2;
  const sideGlassR = sideGlassL.clone();
  sideGlassR.position.x = w * 0.425;
  sideGlassR.rotation.y = Math.PI / 2;
  g.add(frontGlass, rearGlass, sideGlassL, sideGlassR);

  // Side mirrors & chrome door handles
  [-1, 1].forEach((side) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.18), bodyMat);
    mirror.position.set(side * (w / 2 + 0.12), beltY + 0.12, cabZ + cabLen * 0.34);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.2), chromeMat);
    handle.position.set(side * (w / 2 + 0.02), chassisY + h * 0.12, cabZ);
    g.add(mirror, handle);
  });

  if (isTruck) {
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.14, l * 0.42), trimMat);
    bedFloor.position.set(0, beltY, -l * 0.26);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, l * 0.42), bodyMat);
    railL.position.set(-w * 0.42, beltY + 0.11, -l * 0.26);
    const railR = railL.clone();
    railR.position.x = w * 0.42;
    const rollBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w * 0.82, 8), chromeMat);
    rollBar.rotation.z = Math.PI / 2;
    rollBar.position.set(0, roofY - 0.06, cabZ - cabLen / 2 - 0.16);
    g.add(bedFloor, railL, railR, rollBar);
  } else if (isSuv) {
    [-w * 0.3, w * 0.3].forEach((rx) => {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, cabLen * 0.72), chromeMat);
      rack.position.set(rx, roofY + 0.09, cabZ - 0.12);
      g.add(rack);
    });
  } else if (isSport) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.08, 0.34), trimMat);
    wing.position.set(0, beltY + 0.38, -l / 2 + 0.22);
    [-0.62, 0.62].forEach((sx) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.14), trimMat);
      strut.position.set(sx, beltY + 0.2, -l / 2 + 0.22);
      g.add(strut);
    });
    g.add(wing);
  }

  [-0.56, 0.56].forEach((ex) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 10), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, chassisY - h * 0.28, -l / 2 - 0.1);
    g.add(pipe);
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.19, 0.03), plateMat);
  plate.position.set(0, chassisY - 0.06, -l / 2 - 0.03);
  g.add(plate);

  // Wheels + Brake Calipers + Arches
  const wheelR = isTruck ? 0.48 : isSuv ? 0.45 : 0.4;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.32, 18);
  const rimRingGeo = new THREE.CylinderGeometry(wheelR * 0.66, wheelR * 0.66, 0.335, 16);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.22, 0.36, 10);
  const spokeGeo = new THREE.BoxGeometry(wheelR * 1.18, 0.085, 0.06);
  const wheels: THREE.Group[] = [];
  const offsets: Array<[number, number]> = [
    [-w / 2 - 0.02, l * 0.31],
    [w / 2 + 0.02, l * 0.31],
    [-w / 2 - 0.02, -l * 0.31],
    [w / 2 + 0.02, -l * 0.31],
  ];
  offsets.forEach(([wx, wz]) => {
    const wheelGrp = new THREE.Group();
    wheelGrp.position.set(wx, wheelR, wz);
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(rimRingGeo, trimMat);
    rim.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(hubGeo, rimMat);
    hub.rotation.z = Math.PI / 2;
    const sp1 = new THREE.Mesh(spokeGeo, rimMat);
    sp1.position.x = Math.sign(wx) * 0.145;
    sp1.rotation.y = Math.PI / 2;
    const sp2 = sp1.clone();
    sp2.rotation.x = Math.PI / 3;
    const sp3 = sp1.clone();
    sp3.rotation.x = -Math.PI / 3;
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.2), caliperMat);
    caliper.position.set(Math.sign(wx) * 0.05, 0.06, 0.12);
    wheelGrp.add(tire, rim, hub, sp1, sp2, sp3, caliper);
    g.add(wheelGrp);
    wheels.push(wheelGrp);

    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, wheelR * 2.15), trimMat);
    arch.position.set(wx - Math.sign(wx) * 0.06, wheelR * 2 + 0.03, wz);
    g.add(arch);
  });

  const hlMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  const tlMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.1), hlMat);
  hl1.position.set(-w * 0.32, chassisY + 0.08, l / 2 + 0.02);
  const hl2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.1), hlMat);
  hl2.position.set(w * 0.32, chassisY + 0.08, l / 2 + 0.02);
  const tlBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.11, 0.09), tlMat);
  tlBar.position.set(0, chassisY + 0.1, -l / 2 - 0.015);
  g.add(hl1, hl2, tlBar);

  const smoke = new THREE.Mesh(
    new THREE.SphereGeometry(0.65, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#475569', transparent: true, opacity: 0.65 })
  );
  smoke.position.set(0, 1.55, l / 2 - 0.5);
  smoke.visible = false;
  g.add(smoke);

  g.userData = { body, bodyMat, cab, hl1, hl2, smoke, wheels, driverMesh, baseColor } satisfies VehicleRig;
  return g;
}

export function buildCloudCluster(mat: THREE.MeshLambertMaterial): THREE.Group {
  const g = new THREE.Group();
  const puffs = 4 + Math.floor(Math.random() * 4);
  for (let i = 0; i < puffs; i++) {
    const r = 7 + Math.random() * 8;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), mat);
    puff.scale.set(1.35 + Math.random() * 0.4, 0.52 + Math.random() * 0.2, 1.0);
    puff.position.set((i - puffs / 2) * 11, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 9);
    g.add(puff);
  }
  return g;
}

export function buildPalmTree(): THREE.Group {
  const palm = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.72 });
  const coconutMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.85 });

  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.3 - i * 0.04, 0.4 - i * 0.04, 2.2, 8), trunkMat);
    seg.position.set(i * 0.16, 1 + i * 1.95, 0);
    seg.rotation.z = -0.08;
    seg.castShadow = !isSoftwareGl;
    palm.add(seg);
  }

  const topX = 0.58;
  const topY = 8.2;
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 7), coconutMat);
    nut.position.set(topX + Math.cos(a) * 0.34, topY - 0.45, Math.sin(a) * 0.34);
    palm.add(nut);
  }
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.8, 4.5, 4), leafMat);
    frond.position.set(topX + Math.cos(ang) * 1.65, topY - 0.28, Math.sin(ang) * 1.65);
    frond.rotation.z = Math.PI / 2.55;
    frond.rotation.y = -ang;
    palm.add(frond);
  }
  return palm;
}

export function buildStreetBench(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.85 });
  const iron = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.75 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.56), wood);
  seat.position.y = 0.48;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 0.08), wood);
  back.position.set(0, 0.78, -0.26);
  back.rotation.x = -0.14;
  [-0.85, 0.85].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.52), iron);
    leg.position.set(lx, 0.24, 0);
    g.add(leg);
  });
  g.add(seat, back);
  return g;
}

export function buildTrashCan(): THREE.Group {
  const g = new THREE.Group();
  const can = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.26, 0.82, 10),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.65 })
  );
  can.position.y = 0.41;
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.33, 0.33, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5, metalness: 0.7 })
  );
  lid.position.y = 0.84;
  g.add(can, lid);
  return g;
}

export function buildFireHydrant(): THREE.Group {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.42, metalness: 0.35 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.62, 10), red);
  body.position.y = 0.31;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), red);
  cap.position.y = 0.62;
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8), red);
  nozzle.rotation.z = Math.PI / 2;
  nozzle.position.y = 0.42;
  g.add(body, cap, nozzle);
  return g;
}

export function buildBusStop(): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.8 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.35, roughness: 0.1 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.8), metal);
  roof.position.y = 2.6;
  const back = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.08), glass);
  back.position.set(0, 1.35, -0.78);
  [-2.0, 2.0].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 8), metal);
    post.position.set(px, 1.3, -0.75);
    g.add(post);
  });
  const bench = buildStreetBench();
  bench.position.set(0, 0, -0.2);
  g.add(roof, back, bench);
  return g;
}

export function buildBeachUmbrella(color: string): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 2.5, 6),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4, metalness: 0.5 })
  );
  pole.position.y = 1.25;
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.9, 0.65, 8),
    new THREE.MeshStandardMaterial({ color, roughness: 0.82 })
  );
  canopy.position.y = 2.48;
  const towel = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.04, 2.1),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 })
  );
  towel.position.set(0.75, 0.03, 0);
  g.add(pole, canopy, towel);
  return g;
}

export function buildLifeguardTower(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.78 });
  const accent = new THREE.MeshStandardMaterial({ color: '#06b6d4', roughness: 0.55 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 4.2), wood);
  deck.position.y = 2.8;
  const hut = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 3.0), accent);
  hut.position.y = 4.1;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.1, 4), wood);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 5.85;
  [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.8, 0.24), wood);
    leg.position.set(lx, 1.4, lz);
    g.add(leg);
  });
  g.add(deck, hut, roof);
  return g;
}

export function buildBushPlanter(): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.55, 2.2),
    new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.88 })
  );
  box.position.y = 0.275;
  const bushMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.88 });
  const bush1 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), bushMat);
  bush1.position.set(0, 0.82, 0);
  const bush2 = new THREE.Mesh(new THREE.SphereGeometry(0.58, 10, 8), bushMat);
  bush2.position.set(0.5, 0.72, 0.35);
  g.add(box, bush1, bush2);
  return g;
}

export function buildBoat(color: string): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.92, 7.6),
    new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.2, clearcoat: 0.9 })
  );
  hull.position.y = 0.46;
  const bow = new THREE.Mesh(
    new THREE.ConeGeometry(1.98, 2.2, 4),
    new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.2, clearcoat: 0.9 })
  );
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.0, 1.0, 0.46);
  bow.position.set(0, 0.46, 4.9);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.86, 0.22, 7.2),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
  );
  stripe.position.y = 0.62;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.95, 0.92, 2.9),
    new THREE.MeshPhysicalMaterial({ color: '#0f172a', roughness: 0.1, clearcoat: 1.0 })
  );
  cabin.position.set(0, 1.28, -0.4);
  g.add(hull, bow, stripe, cabin);
  return g;
}

export function buildParkFountain(): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.74 });
  const water = new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.08, metalness: 0.12, clearcoat: 1.0 });
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.75, 22), stone);
  basin.position.y = 0.375;
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 0.15, 22), water);
  pool.position.y = 0.7;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 2.4, 14), stone);
  column.position.y = 1.4;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 0.9, 0.4, 16), stone);
  bowl.position.y = 2.4;
  const jet = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.9, 10), new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.72 }));
  jet.position.y = 3.4;
  g.add(basin, pool, column, bowl, jet);
  return g;
}
