// Pure analytical Apple Books-grade oblique cylindrical page-curl solver.
// Zero-GC buffer evaluation, isometric developable cylinder wrap, spine-hinge invariant,
// and strict clearance above both resting page arches.

export const MAX_CURL_ANGLE = (35 * Math.PI) / 180;
export const RESTING_SHEET_BASE_Z = 0.008;
export const CURL_CLEARANCE_Z = 0.006;

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Canonical arch height offset above RESTING_SHEET_BASE_Z as a function of normalized
 * distance from the center spine uSpine in [0, 1] (0 = spine x=0, 1 = outer fore-edge x=±W).
 * Shared identically by resting Three.js meshes and curlMesh so unpeeled regions are strictly isomorphic.
 */
export function restingSheetArchOffset(uSpine) {
  return 0.04 * Math.sin(Math.PI * Math.pow(clamp(uSpine, 0, 1), 0.85));
}

export function restingSheetWorldZ(x, width = 2.65, baseZ = RESTING_SHEET_BASE_Z) {
  const uSpine = clamp(Math.abs(x) / width, 0, 1);
  return baseZ + restingSheetArchOffset(uSpine);
}

export function restingArchZ(u, base = RESTING_SHEET_BASE_Z + CURL_CLEARANCE_Z) {
  return base + restingSheetArchOffset(u);
}

/**
 * Compute target oblique crease angle theta in [-maxAngle, +maxAngle] from 2D pointer state.
 * v is normalized vertical book coordinate in [0, 1] (1 = top edge, 0.5 = middle, 0 = bottom edge).
 * - Top corner grab (grabV > 0.5) / downward drag (currentV < grabV) -> theta > 0 (peels top corner down-inward).
 * - Bottom corner grab (grabV < 0.5) / upward drag (currentV > grabV) -> theta < 0 (peels bottom corner up-inward).
 * - Middle horizontal drag (grabV = 0.5, currentV = 0.5) -> theta = 0 (vertical cylinder roll).
 */
export function computeObliqueCurlAngle({
  grabV = 0.5,
  currentV = grabV,
  maxAngle = MAX_CURL_ANGLE
} = {}) {
  const gv = clamp(Number.isFinite(grabV) ? grabV : 0.5, -0.25, 1.25);
  const cv = clamp(Number.isFinite(currentV) ? currentV : gv, -0.35, 1.35);
  const raw = 1.12 * (gv - 0.5) + 1.15 * (gv - cv);
  return clamp(raw, -maxAngle, maxAngle);
}

export function dampCurlAngle(currentTheta, targetTheta, factor = 0.28, maxAngle = MAX_CURL_ANGLE) {
  const next = currentTheta + (targetTheta - currentTheta) * clamp(factor, 0, 1);
  return clamp(next, -maxAngle, maxAngle);
}

/**
 * Compute cylinder profile for normalized turn progress q in [0, 1] and oblique angle theta.
 * Enforces the bound-spine invariant: (height / 2) * |sin(theta_eff)| <= crease for all q in [0, 1].
 */
export function computeCurlProfile(progress, theta = 0, width = 2.65, height = 3.65) {
  const q = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  const rawTheta = clamp(Number.isFinite(theta) ? theta : 0, -MAX_CURL_ANGLE, MAX_CURL_ANGLE);
  const halfH = height * 0.5;

  if (q <= 1e-6) {
    const cosT = Math.cos(rawTheta);
    const sinT = Math.sin(rawTheta);
    const sMax = width * cosT + halfH * Math.abs(sinT);
    return {
      q: 0,
      theta: rawTheta,
      cosT,
      sinT,
      crease: sMax,
      radius: 0,
      drapeSin: 0,
      drapeCos: 1
    };
  }

  if (q >= 1 - 1e-6) {
    return {
      q: 1,
      theta: 0,
      cosT: 1,
      sinT: 0,
      crease: 0,
      radius: 0,
      drapeSin: 0,
      drapeCos: 1
    };
  }

  // Hold full oblique angle across corner peel & mid-turn, then smoothly align with bound spine.
  const angleFade = 1 - smootherstep(0.46, 0.94, q);
  let thetaE = rawTheta * angleFade;
  let cosT = Math.cos(thetaE);
  let sinT = Math.sin(thetaE);

  const sMax = width * cosT + halfH * Math.abs(sinT);
  const crease = sMax * Math.pow(1 - q, 1.12);

  // Absolute spine-binding guarantee for any aspect ratio: spine x0 = 0 never crosses behind crease.
  const maxSin = Math.min(Math.sin(MAX_CURL_ANGLE), Math.max(0, crease - 1e-4) / (halfH + 0.01));
  if (Math.abs(sinT) > maxSin) {
    thetaE = Math.sign(thetaE) * Math.asin(clamp(maxSin, 0, 1));
    cosT = Math.cos(thetaE);
    sinT = Math.sin(thetaE);
  }

  // Tight radius on initial corner lift, supple expanded roll at mid-turn, smooth settle at landing.
  const swell = Math.sin(Math.PI * Math.pow(q, 0.78));
  const land = 1 - smootherstep(0.62, 1.0, q);
  const radius = Math.max(1e-4, (0.135 + 0.245 * swell) * land);

  // Gentle natural paper drape on the overturned flap while strictly clearing the resting page arch.
  const drapeSin = Math.min(0.15 * Math.sin(Math.PI * q), (1.05 * radius) / Math.max(0.5, width));
  const drapeCos = Math.sqrt(Math.max(0, 1 - drapeSin * drapeSin));

  return {
    q,
    theta: thetaE,
    cosT,
    sinT,
    crease,
    radius,
    drapeSin,
    drapeCos
  };
}

