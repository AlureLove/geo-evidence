// 3D generative trefoil torus knot hero sculpture for #sculpture canvas.
// Uses WebGL1 with a depth-occluded solid core and an aesthetic Canvas 2D fallback.

const canvas = document.getElementById('sculpture');
const motionBtn = document.getElementById('motion');

if (canvas) {
  initSculpture(canvas, motionBtn);
}

function initSculpture(canvasEl, toggleBtn) {
  // ---- Motion & Accessibility State ----
  const reducedMotionQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  let paused = Boolean(reducedMotionQuery?.matches);
  let userToggled = false;
  let isInView = true;
  let isDocVisible = !document.hidden;
  let rafId = 0;
  let elapsed = 0;
  let lastFrameTime = 0;

  // CSS dimensions and device pixel ratio
  let cssWidth = 0;
  let cssHeight = 0;
  let dpr = 1;

  // Pointer parallax state (fine pointer only)
  const pointer = {
    targetX: 0,
    targetY: 0,
    x: 0,
    y: 0,
  };

  function syncMotionButton() {
    if (!toggleBtn) return;
    toggleBtn.dataset.paused = paused ? 'true' : 'false';
    const label = paused
      ? toggleBtn.dataset.play || 'Play animation'
      : toggleBtn.dataset.pause || 'Pause animation';
    toggleBtn.setAttribute('aria-label', label);
    toggleBtn.setAttribute('title', label);
  }

  // ---- Deterministic Seeded PRNG (Mulberry32) ----
  function createRng(seed) {
    let a = seed >>> 0;
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- Parametric Tapered Fluted Trefoil Torus Knot ----
  // (p=2, q=3) knot with generous inner holes and sculpted diagonal proportion.
  const KNOT_R0 = 1.0;
  const KNOT_R1 = 0.43;
  const KNOT_Z1 = 0.56;
  const RIBBON_TWIST_OFFSET = 0.62;
  const LOCAL_SCALE_X = 1.12;
  const LOCAL_SCALE_Y = 0.94;
  const LOCAL_SCALE_Z = 1.05;

  const _p = new Float32Array(3);
  const _t = new Float32Array(3);
  const _n = new Float32Array(3);
  const _b = new Float32Array(3);

  function evalSpineFrame(u) {
    const c2 = Math.cos(2 * u);
    const s2 = Math.sin(2 * u);
    const c3 = Math.cos(3 * u);
    const s3 = Math.sin(3 * u);

    const r = KNOT_R0 + KNOT_R1 * c3;
    _p[0] = r * c2;
    _p[1] = r * s2;
    _p[2] = KNOT_Z1 * s3;

    const dr = -3 * KNOT_R1 * s3;
    let tx = dr * c2 - 2 * r * s2;
    let ty = dr * s2 + 2 * r * c2;
    let tz = 3 * KNOT_Z1 * c3;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen;
    ty /= tLen;
    tz /= tLen;
    _t[0] = tx;
    _t[1] = ty;
    _t[2] = tz;

    // Smooth non-vanishing radial vector from torus centerline to knot spine.
    const dx = KNOT_R1 * c3 * c2;
    const dy = KNOT_R1 * c3 * s2;
    const dz = KNOT_Z1 * s3;
    const dotDT = dx * tx + dy * ty + dz * tz;
    let n0x = dx - dotDT * tx;
    let n0y = dy - dotDT * ty;
    let n0z = dz - dotDT * tz;
    const nLen = Math.hypot(n0x, n0y, n0z) || 1;
    n0x /= nLen;
    n0y /= nLen;
    n0z /= nLen;

    const b0x = ty * n0z - tz * n0y;
    const b0y = tz * n0x - tx * n0z;
    const b0z = tx * n0y - ty * n0x;

    const ct = Math.cos(RIBBON_TWIST_OFFSET);
    const st = Math.sin(RIBBON_TWIST_OFFSET);
    _n[0] = ct * n0x + st * b0x;
    _n[1] = ct * n0y + st * b0y;
    _n[2] = ct * n0z + st * b0z;

    _b[0] = -st * n0x + ct * b0x;
    _b[1] = -st * n0y + ct * b0y;
    _b[2] = -st * n0z + ct * b0z;
  }

  function evalSurfacePoint(u, v, radiusScale, outPos) {
    evalSpineFrame(u);
    const lobe = 0.5 + 0.5 * Math.cos(3 * u - 0.32);
    const taper = 0.54 + 0.5 * Math.pow(lobe, 0.85);
    const flute = 1.0 + 0.08 * Math.cos(6 * v) + 0.028 * Math.cos(12 * v);
    const a = 0.325 * taper * flute * radiusScale;
    const b = 0.135 * taper * flute * radiusScale;
    const cv = Math.cos(v);
    const sv = Math.sin(v);

    const x = _p[0] + a * cv * _n[0] + b * sv * _b[0];
    const y = _p[1] + a * cv * _n[1] + b * sv * _b[1];
    const z = _p[2] + a * cv * _n[2] + b * sv * _b[2];

    outPos[0] = x * LOCAL_SCALE_X;
    outPos[1] = y * LOCAL_SCALE_Y;
    outPos[2] = z * LOCAL_SCALE_Z;
  }

  const _pCenter = new Float32Array(3);
  const _pU1 = new Float32Array(3);

  function evalSurfacePointAndNormal(u, v, radiusScale, outPos, outNorm) {
    evalSpineFrame(u);
    const lobe = 0.5 + 0.5 * Math.cos(3 * u - 0.32);
    const taper = 0.54 + 0.5 * Math.pow(lobe, 0.85);
    const flute = 1.0 + 0.08 * Math.cos(6 * v) + 0.028 * Math.cos(12 * v);
    const dFlute = -0.48 * Math.sin(6 * v) - 0.336 * Math.sin(12 * v);

    const baseA = 0.325 * taper * radiusScale;
    const baseB = 0.135 * taper * radiusScale;
    const a = baseA * flute;
    const b = baseB * flute;
    const cv = Math.cos(v);
    const sv = Math.sin(v);

    _pCenter[0] = _p[0] * LOCAL_SCALE_X;
    _pCenter[1] = _p[1] * LOCAL_SCALE_Y;
    _pCenter[2] = _p[2] * LOCAL_SCALE_Z;

    outPos[0] = (_p[0] + a * cv * _n[0] + b * sv * _b[0]) * LOCAL_SCALE_X;
    outPos[1] = (_p[1] + a * cv * _n[1] + b * sv * _b[1]) * LOCAL_SCALE_Y;
    outPos[2] = (_p[2] + a * cv * _n[2] + b * sv * _b[2]) * LOCAL_SCALE_Z;

    // Exact analytical partial derivative dS/dv avoids redundant spine evaluations.
    const dAcv = baseA * (dFlute * cv - flute * sv);
    const dBsv = baseB * (dFlute * sv + flute * cv);
    const dvx = (dAcv * _n[0] + dBsv * _b[0]) * LOCAL_SCALE_X;
    const dvy = (dAcv * _n[1] + dBsv * _b[1]) * LOCAL_SCALE_Y;
    const dvz = (dAcv * _n[2] + dBsv * _b[2]) * LOCAL_SCALE_Z;

    const eps = 0.0022;
    evalSurfacePoint(u + eps, v, radiusScale, _pU1);
    const dux = _pU1[0] - outPos[0];
    const duy = _pU1[1] - outPos[1];
    const duz = _pU1[2] - outPos[2];

    let nx = duy * dvz - duz * dvy;
    let ny = duz * dvx - dux * dvz;
    let nz = dux * dvy - duy * dvx;

    // Guarantee outward normal relative to the knot spine.
    const rx = outPos[0] - _pCenter[0];
    const ry = outPos[1] - _pCenter[1];
    const rz = outPos[2] - _pCenter[2];
    if (nx * rx + ny * ry + nz * rz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }

    const nLen = Math.hypot(nx, ny, nz) || 1;
    outNorm[0] = nx / nLen;
    outNorm[1] = ny / nLen;
    outNorm[2] = nz / nLen;
  }

  // ---- Orbit Curve Evaluator ----
  const ORBIT_DEFS = [
    { rx: 1.94, ry: 1.28, rotX: 1.14, rotY: -0.44, rotZ: 0.34, speed: 0.085, pulses: 2 },
    { rx: 1.82, ry: 1.06, rotX: -0.78, rotY: 0.62, rotZ: -0.52, speed: -0.068, pulses: 2 },
    { rx: 1.62, ry: 1.44, rotX: 0.38, rotY: 0.94, rotZ: 0.72, speed: 0.052, pulses: 1 },
  ];

  function evalOrbitPoint(def, theta, out) {
    const x0 = Math.cos(theta) * def.rx;
    const y0 = Math.sin(theta) * def.ry;
    const z0 = 0;

    // Rotate X -> Y -> Z
    const cx = Math.cos(def.rotX);
    const sx = Math.sin(def.rotX);
    const y1 = y0 * cx - z0 * sx;
    const z1 = y0 * sx + z0 * cx;

    const cy = Math.cos(def.rotY);
    const sy = Math.sin(def.rotY);
    const x2 = x0 * cy + z1 * sy;
    const z2 = -x0 * sy + z1 * cy;

    const cz = Math.cos(def.rotZ);
    const sz = Math.sin(def.rotZ);
    out[0] = x2 * cz - y1 * sz;
    out[1] = x2 * sz + y1 * cz;
    out[2] = z2;
  }

  // ---- Shared 3D Rotation Matrix (Row-major 3x3) ----
  // Produces a dramatic ascending lower-left to upper-right diagonal pose.
  const rotMat = new Float32Array(9);

  function computeRotationMatrix(t, px, py, outMat) {
    // Slow continuous rotation around the sculpture's tilted axis + calm breathing sway.
    const spin = 0.24 + t * 0.115;
    const pitch = 0.86 + Math.sin(t * 0.23) * 0.075 + py * 0.11;
    const yaw = -0.38 + Math.cos(t * 0.17) * 0.085 + px * 0.14;
    const roll = 0.58 + Math.sin(t * 0.13) * 0.035;

    // Local spin around knot Z first, then pitch (X), yaw (Y), diagonal roll (Z).
    const cs = Math.cos(spin);
    const ss = Math.sin(spin);
    const cx = Math.cos(pitch);
    const sx = Math.sin(pitch);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cz = Math.cos(roll);
    const sz = Math.sin(roll);

    // M1 = Rx(pitch) * Rz(spin)
    const a00 = cs;
    const a01 = -ss;
    const a02 = 0;
    const a10 = cx * ss;
    const a11 = cx * cs;
    const a12 = -sx;
    const a20 = sx * ss;
    const a21 = sx * cs;
    const a22 = cx;

    // M2 = Ry(yaw) * M1
    const b00 = cy * a00 + sy * a20;
    const b01 = cy * a01 + sy * a21;
    const b02 = cy * a02 + sy * a22;
    const b10 = a10;
    const b11 = a11;
    const b12 = a12;
    const b20 = -sy * a00 + cy * a20;
    const b21 = -sy * a01 + cy * a21;
    const b22 = -sy * a02 + cy * a22;

    // Out = Rz(roll) * M2
    outMat[0] = cz * b00 - sz * b10;
    outMat[1] = cz * b01 - sz * b11;
    outMat[2] = cz * b02 - sz * b12;
    outMat[3] = sz * b00 + cz * b10;
    outMat[4] = sz * b01 + cz * b11;
    outMat[5] = sz * b02 + cz * b12;
    outMat[6] = b20;
    outMat[7] = b21;
    outMat[8] = b22;
  }

  // ---- Geometry Builder (Shared by WebGL and Canvas 2D Fallback) ----
  function isCompactDevice() {
    const coarse =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const smallViewport = Math.min(window.innerWidth || 800, window.innerHeight || 800) < 520;
    const lowCores =
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency > 0 &&
      navigator.hardwareConcurrency <= 4;
    return coarse || smallViewport || lowCores;
  }

  function buildSceneData(compact) {
    const rng = createRng(20260417);
    const pos = new Float32Array(3);
    const norm = new Float32Array(3);
    let maxKnotRadius = 0;

    // 1. Solid Core Occlusion & Subtle Fresnel Veil Mesh
    const meshU = compact ? 132 : 200;
    const meshV = compact ? 14 : 20;
    const meshVertCount = (meshU + 1) * (meshV + 1);
    const meshCorePos = new Float32Array(meshVertCount * 3);
    const meshVeilData = new Float32Array(meshVertCount * 7); // pos(3), norm(3), uNorm(1)
    const meshIndices = new Uint16Array(meshU * meshV * 6);

    let vIdx = 0;
    for (let iu = 0; iu <= meshU; iu++) {
      const uNorm = iu / meshU;
      const u = uNorm * Math.PI * 2;
      for (let iv = 0; iv <= meshV; iv++) {
        const v = (iv / meshV) * Math.PI * 2;

        // Inset solid core for hardware Z-occlusion without obscuring grazing backfaces.
        evalSurfacePoint(u, v, 0.80, pos);
        meshCorePos[vIdx * 3] = pos[0];
        meshCorePos[vIdx * 3 + 1] = pos[1];
        meshCorePos[vIdx * 3 + 2] = pos[2];

        // Outer subtle Fresnel veil at 0.965 radius.
        evalSurfacePointAndNormal(u, v, 0.965, pos, norm);
        const o7 = vIdx * 7;
        meshVeilData[o7] = pos[0];
        meshVeilData[o7 + 1] = pos[1];
        meshVeilData[o7 + 2] = pos[2];
        meshVeilData[o7 + 3] = norm[0];
        meshVeilData[o7 + 4] = norm[1];
        meshVeilData[o7 + 5] = norm[2];
        meshVeilData[o7 + 6] = uNorm;
        vIdx++;
      }
    }

    let iPtr = 0;
    const stride = meshV + 1;
    for (let iu = 0; iu < meshU; iu++) {
      for (let iv = 0; iv < meshV; iv++) {
        const a = iu * stride + iv;
        const b = (iu + 1) * stride + iv;
        const c = (iu + 1) * stride + (iv + 1);
        const d = iu * stride + (iv + 1);
        meshIndices[iPtr++] = a;
        meshIndices[iPtr++] = b;
        meshIndices[iPtr++] = d;
        meshIndices[iPtr++] = b;
        meshIndices[iPtr++] = c;
        meshIndices[iPtr++] = d;
      }
    }

    // 2. Sculpted Point-Cloud Scanline Ridges + Transverse Cross-Ribs + Ionized Edge Sparks
    // Vertex layout (10 floats): pos(3), norm(3), uNorm(1), sizeWeight(1), ridgeFlag(1), jitter(1)
    const strands = compact ? 28 : 40;
    const uSamples = compact ? 340 : 540;
    const ribRings = compact ? 40 : 64;
    const ribDots = compact ? 32 : 46;
    const sparkCount = compact ? 220 : 380;

    const totalBasePoints = strands * uSamples + ribRings * ribDots + sparkCount;
    const fillPoints = new Float32Array(totalBasePoints * 10);
    const spinePointsList = [];
    const bloomPointsList = [];

    let fillPtr = 0;

    for (let s = 0; s < strands; s++) {
      const t = (s / strands) * Math.PI * 2;
      // Concentrate scanlines slightly toward the sharp sweeping ribbon edges (v=0, pi).
      const vBase = t - 0.14 * Math.sin(2 * t);
      const isEdgeSpine = s === 0 || s === strands / 2;
      const isMajorRidge = isEdgeSpine || s % 4 === 0;
      const baseWeight = isEdgeSpine ? 1.62 : isMajorRidge ? 1.32 : 0.78 + (s % 2) * 0.26;

      for (let i = 0; i < uSamples; i++) {
        const uNorm = (i + (s % 3) * 0.33) / uSamples;
        const u = uNorm * Math.PI * 2;
        // One smooth helical revolution along the full closed loop.
        const v = vBase + u;
        const microR = isEdgeSpine ? 1.018 : isMajorRidge ? 1.011 : 1.004;
        evalSurfacePointAndNormal(u, v, microR, pos, norm);

        const rad = Math.hypot(pos[0], pos[1], pos[2]);
        if (rad > maxKnotRadius) maxKnotRadius = rad;

        const jitter = rng();
        const sizeW = baseWeight * (0.86 + jitter * 0.34);
        const ridgeBoost = isEdgeSpine ? 1.0 : isMajorRidge ? 0.72 : 0.30;

        if (isMajorRidge) {
          spinePointsList.push(
            pos[0], pos[1], pos[2],
            norm[0], norm[1], norm[2],
            uNorm, sizeW, ridgeBoost, jitter
          );
          // Sample sparse crest bloom halo sprites along the main sculptural spines.
          if (i % (compact ? 11 : 10) === 0) {
            bloomPointsList.push(
              pos[0], pos[1], pos[2],
              norm[0], norm[1], norm[2],
              uNorm, isEdgeSpine ? 1.25 : 0.95, ridgeBoost, jitter
            );
          }
        } else {
          fillPoints[fillPtr++] = pos[0];
          fillPoints[fillPtr++] = pos[1];
          fillPoints[fillPtr++] = pos[2];
          fillPoints[fillPtr++] = norm[0];
          fillPoints[fillPtr++] = norm[1];
          fillPoints[fillPtr++] = norm[2];
          fillPoints[fillPtr++] = uNorm;
          fillPoints[fillPtr++] = sizeW;
          fillPoints[fillPtr++] = ridgeBoost;
          fillPoints[fillPtr++] = jitter;
        }
      }
    }

    // Transverse cross-sectional dotted scanline rings revealing 3D curvature.
    for (let r = 0; r < ribRings; r++) {
      const uNorm = r / ribRings;
      const u = uNorm * Math.PI * 2;
      for (let k = 0; k < ribDots; k++) {
        const v = (k / ribDots) * Math.PI * 2;
        evalSurfacePointAndNormal(u, v, 1.001, pos, norm);
        const jitter = rng();
        fillPoints[fillPtr++] = pos[0];
        fillPoints[fillPtr++] = pos[1];
        fillPoints[fillPtr++] = pos[2];
        fillPoints[fillPtr++] = norm[0];
        fillPoints[fillPtr++] = norm[1];
        fillPoints[fillPtr++] = norm[2];
        fillPoints[fillPtr++] = uNorm;
        fillPoints[fillPtr++] = 0.62 + jitter * 0.26;
        fillPoints[fillPtr++] = 0.36;
        fillPoints[fillPtr++] = jitter;
      }
    }

    // Fine ionized halo sparks hovering delicately just outside the ribbon crests.
    for (let i = 0; i < sparkCount; i++) {
      const uNorm = rng();
      const u = uNorm * Math.PI * 2;
      // Cluster softly near the sweeping outer edges (v ~ 0, pi).
      const edgeSide = i % 2 === 0 ? 0 : Math.PI;
      const v = edgeSide + (rng() - 0.5) * 1.15 + u;
      const lift = 1.04 + rng() * 0.14;
      evalSurfacePointAndNormal(u, v, lift, pos, norm);
      const jitter = rng();
      fillPoints[fillPtr++] = pos[0];
      fillPoints[fillPtr++] = pos[1];
      fillPoints[fillPtr++] = pos[2];
      fillPoints[fillPtr++] = norm[0];
      fillPoints[fillPtr++] = norm[1];
      fillPoints[fillPtr++] = norm[2];
      fillPoints[fillPtr++] = uNorm;
      fillPoints[fillPtr++] = 0.42 + jitter * 0.55;
      fillPoints[fillPtr++] = 0.85;
      fillPoints[fillPtr++] = jitter;
    }

    const fillPointData = fillPoints.subarray(0, fillPtr);
    const spinePointData = new Float32Array(spinePointsList);
    const bloomPointData = new Float32Array(bloomPointsList);

    // 3. Fine Connecting Topological Threads (GL_LINES)
    // Layout (8 floats/vertex): pos(3), norm(3), uNorm(1), alphaWeight(1)
    const threadVerts = [];
    const threadStrands = compact ? 10 : 16;
    const threadSteps = compact ? 150 : 240;
    const pA = new Float32Array(3);
    const nA = new Float32Array(3);
    const pB = new Float32Array(3);
    const nB = new Float32Array(3);

    for (let s = 0; s < threadStrands; s++) {
      const t = (s / threadStrands) * Math.PI * 2;
      const vBase = t - 0.14 * Math.sin(2 * t);
      const isEdge = s === 0 || s === threadStrands / 2;
      const w = isEdge ? 1.0 : 0.72;
      for (let i = 0; i < threadSteps; i++) {
        const u0Norm = i / threadSteps;
        const u1Norm = (i + 1) / threadSteps;
        const u0 = u0Norm * Math.PI * 2;
        const u1 = u1Norm * Math.PI * 2;
        evalSurfacePointAndNormal(u0, vBase + u0, 1.005, pA, nA);
        evalSurfacePointAndNormal(u1, vBase + u1, 1.005, pB, nB);
        threadVerts.push(
          pA[0], pA[1], pA[2], nA[0], nA[1], nA[2], u0Norm, w,
          pB[0], pB[1], pB[2], nB[0], nB[1], nB[2], u1Norm % 1, w
        );
      }
    }

    // Subtle delicate cross-topology provenance chords across tight local ribbon folds.
    const chordCount = compact ? 20 : 34;
    for (let c = 0; c < chordCount; c++) {
      const u0Norm = (c / chordCount + 0.013) % 1;
      const u1Norm = (u0Norm + 0.042) % 1;
      const v0 = ((c * 1.618) % 1) * Math.PI * 2;
      const v1 = v0 + Math.PI * (0.45 + (c % 3) * 0.22);
      evalSurfacePointAndNormal(u0Norm * Math.PI * 2, v0, 1.002, pA, nA);
      evalSurfacePointAndNormal(u1Norm * Math.PI * 2, v1, 1.002, pB, nB);
      threadVerts.push(
        pA[0], pA[1], pA[2], nA[0], nA[1], nA[2], u0Norm, 0.42,
        pB[0], pB[1], pB[2], nB[0], nB[1], nB[2], u1Norm, 0.42
      );
    }

    const threadData = new Float32Array(threadVerts);

    // 4. Delicate 3D Orbital Citation Trails (GL_LINES) + Tracer Wakes (GL_POINTS)
    // Line layout (6 floats): pos(3), angleNorm(1), orbitIdx(1), speed(1)
    const orbitSteps = compact ? 110 : 160;
    const orbitVerts = [];
    for (let oi = 0; oi < ORBIT_DEFS.length; oi++) {
      const def = ORBIT_DEFS[oi];
      for (let i = 0; i < orbitSteps; i++) {
        const a0 = i / orbitSteps;
        const a1 = (i + 1) / orbitSteps;
        evalOrbitPoint(def, a0 * Math.PI * 2, pA);
        evalOrbitPoint(def, a1 * Math.PI * 2, pB);
        orbitVerts.push(
          pA[0], pA[1], pA[2], a0, oi, def.speed,
          pB[0], pB[1], pB[2], a1, oi, def.speed
        );
      }
    }
    const orbitLineData = new Float32Array(orbitVerts);

    // 5. Sparse Distant Specks & Precision Crosshair Stars
    // Layout (7 floats): x, y, z, size, kind(0=speck, 1=crosshair), colorMix, twinklePhase
    const speckCount = compact ? 36 : 58;
    const starSpecs = [];

    for (let i = 0; i < speckCount; i++) {
      // Distributed gracefully in an outer 3D shell so specks frame the sculpture.
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const rad = 1.45 + rng() * 0.85;
      const sx = rad * Math.sin(phi) * Math.cos(theta);
      const sy = rad * Math.sin(phi) * Math.sin(theta);
      const sz = (rng() - 0.5) * 1.8 - 0.3;
      starSpecs.push(sx, sy, sz, 1.3 + rng() * 1.9, 0, rng(), rng() * Math.PI * 2);
    }

    // Art-directed precision crosshair stars in balanced outer negative space.
    const crosshairCoords = [
      [-1.78, 1.42, 0.35, 11.5, 0.95],
      [1.82, -1.24, 0.25, 10.5, 0.88],
      [-1.92, -0.58, -0.4, 8.8, 0.45],
      [1.56, 1.54, -0.25, 9.6, 0.72],
      [0.32, 1.92, 0.1, 8.2, 0.62],
      [-0.58, -1.86, 0.15, 9.2, 0.85],
      [1.98, 0.36, -0.5, 8.0, 0.38],
      [-1.18, 1.78, -0.6, 7.4, 0.5],
      [0.98, -1.78, -0.45, 7.8, 0.42],
    ];
    const activeCrosshairs = compact ? crosshairCoords.slice(0, 6) : crosshairCoords;
    for (let i = 0; i < activeCrosshairs.length; i++) {
      const c = activeCrosshairs[i];
      starSpecs.push(c[0], c[1], c[2], c[3], 1, c[4], rng() * Math.PI * 2);
    }

    const starData = new Float32Array(starSpecs);

    return {
      compact,
      maxKnotRadius: maxKnotRadius || 1.85,
      meshCorePos,
      meshVeilData,
      meshIndices,
      fillPointData,
      fillCount: fillPointData.length / 10,
      spinePointData,
      spineCount: spinePointData.length / 10,
      bloomPointData,
      bloomCount: bloomPointData.length / 10,
      threadData,
      threadVertCount: threadData.length / 8,
      orbitLineData,
      orbitVertCount: orbitLineData.length / 6,
      starData,
      starCount: starData.length / 7,
    };
  }

  // ---- Projection Parameters ----
  function computeProjection(maxRadius, width, height) {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    const aspect = safeW / safeH;
    const camZ = maxRadius * 3.15;
    // Exact bounding-sphere angular extent guarantees zero cropping at any angle.
    const tanHalf = maxRadius / Math.sqrt(camZ * camZ - maxRadius * maxRadius);
    const fillRatio = 0.985;
    const focal = fillRatio / tanHalf;
    const scaleX = aspect >= 1 ? focal / aspect : focal;
    const scaleY = aspect >= 1 ? focal : focal * aspect;
    return { camZ, scaleX, scaleY };
  }

  // =========================================================================
  // WebGL1 Renderer
  // =========================================================================
  function createWebGLRenderer(scene) {
    let gl = null;
    try {
      gl = canvasEl.getContext('webgl', {
        alpha: true,
        antialias: true,
        depth: true,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: 'default',
        preserveDrawingBuffer: false,
      });
    } catch {
      return null;
    }
    if (!gl) return null;

    const maxPointSize = Math.min(
      64,
      (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1] || 64
    );

    const FRAG_PREC = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
      #else
        precision mediump float;
      #endif
    `;

    // Shared GLSL lighting & electric-lime -> mint -> teal -> blue-green palette.
    const LIGHTING_GLSL = `
      vec3 evalPalette(float crest, float facing, float fresnel, float pulse) {
        vec3 deepShadow = vec3(0.068, 0.375, 0.445);
        vec3 richTeal   = vec3(0.115, 0.690, 0.665);
        vec3 mint       = vec3(0.390, 0.975, 0.720);
        vec3 limeCrest  = vec3(0.790, 1.000, 0.285); // #c9ff49
        vec3 hotPeak    = vec3(0.945, 1.000, 0.680);

        float t = clamp(crest + pulse * 0.26, 0.0, 1.0);
        vec3 frontCol = mix(deepShadow, richTeal, smoothstep(0.02, 0.30, t));
        frontCol = mix(frontCol, mint, smoothstep(0.30, 0.60, t));
        frontCol = mix(frontCol, limeCrest, smoothstep(0.58, 0.84, t));
        frontCol = mix(frontCol, hotPeak, smoothstep(0.84, 1.0, t));

        // Dim blue-green shaded backfaces with subtle electron-microscope edge rim.
        vec3 backDeep = vec3(0.042, 0.205, 0.268);
        vec3 backRim  = vec3(0.115, 0.435, 0.495);
        vec3 backCol  = mix(backDeep, backRim, clamp(fresnel * 0.78 + pulse * 0.22, 0.0, 1.0));

        float frontMask = smoothstep(-0.18, 0.18, facing);
        return mix(backCol, frontCol, frontMask);
      }

      float evalPulse(float uNorm, float time) {
        // Two calm traveling citation waves gliding smoothly along the knot spine.
        float p1 = fract(uNorm - time * 0.085 - 0.18);
        float d1 = min(p1, 1.0 - p1) * 7.2;
        float w1 = exp(-(d1 * d1));
        float p2 = fract(uNorm - time * 0.085 - 0.68);
        float d2 = min(p2, 1.0 - p2) * 9.5;
        float w2 = exp(-(d2 * d2)) * 0.65;
        return clamp(w1 + w2, 0.0, 1.0);
      }
    `;

    function compileShader(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    function createProgram(vsSource, fsSource) {
      const vs = compileShader(gl.VERTEX_SHADER, vsSource);
      const fs = compileShader(gl.FRAGMENT_SHADER, fsSource);
      if (!vs || !fs) return null;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return null;
      }
      return prog;
    }

    // ---- Program 1: Ambient Soft Diagonal Halo Quad ----
    const auraProg = createProgram(
      `
        attribute vec2 aPos;
        varying vec2 vUv;
        void main() {
          vUv = aPos;
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `,
      `
        ${FRAG_PREC}
        uniform float uAspect;
        uniform float uTime;
        uniform vec2 uParallax;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - uParallax * 0.04;
          p.x *= max(1.0, uAspect);
          p.y *= max(1.0, 1.0 / uAspect);

          // Rotate into the sculpture's ascending diagonal axis.
          float c = 0.83;
          float s = 0.55;
          vec2 d = vec2(p.x * c + p.y * s, -p.x * s + p.y * c);

          // Soft elliptical ambient mist strictly vanishing well before frame edges.
          float rTeal = length(d * vec2(1.05, 1.38));
          float tealMist = exp(-rTeal * rTeal * 3.8) * smoothstep(1.02, 0.15, rTeal);

          vec2 crestOff = d - vec2(0.18, 0.12);
          float rLime = length(crestOff * vec2(1.35, 1.75));
          float limeGlow = exp(-rLime * rLime * 5.2) * smoothstep(0.88, 0.05, rLime);

          float breathe = 0.94 + 0.06 * sin(uTime * 0.45);
          vec3 col = vec3(0.065, 0.48, 0.50) * tealMist * 0.115 * breathe
                   + vec3(0.62, 0.98, 0.34) * limeGlow * 0.055 * breathe;
          float alpha = clamp((tealMist * 0.115 + limeGlow * 0.055) * breathe, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `
    );

    // ---- Program 2: Depth-Only Core Occlusion ----
    const coreProg = createProgram(
      `
        attribute vec3 aPos;
        uniform mat3 uRot;
        uniform float uCamZ;
        uniform vec2 uScale;
        void main() {
          vec3 w = uRot * aPos;
          float invZ = 1.0 / (uCamZ - w.z);
          float ndcZ = clamp(-w.z / (uCamZ * 0.72), -0.95, 0.95);
          gl_Position = vec4(w.x * invZ * uScale.x, w.y * invZ * uScale.y, ndcZ, 1.0);
        }
      `,
      `
        ${FRAG_PREC}
        void main() {
          gl_FragColor = vec4(0.0);
        }
      `
    );

    // ---- Program 3: Translucent Electron-Microscope Fresnel Veil ----
    const veilProg = createProgram(
      `
        attribute vec3 aPos;
        attribute vec3 aNorm;
        attribute float aU;
        uniform mat3 uRot;
        uniform float uCamZ;
        uniform vec2 uScale;
        uniform float uTime;
        varying vec3 vColor;
        varying float vAlpha;
        ${LIGHTING_GLSL}
        void main() {
          vec3 w = uRot * aPos;
          vec3 n = normalize(uRot * aNorm);
          vec3 vDir = normalize(vec3(0.0, 0.0, uCamZ) - w);
          vec3 keyL = normalize(vec3(-0.38, 0.78, 0.50));
          float facing = dot(n, vDir);
          float ndotl = max(0.0, dot(n, keyL));
          float fresBase = max(0.0001, 1.0 - clamp(abs(facing), 0.0, 1.0));
          float fresnel = pow(fresBase, 2.6);
          float pulse = evalPulse(aU, uTime);
          float crest = clamp(ndotl * 0.72 + fresnel * 0.45, 0.0, 1.0);
          float depth01 = clamp((w.z + 2.1) / 4.2, 0.0, 1.0);

          vColor = evalPalette(crest, facing, fresnel, pulse);
          float frontA = (fresnel * 0.13 + pow(max(0.0001, crest), 2.2) * 0.055 + pulse * 0.03) * mix(0.45, 1.0, depth01);
          float backA = fresnel * 0.055 * mix(0.35, 0.8, depth01);
          vAlpha = mix(backA, frontA, smoothstep(-0.1, 0.2, facing));

          float invZ = 1.0 / (uCamZ - w.z);
          float ndcZ = clamp(-w.z / (uCamZ * 0.72), -0.95, 0.95);
          gl_Position = vec4(w.x * invZ * uScale.x, w.y * invZ * uScale.y, ndcZ, 1.0);
        }
      `,
      `
        ${FRAG_PREC}
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(vColor * vAlpha, vAlpha);
        }
      `
    );

    // ---- Program 4: Point-Cloud Scanline Ridges & Crest Bloom ----
    const pointProg = createProgram(
      `
        attribute vec3 aPos;
        attribute vec3 aNorm;
        attribute float aU;
        attribute float aSize;
        attribute float aRidge;
        attribute float aJitter;
        uniform mat3 uRot;
        uniform float uCamZ;
        uniform vec2 uScale;
        uniform float uTime;
        uniform float uDpr;
        uniform float uPixelScale;
        uniform float uMaxPointSize;
        uniform float uBloomPass;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vCrest;
        varying float vBloom;
        ${LIGHTING_GLSL}
        void main() {
          vec3 w = uRot * aPos;
          vec3 n = normalize(uRot * aNorm);
          vec3 vDir = normalize(vec3(0.0, 0.0, uCamZ) - w);
          vec3 keyL = normalize(vec3(-0.38, 0.78, 0.50));
          vec3 rimL = normalize(vec3(0.68, -0.32, 0.66));

          float facing = dot(n, vDir);
          float ndotl = max(0.0, dot(n, keyL));
          float rimBounce = max(0.0, dot(n, rimL)) * 0.22;
          vec3 halfV = normalize(keyL + vDir);
          float spec = pow(max(0.0001, dot(n, halfV)), 12.0);
          float fresBase = max(0.0001, 1.0 - clamp(abs(facing), 0.0, 1.0));
          float fresnel = pow(fresBase, 2.1);

          float pulse = evalPulse(aU, uTime);
          float crest = clamp(ndotl * 0.72 + spec * 0.62 + fresnel * 0.38 + rimBounce + aRidge * 0.18, 0.0, 1.0);
          float depth01 = clamp((w.z + 2.1) / 4.2, 0.0, 1.0);
          float frontMask = smoothstep(-0.18, 0.18, facing);

          vColor = evalPalette(crest, facing, fresnel, pulse);
          vCrest = crest * frontMask;
          vBloom = uBloomPass;

          float invZ = 1.0 / (uCamZ - w.z);
          float persp = uCamZ * invZ;
          float ndcZ = clamp(-w.z / (uCamZ * 0.72), -0.95, 0.95);
          gl_Position = vec4(w.x * invZ * uScale.x, w.y * invZ * uScale.y, ndcZ, 1.0);

          if (uBloomPass > 0.5) {
            float bloomGate = smoothstep(0.50, 0.94, crest + pulse * 0.28) * frontMask;
            if (bloomGate <= 0.02) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 0.0;
              vAlpha = 0.0;
            } else {
              vAlpha = bloomGate * (0.075 + pulse * 0.048) * mix(0.45, 1.08, depth01);
              float sz = (11.0 + aSize * 8.5 + pulse * 6.0) * persp * uPixelScale * uDpr;
              gl_PointSize = clamp(sz, 1.0, uMaxPointSize);
            }
          } else {
            float shimmer = 0.92 + 0.08 * sin(uTime * 1.1 + aJitter * 18.0 + aU * 12.0);
            float frontA = mix(0.64, 1.00, crest) * mix(0.58, 1.08, depth01) * shimmer;
            float backA  = (0.42 + fresnel * 0.26) * mix(0.42, 0.88, depth01);
            vAlpha = clamp(mix(backA, frontA, frontMask), 0.0, 1.0);

            float sizeBoost = 1.0 + vCrest * 0.42 + pulse * 0.34 * frontMask;
            float sz = (1.50 + aSize * 1.68) * sizeBoost * persp * uPixelScale * uDpr;
            gl_PointSize = clamp(sz, 1.1 * uDpr, uMaxPointSize);
          }
        }
      `,
      `
        ${FRAG_PREC}
        varying vec3 vColor;
        varying float vAlpha;
        varying float vCrest;
        varying float vBloom;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(p, p);
          if (r2 > 1.0) discard;

          if (vBloom > 0.5) {
            float g = exp(-r2 * 4.2) * (1.0 - r2);
            float a = vAlpha * g;
            gl_FragColor = vec4(vColor * a, a);
          } else {
            float r = sqrt(r2);
            float core = smoothstep(0.60, 0.18, r);
            float halo = exp(-r2 * 4.4) * 0.48;
            float shape = clamp(core * 0.96 + halo, 0.0, 1.0);
            vec3 col = mix(vColor, vec3(0.96, 1.0, 0.82), core * vCrest * 0.48);
            float a = vAlpha * shape;
            gl_FragColor = vec4(col * a, a);
          }
        }
      `
    );

    // ---- Program 5: Fine Connecting Topological Threads ----
    const threadProg = createProgram(
      `
        attribute vec3 aPos;
        attribute vec3 aNorm;
        attribute float aU;
        attribute float aWeight;
        uniform mat3 uRot;
        uniform float uCamZ;
        uniform vec2 uScale;
        uniform float uTime;
        varying vec3 vColor;
        varying float vAlpha;
        ${LIGHTING_GLSL}
        void main() {
          vec3 w = uRot * aPos;
          vec3 n = normalize(uRot * aNorm);
          vec3 vDir = normalize(vec3(0.0, 0.0, uCamZ) - w);
          vec3 keyL = normalize(vec3(-0.38, 0.78, 0.50));
          float facing = dot(n, vDir);
          float ndotl = max(0.0, dot(n, keyL));
          float fresBase = 1.0 - clamp(abs(facing), 0.0, 1.0);
          float fresnel = fresBase * fresBase;
          float pulse = evalPulse(aU, uTime);
          float crest = clamp(ndotl * 0.72 + fresnel * 0.36, 0.0, 1.0);
          float depth01 = clamp((w.z + 2.1) / 4.2, 0.0, 1.0);
          float frontMask = smoothstep(-0.15, 0.2, facing);

          vColor = evalPalette(crest, facing, fresnel, pulse);
          float baseA = mix(0.14, 0.44, frontMask) * aWeight * mix(0.48, 1.0, depth01);
          vAlpha = clamp(baseA + pulse * 0.28 * frontMask, 0.0, 0.72);

          float invZ = 1.0 / (uCamZ - w.z);
          float ndcZ = clamp(-w.z / (uCamZ * 0.72), -0.95, 0.95);
          gl_Position = vec4(w.x * invZ * uScale.x, w.y * invZ * uScale.y, ndcZ, 1.0);
        }
      `,
      `
        ${FRAG_PREC}
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(vColor * vAlpha, vAlpha);
        }
      `
    );

    // ---- Program 6: Delicate Citation Orbit Lines ----
    const orbitProg = createProgram(
      `
        attribute vec3 aPos;
        attribute float aAngle;
        attribute float aOrbitIdx;
        attribute float aSpeed;
        uniform mat3 uRot;
        uniform float uCamZ;
        uniform vec2 uScale;
        uniform float uTime;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec3 w = uRot * aPos;
          float depth01 = clamp((w.z + 2.4) / 4.8, 0.0, 1.0);
          float dir = aSpeed >= 0.0 ? 1.0 : -1.0;
          float head1 = fract(aOrbitIdx * 0.31 + uTime * aSpeed);
          float d1 = fract((head1 - aAngle) * dir);
          float tail1 = exp(-d1 * 4.8) * smoothstep(0.0, 0.02, 1.0 - d1);

          float head2 = fract(head1 + 0.52);
          float d2 = fract((head2 - aAngle) * dir);
          float tail2 = exp(-d2 * 5.8) * 0.65 * step(aOrbitIdx, 1.5);

          float trail = clamp(max(tail1, tail2), 0.0, 1.0);
          vec3 baseTeal = vec3(0.09, 0.54, 0.56);
          vec3 mintLime = vec3(0.68, 0.99, 0.36);
          vColor = mix(baseTeal, mintLime, pow(max(0.0001, trail), 1.3));
          vAlpha = (0.065 + trail * 0.36) * mix(0.45, 1.0, depth01);

          float invZ = 1.0 / (uCamZ - w.z);
          float ndcZ = clamp(-w.z / (uCamZ * 0.72), -0.95, 0.95);
          gl_Position = vec4(w.x * invZ * uScale.x, w.y * invZ * uScale.y, ndcZ, 1.0);
        }
      `,
      `
        ${FRAG_PREC}
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(vColor * vAlpha, vAlpha);
        }
      `
    );

    // ---- Program 7: Distant Specks, Crosshair Stars & Orbital Tracer Beads ----
    const starProg = createProgram(
      `
        attribute vec3 aPos;
        attribute float aSize;
        attribute float aKind;
        attribute float aColorMix;
        attribute float aPhase;
        uniform mat3 uRot;
        uniform float uCamZ;
        uniform vec2 uScale;
        uniform float uTime;
        uniform float uDpr;
        uniform float uPixelScale;
        uniform float uMaxPointSize;
        uniform vec2 uParallax;
        uniform float uUseRot;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vKind;
        void main() {
          vec3 w;
          if (uUseRot > 0.5) {
            w = uRot * aPos;
          } else {
            // Subtle parallax drift for distant background starfield & crosshairs.
            float drift = uTime * 0.035;
            float cd = cos(drift);
            float sd = sin(drift);
            w = vec3(
              aPos.x * cd - aPos.y * sd + uParallax.x * 0.14 * (aPos.z + 1.4),
              aPos.x * sd + aPos.y * cd - uParallax.y * 0.14 * (aPos.z + 1.4),
              aPos.z
            );
          }

          float invZ = 1.0 / (uCamZ - w.z);
          float persp = uCamZ * invZ;
          float ndcZ = clamp(-w.z / (uCamZ * 0.72), -0.95, 0.95);
          gl_Position = vec4(w.x * invZ * uScale.x, w.y * invZ * uScale.y, ndcZ, 1.0);

          vec3 cTeal = vec3(0.20, 0.78, 0.74);
          vec3 cMint = vec3(0.58, 0.98, 0.78);
          vec3 cLime = vec3(0.761, 1.0, 0.263);
          vColor = mix(mix(cTeal, cMint, aColorMix), cLime, smoothstep(0.6, 1.0, aColorMix));

          // Slow gentle shimmer well below WCAG flash threshold (< 0.35 Hz).
          float twinkle = 0.72 + 0.28 * sin(uTime * 0.95 + aPhase);
          vAlpha = aKind > 1.5
            ? aPhase
            : (aKind > 0.5 ? 0.76 * twinkle : 0.42 * twinkle);
          vKind = aKind;

          float sz = aSize * persp * uPixelScale * uDpr;
          gl_PointSize = clamp(sz, 1.2 * uDpr, uMaxPointSize);
        }
      `,
      `
        ${FRAG_PREC}
        varying vec3 vColor;
        varying float vAlpha;
        varying float vKind;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(p, p);
          if (r2 > 1.0) discard;

          if (vKind > 0.5 && vKind < 1.5) {
            // Precision crosshair star (+) with pinpoint center and tapered hairlines.
            float core = exp(-r2 * 26.0);
            float hArm = exp(-abs(p.y) * 24.0) * smoothstep(1.0, 0.06, abs(p.x));
            float vArm = exp(-abs(p.x) * 24.0) * smoothstep(1.0, 0.06, abs(p.y));
            float glow = exp(-r2 * 5.2) * 0.22;
            float shape = clamp(core * 1.05 + (hArm + vArm) * 0.78 + glow, 0.0, 1.0);
            vec3 col = mix(vColor, vec3(0.96, 1.0, 0.85), core * 0.65);
            float a = vAlpha * shape;
            gl_FragColor = vec4(col * a, a);
          } else if (vKind >= 1.5) {
            // Orbital citation tracer bead with bright glowing core.
            float r = sqrt(r2);
            float core = smoothstep(0.45, 0.1, r);
            float halo = exp(-r2 * 3.8) * 0.65;
            float shape = clamp(core + halo, 0.0, 1.0);
            vec3 col = mix(vColor, vec3(0.96, 1.0, 0.82), core * 0.7);
            float a = vAlpha * shape;
            gl_FragColor = vec4(col * a, a);
          } else {
            // Sparse distant micro-speck.
            float shape = exp(-r2 * 4.5) * (1.0 - r2);
            float a = vAlpha * shape;
            gl_FragColor = vec4(vColor * a, a);
          }
        }
      `
    );

    if (!auraProg || !coreProg || !veilProg || !pointProg || !threadProg || !orbitProg || !starProg) {
      return null;
    }

    // ---- Upload Static GPU Buffers ----
    function makeBuffer(target, data, usage = gl.STATIC_DRAW) {
      const buf = gl.createBuffer();
      gl.bindBuffer(target, buf);
      gl.bufferData(target, data, usage);
      return buf;
    }

    const quadBuf = makeBuffer(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1])
    );
    const corePosBuf = makeBuffer(gl.ARRAY_BUFFER, scene.meshCorePos);
    const veilBuf = makeBuffer(gl.ARRAY_BUFFER, scene.meshVeilData);
    const meshIdxBuf = makeBuffer(gl.ELEMENT_ARRAY_BUFFER, scene.meshIndices);
    const fillBuf = makeBuffer(gl.ARRAY_BUFFER, scene.fillPointData);
    const spineBuf = makeBuffer(gl.ARRAY_BUFFER, scene.spinePointData);
    const bloomBuf = makeBuffer(gl.ARRAY_BUFFER, scene.bloomPointData);
    const threadBuf = makeBuffer(gl.ARRAY_BUFFER, scene.threadData);
    const orbitBuf = makeBuffer(gl.ARRAY_BUFFER, scene.orbitLineData);
    const starBuf = makeBuffer(gl.ARRAY_BUFFER, scene.starData);

    // Dynamic buffer for orbital tracer beads + trailing dotted wakes (updated per frame).
    const wakeDotsPerPulse = 10;
    const totalPulses = ORBIT_DEFS.reduce((acc, d) => acc + d.pulses, 0);
    const tracerCount = totalPulses * (1 + wakeDotsPerPulse);
    const tracerCpu = new Float32Array(tracerCount * 7);
    const tracerBuf = makeBuffer(gl.ARRAY_BUFFER, tracerCpu, gl.DYNAMIC_DRAW);
    const _tp = new Float32Array(3);

    // Cache attribute & uniform locations.
    const loc = {
      aura: {
        aPos: gl.getAttribLocation(auraProg, 'aPos'),
        uAspect: gl.getUniformLocation(auraProg, 'uAspect'),
        uTime: gl.getUniformLocation(auraProg, 'uTime'),
        uParallax: gl.getUniformLocation(auraProg, 'uParallax'),
      },
      core: {
        aPos: gl.getAttribLocation(coreProg, 'aPos'),
        uRot: gl.getUniformLocation(coreProg, 'uRot'),
        uCamZ: gl.getUniformLocation(coreProg, 'uCamZ'),
        uScale: gl.getUniformLocation(coreProg, 'uScale'),
      },
      veil: {
        aPos: gl.getAttribLocation(veilProg, 'aPos'),
        aNorm: gl.getAttribLocation(veilProg, 'aNorm'),
        aU: gl.getAttribLocation(veilProg, 'aU'),
        uRot: gl.getUniformLocation(veilProg, 'uRot'),
        uCamZ: gl.getUniformLocation(veilProg, 'uCamZ'),
        uScale: gl.getUniformLocation(veilProg, 'uScale'),
        uTime: gl.getUniformLocation(veilProg, 'uTime'),
      },
      point: {
        aPos: gl.getAttribLocation(pointProg, 'aPos'),
        aNorm: gl.getAttribLocation(pointProg, 'aNorm'),
        aU: gl.getAttribLocation(pointProg, 'aU'),
        aSize: gl.getAttribLocation(pointProg, 'aSize'),
        aRidge: gl.getAttribLocation(pointProg, 'aRidge'),
        aJitter: gl.getAttribLocation(pointProg, 'aJitter'),
        uRot: gl.getUniformLocation(pointProg, 'uRot'),
        uCamZ: gl.getUniformLocation(pointProg, 'uCamZ'),
        uScale: gl.getUniformLocation(pointProg, 'uScale'),
        uTime: gl.getUniformLocation(pointProg, 'uTime'),
        uDpr: gl.getUniformLocation(pointProg, 'uDpr'),
        uPixelScale: gl.getUniformLocation(pointProg, 'uPixelScale'),
        uMaxPointSize: gl.getUniformLocation(pointProg, 'uMaxPointSize'),
        uBloomPass: gl.getUniformLocation(pointProg, 'uBloomPass'),
      },
      thread: {
        aPos: gl.getAttribLocation(threadProg, 'aPos'),
        aNorm: gl.getAttribLocation(threadProg, 'aNorm'),
        aU: gl.getAttribLocation(threadProg, 'aU'),
        aWeight: gl.getAttribLocation(threadProg, 'aWeight'),
        uRot: gl.getUniformLocation(threadProg, 'uRot'),
        uCamZ: gl.getUniformLocation(threadProg, 'uCamZ'),
        uScale: gl.getUniformLocation(threadProg, 'uScale'),
        uTime: gl.getUniformLocation(threadProg, 'uTime'),
      },
      orbit: {
        aPos: gl.getAttribLocation(orbitProg, 'aPos'),
        aAngle: gl.getAttribLocation(orbitProg, 'aAngle'),
        aOrbitIdx: gl.getAttribLocation(orbitProg, 'aOrbitIdx'),
        aSpeed: gl.getAttribLocation(orbitProg, 'aSpeed'),
        uRot: gl.getUniformLocation(orbitProg, 'uRot'),
        uCamZ: gl.getUniformLocation(orbitProg, 'uCamZ'),
        uScale: gl.getUniformLocation(orbitProg, 'uScale'),
        uTime: gl.getUniformLocation(orbitProg, 'uTime'),
      },
      star: {
        aPos: gl.getAttribLocation(starProg, 'aPos'),
        aSize: gl.getAttribLocation(starProg, 'aSize'),
        aKind: gl.getAttribLocation(starProg, 'aKind'),
        aColorMix: gl.getAttribLocation(starProg, 'aColorMix'),
        aPhase: gl.getAttribLocation(starProg, 'aPhase'),
        uRot: gl.getUniformLocation(starProg, 'uRot'),
        uCamZ: gl.getUniformLocation(starProg, 'uCamZ'),
        uScale: gl.getUniformLocation(starProg, 'uScale'),
        uTime: gl.getUniformLocation(starProg, 'uTime'),
        uDpr: gl.getUniformLocation(starProg, 'uDpr'),
        uPixelScale: gl.getUniformLocation(starProg, 'uPixelScale'),
        uMaxPointSize: gl.getUniformLocation(starProg, 'uMaxPointSize'),
        uParallax: gl.getUniformLocation(starProg, 'uParallax'),
        uUseRot: gl.getUniformLocation(starProg, 'uUseRot'),
      },
    };

    // Transpose 3x3 row-major matrix to column-major for GLSL uniformMatrix3fv.
    const glRotMat = new Float32Array(9);

    function setGlRot(m) {
      glRotMat[0] = m[0];
      glRotMat[1] = m[3];
      glRotMat[2] = m[6];
      glRotMat[3] = m[1];
      glRotMat[4] = m[4];
      glRotMat[5] = m[7];
      glRotMat[6] = m[2];
      glRotMat[7] = m[5];
      glRotMat[8] = m[8];
    }

    function bindPointAttribs(buf) {
      const L = loc.point;
      const strideBytes = 10 * 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, strideBytes, 0);
      gl.enableVertexAttribArray(L.aNorm);
      gl.vertexAttribPointer(L.aNorm, 3, gl.FLOAT, false, strideBytes, 12);
      gl.enableVertexAttribArray(L.aU);
      gl.vertexAttribPointer(L.aU, 1, gl.FLOAT, false, strideBytes, 24);
      gl.enableVertexAttribArray(L.aSize);
      gl.vertexAttribPointer(L.aSize, 1, gl.FLOAT, false, strideBytes, 28);
      gl.enableVertexAttribArray(L.aRidge);
      gl.vertexAttribPointer(L.aRidge, 1, gl.FLOAT, false, strideBytes, 32);
      gl.enableVertexAttribArray(L.aJitter);
      gl.vertexAttribPointer(L.aJitter, 1, gl.FLOAT, false, strideBytes, 36);
    }

    function disablePointAttribs() {
      const L = loc.point;
      gl.disableVertexAttribArray(L.aPos);
      gl.disableVertexAttribArray(L.aNorm);
      gl.disableVertexAttribArray(L.aU);
      gl.disableVertexAttribArray(L.aSize);
      gl.disableVertexAttribArray(L.aRidge);
      gl.disableVertexAttribArray(L.aJitter);
    }

    function bindStarAttribs(buf) {
      const L = loc.star;
      const strideBytes = 7 * 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(L.aPos);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, strideBytes, 0);
      gl.enableVertexAttribArray(L.aSize);
      gl.vertexAttribPointer(L.aSize, 1, gl.FLOAT, false, strideBytes, 12);
      gl.enableVertexAttribArray(L.aKind);
      gl.vertexAttribPointer(L.aKind, 1, gl.FLOAT, false, strideBytes, 16);
      gl.enableVertexAttribArray(L.aColorMix);
      gl.vertexAttribPointer(L.aColorMix, 1, gl.FLOAT, false, strideBytes, 20);
      gl.enableVertexAttribArray(L.aPhase);
      gl.vertexAttribPointer(L.aPhase, 1, gl.FLOAT, false, strideBytes, 24);
    }

    function disableStarAttribs() {
      const L = loc.star;
      gl.disableVertexAttribArray(L.aPos);
      gl.disableVertexAttribArray(L.aSize);
      gl.disableVertexAttribArray(L.aKind);
      gl.disableVertexAttribArray(L.aColorMix);
      gl.disableVertexAttribArray(L.aPhase);
    }

    function updateOrbitalTracers(t) {
      let ptr = 0;
      for (let oi = 0; oi < ORBIT_DEFS.length; oi++) {
        const def = ORBIT_DEFS[oi];
        const dir = def.speed >= 0 ? 1 : -1;
        for (let pi = 0; pi < def.pulses; pi++) {
          const head = (oi * 0.31 + t * def.speed + pi * 0.52) % 1;
          const headAngle = ((head + 1) % 1) * Math.PI * 2;
          evalOrbitPoint(def, headAngle, _tp);
          // Leading glowing citation tracer bead
          tracerCpu[ptr++] = _tp[0];
          tracerCpu[ptr++] = _tp[1];
          tracerCpu[ptr++] = _tp[2];
          tracerCpu[ptr++] = pi === 0 ? 6.6 : 5.2;
          tracerCpu[ptr++] = 2.0; // tracer kind
          tracerCpu[ptr++] = pi === 0 ? 0.98 : 0.72;
          tracerCpu[ptr++] = pi === 0 ? 0.92 : 0.72;

          // Dotted tapering wake behind tracer
          for (let w = 1; w <= wakeDotsPerPulse; w++) {
            const frac = w / wakeDotsPerPulse;
            const wakeAngle = headAngle - dir * frac * 0.42;
            evalOrbitPoint(def, wakeAngle, _tp);
            tracerCpu[ptr++] = _tp[0];
            tracerCpu[ptr++] = _tp[1];
            tracerCpu[ptr++] = _tp[2];
            tracerCpu[ptr++] = (1 - frac) * 3.1 + 1.1;
            tracerCpu[ptr++] = 2.0;
            tracerCpu[ptr++] = 0.85 - frac * 0.5;
            tracerCpu[ptr++] = Math.pow(1 - frac, 1.8) * 0.56;
          }
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, tracerBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, tracerCpu);
    }

    return {
      isWebGL: true,
      isLost() {
        return gl.isContextLost();
      },
      resize(pixelW, pixelH) {
        gl.viewport(0, 0, pixelW, pixelH);
      },
      render(t, px, py, width, height, curDpr) {
        if (gl.isContextLost() || width <= 0 || height <= 0) return;

        computeRotationMatrix(t, px, py, rotMat);
        setGlRot(rotMat);

        const proj = computeProjection(scene.maxKnotRadius, width, height);
        const pixelScale = Math.max(0.68, Math.min(1.12, Math.min(width, height) / 520));
        const aspect = width / height;

        gl.clearColor(0, 0, 0, 0);
        gl.clearDepth(1.0);
        gl.colorMask(true, true, true, true);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        gl.enable(gl.BLEND);

        // Pass 1: Soft diagonal ambient aura (behind sculpture, no depth write).
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(auraProg);
        gl.uniform1f(loc.aura.uAspect, aspect);
        gl.uniform1f(loc.aura.uTime, t);
        gl.uniform2f(loc.aura.uParallax, px, py);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.enableVertexAttribArray(loc.aura.aPos);
        gl.vertexAttribPointer(loc.aura.aPos, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.disableVertexAttribArray(loc.aura.aPos);

        // Pass 1b: Sparse distant specks & precision crosshair stars.
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(starProg);
        gl.uniformMatrix3fv(loc.star.uRot, false, glRotMat);
        gl.uniform1f(loc.star.uCamZ, proj.camZ);
        gl.uniform2f(loc.star.uScale, proj.scaleX, proj.scaleY);
        gl.uniform1f(loc.star.uTime, t);
        gl.uniform1f(loc.star.uDpr, curDpr);
        gl.uniform1f(loc.star.uPixelScale, pixelScale);
        gl.uniform1f(loc.star.uMaxPointSize, maxPointSize);
        gl.uniform2f(loc.star.uParallax, px, py);
        gl.uniform1f(loc.star.uUseRot, 0.0);
        bindStarAttribs(starBuf);
        gl.drawArrays(gl.POINTS, 0, scene.starCount);
        disableStarAttribs();

        // Pass 2: Hardware Z-buffer occlusion pre-pass on the inset solid core.
        // Writes strictly to depth so the canvas background stays 100% transparent.
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(true);
        gl.colorMask(false, false, false, false);
        gl.useProgram(coreProg);
        gl.uniformMatrix3fv(loc.core.uRot, false, glRotMat);
        gl.uniform1f(loc.core.uCamZ, proj.camZ);
        gl.uniform2f(loc.core.uScale, proj.scaleX, proj.scaleY);
        gl.bindBuffer(gl.ARRAY_BUFFER, corePosBuf);
        gl.enableVertexAttribArray(loc.core.aPos);
        gl.vertexAttribPointer(loc.core.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshIdxBuf);
        gl.drawElements(gl.TRIANGLES, scene.meshIndices.length, gl.UNSIGNED_SHORT, 0);
        gl.disableVertexAttribArray(loc.core.aPos);

        // Re-enable color writing; keep depth testing against the solid core.
        gl.colorMask(true, true, true, true);
        gl.depthMask(false);

        // Pass 3: Subtle translucent electron-microscope Fresnel shell.
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(veilProg);
        gl.uniformMatrix3fv(loc.veil.uRot, false, glRotMat);
        gl.uniform1f(loc.veil.uCamZ, proj.camZ);
        gl.uniform2f(loc.veil.uScale, proj.scaleX, proj.scaleY);
        gl.uniform1f(loc.veil.uTime, t);
        gl.bindBuffer(gl.ARRAY_BUFFER, veilBuf);
        gl.enableVertexAttribArray(loc.veil.aPos);
        gl.vertexAttribPointer(loc.veil.aPos, 3, gl.FLOAT, false, 28, 0);
        gl.enableVertexAttribArray(loc.veil.aNorm);
        gl.vertexAttribPointer(loc.veil.aNorm, 3, gl.FLOAT, false, 28, 12);
        gl.enableVertexAttribArray(loc.veil.aU);
        gl.vertexAttribPointer(loc.veil.aU, 1, gl.FLOAT, false, 28, 24);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshIdxBuf);
        gl.drawElements(gl.TRIANGLES, scene.meshIndices.length, gl.UNSIGNED_SHORT, 0);
        gl.disableVertexAttribArray(loc.veil.aPos);
        gl.disableVertexAttribArray(loc.veil.aNorm);
        gl.disableVertexAttribArray(loc.veil.aU);

        // Pass 4: Fine connecting topological threads & provenance chords.
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(threadProg);
        gl.uniformMatrix3fv(loc.thread.uRot, false, glRotMat);
        gl.uniform1f(loc.thread.uCamZ, proj.camZ);
        gl.uniform2f(loc.thread.uScale, proj.scaleX, proj.scaleY);
        gl.uniform1f(loc.thread.uTime, t);
        gl.bindBuffer(gl.ARRAY_BUFFER, threadBuf);
        gl.enableVertexAttribArray(loc.thread.aPos);
        gl.vertexAttribPointer(loc.thread.aPos, 3, gl.FLOAT, false, 32, 0);
        gl.enableVertexAttribArray(loc.thread.aNorm);
        gl.vertexAttribPointer(loc.thread.aNorm, 3, gl.FLOAT, false, 32, 12);
        gl.enableVertexAttribArray(loc.thread.aU);
        gl.vertexAttribPointer(loc.thread.aU, 1, gl.FLOAT, false, 32, 24);
        gl.enableVertexAttribArray(loc.thread.aWeight);
        gl.vertexAttribPointer(loc.thread.aWeight, 1, gl.FLOAT, false, 32, 28);
        gl.drawArrays(gl.LINES, 0, scene.threadVertCount);
        gl.disableVertexAttribArray(loc.thread.aPos);
        gl.disableVertexAttribArray(loc.thread.aNorm);
        gl.disableVertexAttribArray(loc.thread.aU);
        gl.disableVertexAttribArray(loc.thread.aWeight);

        // Pass 5: Delicate 3D citation orbits (depth-tested so they weave through knot).
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(orbitProg);
        gl.uniformMatrix3fv(loc.orbit.uRot, false, glRotMat);
        gl.uniform1f(loc.orbit.uCamZ, proj.camZ);
        gl.uniform2f(loc.orbit.uScale, proj.scaleX, proj.scaleY);
        gl.uniform1f(loc.orbit.uTime, t);
        gl.bindBuffer(gl.ARRAY_BUFFER, orbitBuf);
        gl.enableVertexAttribArray(loc.orbit.aPos);
        gl.vertexAttribPointer(loc.orbit.aPos, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(loc.orbit.aAngle);
        gl.vertexAttribPointer(loc.orbit.aAngle, 1, gl.FLOAT, false, 24, 12);
        gl.enableVertexAttribArray(loc.orbit.aOrbitIdx);
        gl.vertexAttribPointer(loc.orbit.aOrbitIdx, 1, gl.FLOAT, false, 24, 16);
        gl.enableVertexAttribArray(loc.orbit.aSpeed);
        gl.vertexAttribPointer(loc.orbit.aSpeed, 1, gl.FLOAT, false, 24, 20);
        gl.drawArrays(gl.LINES, 0, scene.orbitVertCount);
        gl.disableVertexAttribArray(loc.orbit.aPos);
        gl.disableVertexAttribArray(loc.orbit.aAngle);
        gl.disableVertexAttribArray(loc.orbit.aOrbitIdx);
        gl.disableVertexAttribArray(loc.orbit.aSpeed);

        // Pass 6: Sculpted point-cloud scanline ridges (fill -> major spines -> crest micro-halo).
        gl.useProgram(pointProg);
        gl.uniformMatrix3fv(loc.point.uRot, false, glRotMat);
        gl.uniform1f(loc.point.uCamZ, proj.camZ);
        gl.uniform2f(loc.point.uScale, proj.scaleX, proj.scaleY);
        gl.uniform1f(loc.point.uTime, t);
        gl.uniform1f(loc.point.uDpr, curDpr);
        gl.uniform1f(loc.point.uPixelScale, pixelScale);
        gl.uniform1f(loc.point.uMaxPointSize, maxPointSize);

        // 6a. Fine scanline fill + cross-rib dots
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(loc.point.uBloomPass, 0.0);
        bindPointAttribs(fillBuf);
        gl.drawArrays(gl.POINTS, 0, scene.fillCount);

        // 6b. Primary luminous ridge spines
        bindPointAttribs(spineBuf);
        gl.drawArrays(gl.POINTS, 0, scene.spineCount);

        // 6c. Selective electric-lime crest phosphor bloom halo
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(loc.point.uBloomPass, 1.0);
        bindPointAttribs(bloomBuf);
        gl.drawArrays(gl.POINTS, 0, scene.bloomCount);
        disablePointAttribs();

        // Pass 7: Orbital glowing citation tracer beads & dotted wakes.
        updateOrbitalTracers(t);
        gl.useProgram(starProg);
        gl.uniformMatrix3fv(loc.star.uRot, false, glRotMat);
        gl.uniform1f(loc.star.uCamZ, proj.camZ);
        gl.uniform2f(loc.star.uScale, proj.scaleX, proj.scaleY);
        gl.uniform1f(loc.star.uTime, t);
        gl.uniform1f(loc.star.uDpr, curDpr);
        gl.uniform1f(loc.star.uPixelScale, pixelScale);
        gl.uniform1f(loc.star.uMaxPointSize, maxPointSize);
        gl.uniform2f(loc.star.uParallax, px, py);
        gl.uniform1f(loc.star.uUseRot, 1.0);
        bindStarAttribs(tracerBuf);
        gl.drawArrays(gl.POINTS, 0, tracerCount);
        disableStarAttribs();
      },
    };
  }

  // =========================================================================
  // Aesthetic Canvas 2D Fallback Renderer (Full 3D Projection + Depth Sort)
  // =========================================================================
  function createCanvas2DRenderer(scene) {
    const ctx = canvasEl.getContext('2d', { alpha: true });
    if (!ctx) return null;

    // Decimate points cleanly for smooth 60fps software rendering while keeping rich density.
    const strideStep = scene.compact ? 4 : 3;
    const sampleIndices = [];
    for (let i = 0; i < scene.spineCount; i += Math.max(1, strideStep - 1)) {
      sampleIndices.push({ src: scene.spinePointData, idx: i * 10 });
    }
    for (let i = 0; i < scene.fillCount; i += strideStep + 1) {
      sampleIndices.push({ src: scene.fillPointData, idx: i * 10 });
    }

    const count = sampleIndices.length;
    const pX = new Float32Array(count);
    const pY = new Float32Array(count);
    const pZ = new Float32Array(count);
    const pRad = new Float32Array(count);
    const pCrest = new Float32Array(count);
    const pFront = new Float32Array(count);
    const pAlpha = new Float32Array(count);
    const order = new Int32Array(count);
    for (let i = 0; i < count; i++) order[i] = i;

    // 4 continuous luminous spine curves for topological filaments in 2D fallback.
    const filamentCurves = [];
    const curveSteps = scene.compact ? 84 : 120;
    const pos = new Float32Array(3);
    for (let s = 0; s < 4; s++) {
      const vBase = (s / 4) * Math.PI * 2;
      const pts = new Float32Array((curveSteps + 1) * 3);
      for (let i = 0; i <= curveSteps; i++) {
        const u = (i / curveSteps) * Math.PI * 2;
        evalSurfacePoint(u, vBase + u, 1.005, pos);
        pts[i * 3] = pos[0];
        pts[i * 3 + 1] = pos[1];
        pts[i * 3 + 2] = pos[2];
      }
      filamentCurves.push(pts);
    }

    const keyLx = -0.38;
    const keyLy = 0.78;
    const keyLz = 0.50;
    const keyLen = Math.hypot(keyLx, keyLy, keyLz);
    const kLx = keyLx / keyLen;
    const kLy = keyLy / keyLen;
    const kLz = keyLz / keyLen;

    function smoothstep(e0, e1, x) {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    }

    function mix(a, b, t) {
      return a + (b - a) * t;
    }

    const _rgb = new Uint8Array(3);

    function paletteRGB(crest, frontMask) {
      const t = Math.max(0, Math.min(1, crest));
      let r = mix(12, 20, smoothstep(0.02, 0.34, t));
      let g = mix(78, 152, smoothstep(0.02, 0.34, t));
      let b = mix(95, 148, smoothstep(0.02, 0.34, t));

      const m1 = smoothstep(0.34, 0.66, t);
      r = mix(r, 82, m1);
      g = mix(g, 241, m1);
      b = mix(b, 172, m1);

      const m2 = smoothstep(0.64, 0.88, t);
      r = mix(r, 194, m2); // #c2ff43
      g = mix(g, 255, m2);
      b = mix(b, 67, m2);

      const m3 = smoothstep(0.88, 1.0, t);
      r = mix(r, 232, m3);
      g = mix(g, 255, m3);
      b = mix(b, 158, m3);

      // Blend with dim blue-green shaded backfaces.
      const br = 14;
      const bg = 62;
      const bb = 78;
      _rgb[0] = Math.round(mix(br, r, frontMask));
      _rgb[1] = Math.round(mix(bg, g, frontMask));
      _rgb[2] = Math.round(mix(bb, b, frontMask));
      return _rgb;
    }

    const _op = new Float32Array(3);

    return {
      isWebGL: false,
      isLost() {
        return false;
      },
      resize() {},
      render(t, px, py, width, height, curDpr) {
        if (width <= 0 || height <= 0) return;

        ctx.setTransform(curDpr, 0, 0, curDpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        computeRotationMatrix(t, px, py, rotMat);
        const m0 = rotMat[0], m1 = rotMat[1], m2 = rotMat[2];
        const m3 = rotMat[3], m4 = rotMat[4], m5 = rotMat[5];
        const m6 = rotMat[6], m7 = rotMat[7], m8 = rotMat[8];

        const proj = computeProjection(scene.maxKnotRadius, width, height);
        const halfW = width * 0.5;
        const halfH = height * 0.5;
        const minDim = Math.min(width, height);
        const pixelScale = Math.max(0.68, Math.min(1.12, minDim / 520));

        // 1. Soft diagonal ambient glow behind the sculpture.
        const auraGrad = ctx.createRadialGradient(
          halfW + minDim * 0.06,
          halfH - minDim * 0.04,
          minDim * 0.04,
          halfW,
          halfH,
          minDim * 0.48
        );
        auraGrad.addColorStop(0, 'rgba(130, 245, 118, 0.08)');
        auraGrad.addColorStop(0.45, 'rgba(18, 132, 136, 0.075)');
        auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = auraGrad;
        ctx.fillRect(0, 0, width, height);

        // 2. Distant specks & crisp crosshair stars.
        const stars = scene.starData;
        for (let i = 0; i < scene.starCount; i++) {
          const o = i * 7;
          const drift = t * 0.035;
          const cd = Math.cos(drift);
          const sd = Math.sin(drift);
          const wx = stars[o] * cd - stars[o + 1] * sd + px * 0.14 * (stars[o + 2] + 1.4);
          const wy = stars[o] * sd + stars[o + 1] * cd - py * 0.14 * (stars[o + 2] + 1.4);
          const wz = stars[o + 2];
          const invZ = 1 / (proj.camZ - wz);
          const sx = halfW + wx * invZ * proj.scaleX * halfW;
          const sy = halfH - wy * invZ * proj.scaleY * halfH;
          const twinkle = 0.72 + 0.28 * Math.sin(t * 0.95 + stars[o + 6]);
          const isCrosshair = stars[o + 4] > 0.5;
          const colMix = stars[o + 5];
          const sr = Math.round(mix(90, 194, colMix));
          const sg = Math.round(mix(220, 255, colMix));
          const sb = Math.round(mix(205, 90, colMix));

          if (isCrosshair) {
            const arm = stars[o + 3] * 0.52 * pixelScale;
            ctx.strokeStyle = `rgba(${sr},${sg},${sb},${(0.62 * twinkle).toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(sx - arm, sy);
            ctx.lineTo(sx + arm, sy);
            ctx.moveTo(sx, sy - arm);
            ctx.lineTo(sx, sy + arm);
            ctx.stroke();
            ctx.fillStyle = `rgba(235,255,196,${(0.85 * twinkle).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, 1.35 * pixelScale, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(${sr},${sg},${sb},${(0.36 * twinkle).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(0.7, stars[o + 3] * 0.42 * pixelScale), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 3. Delicate sweeping orbital paths.
        ctx.lineWidth = 0.85;
        for (let oi = 0; oi < ORBIT_DEFS.length; oi++) {
          const def = ORBIT_DEFS[oi];
          ctx.beginPath();
          const steps = 72;
          for (let i = 0; i <= steps; i++) {
            evalOrbitPoint(def, (i / steps) * Math.PI * 2, _op);
            const wx = m0 * _op[0] + m1 * _op[1] + m2 * _op[2];
            const wy = m3 * _op[0] + m4 * _op[1] + m5 * _op[2];
            const wz = m6 * _op[0] + m7 * _op[1] + m8 * _op[2];
            const invZ = 1 / (proj.camZ - wz);
            const sx = halfW + wx * invZ * proj.scaleX * halfW;
            const sy = halfH - wy * invZ * proj.scaleY * halfH;
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.strokeStyle = 'rgba(42, 165, 164, 0.16)';
          ctx.stroke();
        }

        // 4. Fine longitudinal topological filament threads.
        ctx.lineWidth = 0.75;
        for (let c = 0; c < filamentCurves.length; c++) {
          const pts = filamentCurves[c];
          ctx.beginPath();
          for (let i = 0; i <= curveSteps; i++) {
            const x = pts[i * 3];
            const y = pts[i * 3 + 1];
            const z = pts[i * 3 + 2];
            const wx = m0 * x + m1 * y + m2 * z;
            const wy = m3 * x + m4 * y + m5 * z;
            const wz = m6 * x + m7 * y + m8 * z;
            const invZ = 1 / (proj.camZ - wz);
            const sx = halfW + wx * invZ * proj.scaleX * halfW;
            const sy = halfH - wy * invZ * proj.scaleY * halfH;
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.strokeStyle = c % 2 === 0 ? 'rgba(130, 245, 130, 0.18)' : 'rgba(26, 152, 150, 0.15)';
          ctx.stroke();
        }

        // 5. Project, light, and depth-sort the 3D point cloud.
        for (let i = 0; i < count; i++) {
          const item = sampleIndices[i];
          const src = item.src;
          const o = item.idx;
          const x = src[o], y = src[o + 1], z = src[o + 2];
          const nx = src[o + 3], ny = src[o + 4], nz = src[o + 5];
          const uNorm = src[o + 6];
          const sizeW = src[o + 7];
          const ridge = src[o + 8];

          const wx = m0 * x + m1 * y + m2 * z;
          const wy = m3 * x + m4 * y + m5 * z;
          const wz = m6 * x + m7 * y + m8 * z;

          const wnx = m0 * nx + m1 * ny + m2 * nz;
          const wny = m3 * nx + m4 * ny + m5 * nz;
          const wnz = m6 * nx + m7 * ny + m8 * nz;

          const vx = -wx;
          const vy = -wy;
          const vz = proj.camZ - wz;
          const vLen = Math.hypot(vx, vy, vz) || 1;
          const vnx = vx / vLen;
          const vny = vy / vLen;
          const vnz = vz / vLen;

          const facing = wnx * vnx + wny * vny + wnz * vnz;
          const ndotl = Math.max(0, wnx * kLx + wny * kLy + wnz * kLz);
          const fresnel = Math.pow(1 - Math.min(1, Math.abs(facing)), 2.1);

          const p1 = ((uNorm - t * 0.085 - 0.18) % 1 + 1) % 1;
          const d1 = Math.min(p1, 1 - p1);
          const pulse = Math.exp(-Math.pow(d1 * 7.2, 2));

          const crest = Math.min(1, ndotl * 0.72 + fresnel * 0.36 + ridge * 0.16 + pulse * 0.24);
          const frontMask = smoothstep(-0.18, 0.18, facing);
          const depth01 = Math.max(0, Math.min(1, (wz + 2.1) / 4.2));

          const invZ = 1 / (proj.camZ - wz);
          const persp = proj.camZ * invZ;

          pX[i] = halfW + wx * invZ * proj.scaleX * halfW;
          pY[i] = halfH - wy * invZ * proj.scaleY * halfH;
          pZ[i] = wz;
          pCrest[i] = crest;
          pFront[i] = frontMask;
          pRad[i] = (0.72 + sizeW * 0.72) * (1 + crest * frontMask * 0.4) * persp * pixelScale;
          pAlpha[i] = mix(0.32 + fresnel * 0.2, mix(0.5, 0.96, crest), frontMask) * mix(0.42, 1.0, depth01);
        }

        // Painter's algorithm sort (farther Z drawn first).
        order.sort((a, b) => pZ[a] - pZ[b]);

        for (let k = 0; k < count; k++) {
          const i = order[k];
          const alpha = pAlpha[i];
          if (alpha < 0.04) continue;
          const rgb = paletteRGB(pCrest[i], pFront[i]);
          const r = rgb[0], g = rgb[1], b = rgb[2];
          const rad = pRad[i];

          // Soft glow halo on bright electric-lime crest dots.
          if (pCrest[i] > 0.76 && pFront[i] > 0.7) {
            ctx.fillStyle = `rgba(${r},${g},${b},${(alpha * 0.14).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(pX[i], pY[i], rad * 2.9, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(pX[i], pY[i], rad, 0, Math.PI * 2);
          ctx.fill();
        }

        // 6. Glowing orbital citation tracer beads.
        for (let oi = 0; oi < ORBIT_DEFS.length; oi++) {
          const def = ORBIT_DEFS[oi];
          const head = ((oi * 0.31 + t * def.speed) % 1 + 1) % 1;
          evalOrbitPoint(def, head * Math.PI * 2, _op);
          const wx = m0 * _op[0] + m1 * _op[1] + m2 * _op[2];
          const wy = m3 * _op[0] + m4 * _op[1] + m5 * _op[2];
          const wz = m6 * _op[0] + m7 * _op[1] + m8 * _op[2];
          const invZ = 1 / (proj.camZ - wz);
          const sx = halfW + wx * invZ * proj.scaleX * halfW;
          const sy = halfH - wy * invZ * proj.scaleY * halfH;
          ctx.fillStyle = 'rgba(194, 255, 67, 0.22)';
          ctx.beginPath();
          ctx.arc(sx, sy, 6.2 * pixelScale, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(235, 255, 180, 0.94)';
          ctx.beginPath();
          ctx.arc(sx, sy, 2.0 * pixelScale, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    };
  }

  // ---- Initialize Geometry & Renderer ----
  const scene = buildSceneData(isCompactDevice());
  let renderer = createWebGLRenderer(scene) || createCanvas2DRenderer(scene);
  if (!renderer) return;

  function renderCurrentFrame() {
    if (!renderer || cssWidth <= 0 || cssHeight <= 0) return;
    renderer.render(elapsed, pointer.x, pointer.y, cssWidth, cssHeight, dpr);
  }

  function resizeCanvas() {
    const rect = canvasEl.getBoundingClientRect();
    const nextW = Math.round(rect.width || canvasEl.clientWidth || 0);
    const nextH = Math.round(rect.height || canvasEl.clientHeight || 0);
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

    if (nextW <= 0 || nextH <= 0) return;

    const pixelW = Math.max(1, Math.round(nextW * nextDpr));
    const pixelH = Math.max(1, Math.round(nextH * nextDpr));
    const changed =
      nextW !== cssWidth ||
      nextH !== cssHeight ||
      nextDpr !== dpr ||
      canvasEl.width !== pixelW ||
      canvasEl.height !== pixelH;

    cssWidth = nextW;
    cssHeight = nextH;
    dpr = nextDpr;

    if (changed) {
      canvasEl.width = pixelW;
      canvasEl.height = pixelH;
      renderer.resize(pixelW, pixelH);
      // Always paint immediately after resize so static/paused views never clear blank.
      renderCurrentFrame();
    }
  }

  // ---- Frame Loop Lifecycle ----
  function shouldAnimate() {
    return !paused && isInView && isDocVisible && cssWidth > 0 && cssHeight > 0 && !renderer.isLost();
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameTime = 0;
  }

  function tick(now) {
    rafId = 0;
    if (!shouldAnimate()) return;

    if (!lastFrameTime) {
      lastFrameTime = now;
    }
    const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) * 0.001));
    lastFrameTime = now;
    elapsed += dt;

    // Frame-rate independent smooth damping for subtle pointer parallax.
    const damp = 1 - Math.exp(-dt * 4.5);
    pointer.x += (pointer.targetX - pointer.x) * damp;
    pointer.y += (pointer.targetY - pointer.y) * damp;

    renderCurrentFrame();
    rafId = requestAnimationFrame(tick);
  }

  function updateLoopState() {
    if (shouldAnimate()) {
      if (!rafId) {
        lastFrameTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    } else {
      stopLoop();
    }
  }

  // ---- Event Listeners & Observers ----
  syncMotionButton();

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      userToggled = true;
      paused = !paused;
      syncMotionButton();
      if (paused) {
        stopLoop();
        renderCurrentFrame();
      } else {
        updateLoopState();
      }
    });
  }

  if (reducedMotionQuery) {
    const onMotionPrefChange = (event) => {
      if (event.matches) {
        paused = true;
      } else if (!userToggled) {
        paused = false;
      }
      syncMotionButton();
      if (paused) {
        stopLoop();
        renderCurrentFrame();
      } else {
        updateLoopState();
      }
    };
    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', onMotionPrefChange);
    } else if (typeof reducedMotionQuery.addListener === 'function') {
      reducedMotionQuery.addListener(onMotionPrefChange);
    }
  }

  // Subtle fine-pointer response (ignored on touch devices to keep mobile scrolling light).
  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'touch' || paused || !isInView || cssWidth <= 0 || cssHeight <= 0) {
        return;
      }
      const rect = canvasEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const normX = (event.clientX - cx) / Math.max(rect.width * 0.85, 220);
      const normY = (event.clientY - cy) / Math.max(rect.height * 0.85, 220);
      pointer.targetX = Math.max(-1, Math.min(1, normX));
      pointer.targetY = Math.max(-1, Math.min(1, normY));
    },
    { passive: true }
  );

  const resetPointer = () => {
    pointer.targetX = 0;
    pointer.targetY = 0;
  };
  window.addEventListener('pointerleave', resetPointer, { passive: true });
  window.addEventListener('blur', resetPointer, { passive: true });

  document.addEventListener('visibilitychange', () => {
    isDocVisible = !document.hidden;
    updateLoopState();
  });

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      resizeCanvas();
      updateLoopState();
    });
    ro.observe(canvasEl);
  } else {
    window.addEventListener(
      'resize',
      () => {
        resizeCanvas();
        updateLoopState();
      },
      { passive: true }
    );
  }

  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isInView = entry.isIntersecting;
        updateLoopState();
      },
      { threshold: 0.01, rootMargin: '40px' }
    );
    io.observe(canvasEl);
  }

  // Graceful WebGL context loss & restoration handling.
  canvasEl.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stopLoop();
  });

  canvasEl.addEventListener('webglcontextrestored', () => {
    renderer = createWebGLRenderer(scene) || createCanvas2DRenderer(scene);
    if (renderer && cssWidth > 0 && cssHeight > 0) {
      renderer.resize(canvasEl.width, canvasEl.height);
      renderCurrentFrame();
      updateLoopState();
    }
  });

  // Initial sizing & hero frame paint (renders static frame immediately even when paused).
  resizeCanvas();
  updateLoopState();
}