/**
 * Evaluate exact 3D vertex position, unit normal, and optical shading (Crease AO & Crown Sheen)
 * for material point (x0, y0) in [0, width] x [-height/2, +height/2].
 */
export function evaluateCurlVertex(
  x0,
  y0,
  profile,
  { width = 2.65, height = 3.65, reverse = false, out = null } = {}
) {
  const target = out || { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, ao: 1, sheen: 0 };
  const { q, cosT, sinT, crease, radius, drapeSin, drapeCos } = profile;

  let xf = x0;
  let yf = y0;
  let lift = 0;
  let nx = 0;
  let ny = 0;
  let nz = 1;
  let ao = 1;
  let sheen = 0;

  if (q >= 1 - 1e-6) {
    xf = -x0;
    yf = y0;
    lift = 0;
    const u = clamp(x0 / width, 0, 1);
    const dzdx = ((0.04 * Math.PI) / width) * Math.cos(Math.PI * u);
    const invLen = 1 / Math.hypot(dzdx, 1);
    nx = -dzdx * invLen;
    ny = 0;
    nz = -invLen;
  } else if (q > 1e-6) {
    const s = x0 * cosT + y0 * sinT;
    const d = s - crease;

    if (d <= 0) {
      // Region 1: uncurled base hugging the starting sheet arch.
      const u = clamp(x0 / width, 0, 1);
      const dzdx = ((0.04 * Math.PI) / width) * Math.cos(Math.PI * u);
      const invLen = 1 / Math.hypot(dzdx, 1);
      nx = -dzdx * invLen;
      ny = 0;
      nz = invLen;
      // Subtle ambient darkening right ahead of the lifting fold.
      const nearFold = clamp(1 + d / Math.max(0.08, radius * 0.9), 0, 1);
      ao = 1 - 0.06 * nearFold * Math.sin(Math.PI * q);
    } else {
      const piR = Math.PI * radius;
      if (d <= piR) {
        // Region 2: isometric wrap around oblique cylinder of radius R.
        const phi = d / radius;
        const sinPhi = Math.sin(phi);
        const cosPhi = Math.cos(phi);
        const shift = radius * sinPhi - d;
        xf = x0 + shift * cosT;
        yf = y0 + shift * sinT;
        lift = radius * (1 - cosPhi);
        nx = -sinPhi * cosT;
        ny = -sinPhi * sinT;
        nz = cosPhi;
        // Concave inner-crease AO + warm paper diffuse sheen along the rolled crest.
        const creasePinch = Math.sin(clamp(phi / 1.35, 0, 1) * Math.PI) * (phi < 1.35 ? 1 : 0);
        ao = 1 - 0.14 * creasePinch;
        sheen = 0.075 * Math.pow(sinPhi, 2.2);
      } else {
        // Region 3: overturned paper flap with gentle gravity drape.
        const ell = d - piR;
        const shift = -ell * drapeCos - d;
        xf = x0 + shift * cosT;
        yf = y0 + shift * sinT;
        lift = 2 * radius - ell * drapeSin;
        nx = -drapeSin * cosT;
        ny = -drapeSin * sinT;
        nz = -drapeCos;
        const underTube = Math.exp(-ell / Math.max(0.08, radius * 1.1));
        ao = 1 - 0.08 * underTube;
        sheen = 0.015 * underTube;
      }
    }
  } else {
    const u = clamp(x0 / width, 0, 1);
    const dzdx = ((0.04 * Math.PI) / width) * Math.cos(Math.PI * u);
    const invLen = 1 / Math.hypot(dzdx, 1);
    nx = -dzdx * invLen;
    ny = 0;
    nz = invLen;
  }

  // Isomorphic resting arch + strict positive CURL_CLEARANCE_Z (+0.006) + monotone lift fade:
  // guarantees z_curl(x, y) - restingSheetWorldZ(x) >= 0.006 > 0.004 everywhere, including micro-peels & Corner Peek.
  const uCurr = clamp(Math.abs(xf) / width, 0, 1);
  const archOffset = restingSheetArchOffset(uCurr);
  const archFade = Math.max(0, 1 - lift / 0.28);
  const z = RESTING_SHEET_BASE_Z + CURL_CLEARANCE_Z + archOffset * archFade + lift;
  const spineAO = 1 - 0.045 * Math.exp(-uCurr * 12) * archFade;
  ao *= spineAO;

  if (reverse) {
    // Mirror across spine x = 0: front-winding normal transforms as (+nx, -ny, -nz)
    // so Three.js DoubleSide back-face flip produces exact mirrored lighting (-nx, +ny, +nz).
    target.x = -xf;
    target.y = yf;
    target.z = z;
    target.nx = nx;
    target.ny = -ny;
    target.nz = -nz;
  } else {
    target.x = xf;
    target.y = yf;
    target.z = z;
    target.nx = nx;
    target.ny = ny;
    target.nz = nz;
  }
  target.ao = ao;
  target.sheen = sheen;
  return target;
}

const _scratchVertex = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, ao: 1, sheen: 0 };

/**
 * Zero-GC in-place deformation of PlaneGeometry buffers (cols x rows subdivisions, origin at spine x=0).
 */
export function deformCurlBuffers(
  positionArray,
  normalArray,
  shadeArray,
  cols,
  rows,
  width,
  height,
  profile,
  reverse = false
) {
  const halfH = height * 0.5;
  const dx = width / cols;
  const dy = height / rows;
  const opts = { width, height, reverse, out: _scratchVertex };
  let pIdx = 0;
  let sIdx = 0;

  for (let row = 0; row <= rows; row++) {
    const y0 = halfH - row * dy;
    for (let col = 0; col <= cols; col++) {
      const x0 = col * dx;
      evaluateCurlVertex(x0, y0, profile, opts);
      positionArray[pIdx] = _scratchVertex.x;
      positionArray[pIdx + 1] = _scratchVertex.y;
      positionArray[pIdx + 2] = _scratchVertex.z;
      normalArray[pIdx] = _scratchVertex.nx;
      normalArray[pIdx + 1] = _scratchVertex.ny;
      normalArray[pIdx + 2] = _scratchVertex.nz;
      if (shadeArray) {
        shadeArray[sIdx] = _scratchVertex.ao;
        shadeArray[sIdx + 1] = _scratchVertex.sheen;
      }
      pIdx += 3;
      sIdx += 2;
    }
  }
}

/**
 * Decide whether releasing a pointer drag commits the page turn or springs back,
 * incorporating both drag fraction and horizontal flick velocity (progress / ms).
 */
export function decideDragRelease({ fraction = 0, velocity = 0, cancel = false } = {}) {
  if (cancel) return { commit: false, duration: 280 };
  const f = clamp(fraction, 0, 1);
  const fastFlickForward = f > 0.06 && velocity > 0.00065;
  const fastFlickBack = velocity < -0.00075 && f < 0.62;
  const commit = !fastFlickBack && (fastFlickForward || f > 0.24);
  const remaining = commit ? 1 - f : f;
  const speedBoost = Math.min(180, Math.abs(velocity) * 90000);
  const duration = Math.round(clamp(220 + remaining * 340 - speedBoost, 180, 520));
  return { commit, duration };
}

/**
 * Compute subtle interactive corner-peek curl when pointer hovers near outer page corners/edges.
 */
export function computeCornerPeek({
  bx,
  by,
  width = 2.65,
  height = 3.65,
  canNext = true,
  canPrev = true,
  portrait = false
} = {}) {
  if (!Number.isFinite(bx) || !Number.isFinite(by)) {
    return { active: false, reverse: false, progress: 0, theta: 0 };
  }
  const halfH = height * 0.5;
  if (Math.abs(by) > halfH * 1.08) {
    return { active: false, reverse: false, progress: 0, theta: 0 };
  }

  let localX = bx;
  let reverse = false;
  if (portrait) {
    // In portrait single-page mode, book page occupies x in [0, width].
    if (bx < 0 || bx > width * 1.08 || !canNext) {
      return { active: false, reverse: false, progress: 0, theta: 0 };
    }
    localX = bx;
    reverse = false;
  } else if (bx >= 0) {
    if (!canNext || bx > width * 1.08) {
      return { active: false, reverse: false, progress: 0, theta: 0 };
    }
    localX = bx;
    reverse = false;
  } else {
    if (!canPrev || bx < -width * 1.08) {
      return { active: false, reverse: false, progress: 0, theta: 0 };
    }
    localX = -bx;
    reverse = true;
  }

  const uEdge = (localX - width * 0.72) / (width * 0.28);
  if (uEdge <= 0) {
    return { active: false, reverse: false, progress: 0, theta: 0 };
  }

  const v = clamp((by + halfH) / height, 0, 1);
  const cornerBias = Math.abs(v - 0.5) * 2; // 0 at mid-edge, 1 at top/bottom corner
  const strength = clamp(uEdge, 0, 1) * (0.45 + 0.55 * cornerBias);
  const progress = 0.016 + 0.038 * strength;
  const theta = clamp((v - 0.5) * 1.25, -MAX_CURL_ANGLE * 0.92, MAX_CURL_ANGLE * 0.92);

  return { active: true, reverse, progress, theta };
}
