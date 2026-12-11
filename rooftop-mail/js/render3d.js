/** 固定斜俯视。没有 WebGL 时由 render.js 接手。 */

import { decorFor } from './levels.js';
import { FLY_STEP_MS, birdSpot, linePhase, visualOf } from './logic.js';
import { legalDirs } from './sim.js';
import { COLOR, STORY } from './theme.js';

const NEAR = 0.12;
const FAR = 80;
export const EYE = { height: 8.4, back: 7.8, side: 3.2 };

const POSTMAN = [
  { x: -0.1, y: 0.06, z: 0.03, s: [0.13, 0.11, 0.17], color: [0.08, 0.08, 0.09] },
  { x: 0.1, y: 0.06, z: 0.03, s: [0.13, 0.11, 0.17], color: [0.08, 0.08, 0.09] },
  { x: 0, y: 0.28, z: 0, s: [0.4, 0.32, 0.3], color: [0.38, 0.5, 0.58] },
  { x: -0.02, y: 0.32, z: 0.02, s: [0.1, 0.28, 0.32], color: [0.58, 0.38, 0.22] },
  { x: -0.26, y: 0.24, z: 0.02, s: [0.18, 0.16, 0.2], color: [0.74, 0.46, 0.26] },
  { x: -0.26, y: 0.32, z: 0.11, s: [0.11, 0.08, 0.03], color: [0.95, 0.9, 0.78] },
  { x: 0.22, y: 0.28, z: 0.04, s: [0.1, 0.18, 0.12], color: [0.38, 0.5, 0.58] },
  { x: -0.22, y: 0.2, z: 0.08, s: [0.08, 0.12, 0.1], color: [0.95, 0.78, 0.62] },
  { x: 0, y: 0.56, z: 0.02, s: [0.36, 0.28, 0.32], color: [0.95, 0.78, 0.62] },
  { x: -0.08, y: 0.58, z: 0.17, s: [0.06, 0.06, 0.03], color: [0.1, 0.08, 0.08] },
  { x: 0.08, y: 0.58, z: 0.17, s: [0.06, 0.06, 0.03], color: [0.1, 0.08, 0.08] },
  { x: -0.17, y: 0.56, z: 0.02, s: [0.04, 0.06, 0.05], color: [0.1, 0.08, 0.08] },
  { x: 0, y: 0.48, z: 0.17, s: [0.09, 0.02, 0.02], color: [0.45, 0.28, 0.24] },
  { x: 0, y: 0.76, z: 0, s: [0.4, 0.13, 0.36], color: [0.1, 0.16, 0.3] },
  { x: 0, y: 0.69, z: 0.1, s: [0.42, 0.05, 0.28], color: [0.08, 0.12, 0.24] },
  { x: 0, y: 0.76, z: 0.18, s: [0.09, 0.06, 0.025], color: [0.9, 0.82, 0.66] },
];

const YAW = { forward: Math.PI, back: 0, left: Math.PI / 2, right: -Math.PI / 2 };

export function cameraOf(cam) {
  const row = cam?.row || 0;
  const col = cam?.col || 0;
  const lookY = cam?.lookY ?? 1.2;
  const focusZ = -row;
  return {
    eye: [col + EYE.side, lookY + EYE.height, focusZ + EYE.back],
    target: [col, lookY, focusZ - 0.2],
    up: [0, 1, 0],
  };
}

export function frameFor(level, width, height) {
  const col = (level.minC + level.maxC) / 2;
  const row = (level.minR + level.maxR) / 2 - 0.15;
  const cols = level.maxC - level.minC + 1;
  const rows = level.maxR - level.minR + 1;
  const pitch = Math.atan2(EYE.height, Math.hypot(EYE.side, EYE.back));
  const aspect = width / Math.max(1, height);
  const span = Math.max(cols + 2.2, rows + 2.8);
  let halfH = span * Math.sin(pitch) * 0.56;
  let halfW = halfH * aspect;
  const needW = (cols + 3.6) * 0.78;
  if (halfW < needW) {
    halfW = needW;
    halfH = halfW / Math.max(0.35, aspect);
  }
  const needH = (rows + 3.8) * Math.sin(pitch) * 0.72;
  if (halfH < needH) {
    halfH = needH;
    halfW = halfH * aspect;
  }
  let sum = 0;
  for (const cell of level.cells) sum += cell.h;
  const lookY = (sum / Math.max(1, level.cells.length)) * STORY * 0.55;
  return { row, col, lookY, halfW, halfH };
}

function ortho(halfW, halfH, near, far) {
  const nf = 1 / (far - near);
  return new Float32Array([
    1 / halfW, 0, 0, 0,
    0, 1 / halfH, 0, 0,
    0, 0, -2 * nf, 0,
    0, 0, -(far + near) * nf, 1,
  ]);
}

function lookAt(eye, target, up) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len;
  zy /= len;
  zz /= len;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len;
  xy /= len;
  xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function transformPoint(m, x, y, z) {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
    w,
  ];
}

export function viewProject(row, col, y, cam, width, height) {
  const frame = cameraOf(cam);
  const mvp = multiply(ortho(cam.halfW || 8, cam.halfH || 5, NEAR, FAR), lookAt(frame.eye, frame.target, frame.up));
  const clip = transformPoint(mvp, col, y, -row);
  if (clip[3] <= 0.05) return null;
  const nx = clip[0] / clip[3];
  const ny = clip[1] / clip[3];
  return {
    x: (nx * 0.5 + 0.5) * width,
    y: (1 - (ny * 0.5 + 0.5)) * height,
    depth: clip[2] / clip[3],
  };
}

function modelOf(x, y, z, yaw, sx, sy, sz) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return new Float32Array([
    c * sx, 0, -s * sx, 0,
    0, sy, 0, 0,
    s * sz, 0, c * sz, 0,
    x, y, z, 1,
  ]);
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || 'shader');
  }
  return shader;
}

function linkProgram(gl, vs, fs) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(program, 0, 'aPos');
  gl.bindAttribLocation(program, 1, 'aNormal');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'program');
  }
  return program;
}

const VS = `
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat4 uView;
uniform mat4 uProj;
uniform mat4 uModel;
varying vec3 vNormal;
varying float vViewZ;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vec4 view = uView * world;
  vViewZ = view.z;
  vNormal = mat3(uModel) * aNormal;
  gl_Position = uProj * view;
}
`;

const FS = `
precision mediump float;
varying vec3 vNormal;
varying float vViewZ;
uniform vec3 uColor;
uniform float uEmit;
uniform vec3 uFog;
void main() {
  vec3 n = normalize(vNormal);
  vec3 key = normalize(vec3(-0.28, 0.86, 0.32));
  vec3 fill = normalize(vec3(0.4, 0.25, 0.7));
  float ndl = max(dot(n, key), 0.0);
  float fillL = max(dot(n, fill), 0.0);
  float shade = 0.58 + 0.5 * ndl + 0.12 * fillL;
  vec3 warm = vec3(1.06, 0.96, 0.86);
  vec3 col = uColor * warm * shade + uColor * uEmit;
  float dist = max(0.0, -vViewZ);
  float fog = clamp((dist - 22.0) / 36.0, 0.0, 0.55);
  gl_FragColor = vec4(mix(col, uFog, fog), 1.0);
}
`;

const SKY_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 1.0, 1.0);
}
`;

const SKY_FS = `
precision mediump float;
varying vec2 vUv;
void main() {
  vec3 top = vec3(0.16, 0.24, 0.36);
  vec3 mid = vec3(0.45, 0.36, 0.34);
  vec3 hor = vec3(0.93, 0.62, 0.36);
  vec3 sky = mix(hor, mid, smoothstep(0.08, 0.42, vUv.y));
  sky = mix(sky, top, smoothstep(0.34, 0.95, vUv.y));
  float sun = smoothstep(0.18, 0.0, length(vUv - vec2(0.74, 0.42)));
  sky += vec3(1.0, 0.72, 0.4) * sun * 0.35;
  gl_FragColor = vec4(sky, 1.0);
}
`;

function boxMesh() {
  const faces = [
    [[-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]],
    [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [-0.5, -0.5, -0.5]],
    [[-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5]],
    [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5]],
    [[-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, -0.5, -0.5]],
    [[0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, -0.5, 0.5]],
  ];
  const data = [];
  for (const f of faces) {
    const ab = [f[1][0] - f[0][0], f[1][1] - f[0][1], f[1][2] - f[0][2]];
    const ac = [f[2][0] - f[0][0], f[2][1] - f[0][1], f[2][2] - f[0][2]];
    let nx = ab[1] * ac[2] - ab[2] * ac[1];
    let ny = ab[2] * ac[0] - ab[0] * ac[2];
    let nz = ab[0] * ac[1] - ab[1] * ac[0];
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    const push = (p) => data.push(p[0], p[1], p[2], nx, ny, nz);
    push(f[0]); push(f[1]); push(f[2]);
    push(f[0]); push(f[2]); push(f[3]);
  }
  return new Float32Array(data);
}

function roofColors(color) {
  if (color === 'blue') return { base: COLOR.blue, tile: COLOR.blueTile };
  return { base: COLOR.orange, tile: COLOR.orangeTile };
}

function birdVisual(bird) {
  if (!bird || bird.state === 'gone') return null;
  if (bird.state !== 'fly') return { c: bird.c, r: bird.r, u: 0 };
  const u = Math.min(1, (bird.timer || 0) / FLY_STEP_MS);
  const e = u * u * (3 - 2 * u);
  return {
    c: bird.fromC + (bird.c - bird.fromC) * e,
    r: bird.fromR + (bird.r - bird.fromR) * e,
    u,
  };
}

export function createView3d(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: true,
    depth: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;

  const program = linkProgram(gl, VS, FS);
  const skyProgram = linkProgram(gl, SKY_VS, SKY_FS);
  const mesh = boxMesh();
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  const skyBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  const loc = {
    view: gl.getUniformLocation(program, 'uView'),
    proj: gl.getUniformLocation(program, 'uProj'),
    model: gl.getUniformLocation(program, 'uModel'),
    color: gl.getUniformLocation(program, 'uColor'),
    emit: gl.getUniformLocation(program, 'uEmit'),
    fog: gl.getUniformLocation(program, 'uFog'),
  };
  let cssW = 1;
  let cssH = 1;
  let view = new Float32Array(16);
  let proj = new Float32Array(16);

  function drawBox(x, y, z, sx, sy, sz, color, emit = 0, yaw = 0) {
    gl.uniformMatrix4fv(loc.model, false, modelOf(x, y, z, yaw, sx, sy, sz));
    gl.uniform3fv(loc.color, color);
    gl.uniform1f(loc.emit, emit);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 6);
  }

  function drawParts(parts, x, y, z, yaw, scale) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (const part of parts) {
      const lx = part.x * scale;
      const lz = part.z * scale;
      drawBox(
        x + c * lx + s * lz,
        y + part.y * scale,
        z - s * lx + c * lz,
        part.s[0] * scale,
        part.s[1] * scale,
        part.s[2] * scale,
        part.color,
        0,
        yaw,
      );
    }
  }

  function drawHouse(cell, time, slip, highlight) {
    const top = cell.h * STORY;
    const z = -cell.r;
    const colors = roofColors(cell.color);
    const wallH = Math.max(0.35, top - 0.02);
    drawBox(cell.c, wallH / 2, z, 0.68, wallH, 0.68, COLOR.wall);
    drawBox(cell.c + 0.34, wallH / 2, z, 0.04, wallH, 0.68, COLOR.wallSide);
    const lit = cell.kind === 'goal';
    const pulse = lit ? 0.85 + 0.45 * (0.5 + 0.5 * Math.sin(time * 0.006)) : 0;
    const winY = Math.max(0.32, wallH * 0.56);
    const winColor = lit ? COLOR.lit : COLOR.window;
    drawBox(cell.c - 0.1, winY, z + 0.37, lit ? 0.28 : 0.16, lit ? 0.26 : 0.16, 0.06, winColor, pulse);
    if (!lit) drawBox(cell.c + 0.16, winY * 0.75, z + 0.37, 0.1, 0.12, 0.05, COLOR.window, 0);

    const loose = cell.kind === 'loose';
    const wobble = loose ? Math.sin(time * 0.012 + cell.c * 2 + cell.r) * (0.07 + slip * 0.12) : 0;
    const slide = loose ? 0.06 + slip * 0.4 : 0;
    drawBox(cell.c, top + 0.02, z + slide * 0.2, 0.84, 0.06, 0.84, COLOR.grout);
    drawBox(cell.c, top + 0.045, z, 0.9, 0.03, 0.9, COLOR.trim);
    const tiles = [
      [-0.2, -0.2],
      [0.2, -0.2],
      [-0.2, 0.2],
      [0.2, 0.2],
    ];
    tiles.forEach((tile, i) => {
      const drop = loose && i === 0 ? 0.1 + slip * 0.45 : 0;
      const jx = tile[0] + (loose ? wobble * (i % 2 ? 1 : -1) : 0);
      const jz = tile[1] + slide * (0.4 + i * 0.15);
      drawBox(cell.c + jx, top + 0.09 - drop, z + jz, 0.36, 0.07, 0.36, i % 2 ? colors.tile : colors.base);
    });
    if (highlight) {
      drawBox(cell.c, top + 0.14, z - 0.44, 0.9, 0.035, 0.07, COLOR.legal, 0.35);
      drawBox(cell.c, top + 0.14, z + 0.44, 0.9, 0.035, 0.07, COLOR.legal, 0.35);
      drawBox(cell.c - 0.44, top + 0.14, z, 0.07, 0.035, 0.9, COLOR.legal, 0.35);
      drawBox(cell.c + 0.44, top + 0.14, z, 0.07, 0.035, 0.9, COLOR.legal, 0.35);
    }
    if (cell.kind === 'goal') {
      drawBox(cell.c + 0.22, top + 0.2, z - 0.1, 0.14, 0.035, 0.1, [0.95, 0.9, 0.78], 0.15);
    }
    if (cell.kind === 'chimney' || cell.chimney) {
      drawBox(cell.c + 0.12, top + 0.38, z - 0.08, 0.2, 0.5, 0.2, COLOR.chimney);
      drawBox(cell.c + 0.12, top + 0.64, z - 0.08, 0.26, 0.08, 0.26, COLOR.chimneyCap);
    }
  }

  function drawLine(cell, time) {
    const y = cell.h * STORY + 0.72;
    const z = -cell.r;
    const u = linePhase(cell, time);
    const clothX = -0.7 + u * 1.4;
    drawBox(cell.c - 0.4, y - 0.2, z, 0.06, 0.5, 0.06, COLOR.post);
    drawBox(cell.c + 0.4, y - 0.2, z, 0.06, 0.5, 0.06, COLOR.post);
    drawBox(cell.c, y + 0.02, z, 0.92, 0.025, 0.03, COLOR.rope);
    COLOR.cloth.forEach((color, i) => {
      const x = cell.c + clothX * 0.55 + (i - 1.5) * 0.12;
      const hang = 0.08 + (i % 2) * 0.05 + Math.sin(time * 0.008 + i + u * 6) * 0.03;
      drawBox(x, y - hang, z, 0.1, 0.16 + (i % 2) * 0.04, 0.025, color);
    });
  }

  function drawPigeon(bird, level, time) {
    const vis = birdVisual(bird);
    if (!vis) return;
    const home = level.byKey.get(`${bird.homeC},${bird.homeR}`);
    const roof = (home?.h || 2) * STORY;
    const flying = bird.state === 'fly' || bird.state === 'alert';
    const y = roof + (flying ? 0.72 + vis.u * 0.2 : 0.34 + Math.sin(time * 0.006 + bird.homeC) * 0.03);
    const z = -vis.r;
    const spread = flying ? 0.34 : 0.16;
    const wingY = flying ? 0.12 : 0.04;
    drawBox(vis.c, y, z, 0.36, 0.18, 0.26, COLOR.pigeon);
    drawBox(vis.c - 0.02, y + 0.12, z + 0.12, 0.16, 0.12, 0.14, COLOR.pigeon);
    drawBox(vis.c - 0.02, y + 0.1, z + 0.2, 0.08, 0.05, 0.08, COLOR.beak);
    drawBox(vis.c - spread, y + wingY, z, 0.28, 0.05, 0.16, COLOR.pigeonWing);
    drawBox(vis.c + spread, y + wingY, z, 0.28, 0.05, 0.16, COLOR.pigeonWing);
  }

  function drawTree(prop) {
    const z = -prop.r;
    const y = 0;
    drawBox(prop.c, 0.28 + y, z, 0.1, 0.56, 0.1, COLOR.tree);
    drawBox(prop.c, 0.72, z, 0.46, 0.28, 0.46, COLOR.leaf);
    drawBox(prop.c, 0.96, z + 0.04, 0.32, 0.22, 0.32, COLOR.leafLight);
    drawBox(prop.c + 0.08, 1.12, z, 0.18, 0.16, 0.18, COLOR.leaf);
  }

  function drawActor(state, level) {
    const player = state.player;
    const vis = visualOf(player);
    const from = level.byKey.get(`${player.hop?.fromC ?? player.c},${player.hop?.fromR ?? player.r}`);
    const to = level.byKey.get(`${player.hop?.toC ?? player.c},${player.hop?.toR ?? player.r}`);
    const h0 = from?.h ?? to?.h ?? 1;
    const h1 = to?.h ?? h0;
    const h = h0 + (h1 - h0) * (player.hop ? vis.u : 1);
    let y = h * STORY + 0.14 + vis.lift * 0.7;
    if (!player.alive) y -= Math.min(3.2, (state.failAge || 0) / 220);
    const yaw = YAW[player.facing] ?? Math.PI;
    const scale = player.hop ? 1.45 - vis.lift * 0.1 : 1.45;
    drawBox(vis.c, y + 0.02, -vis.r, 0.34, 0.03, 0.28, [0.1, 0.1, 0.08], 0);
    drawParts(POSTMAN, vis.c, y, -vis.r, yaw, scale);
  }

  function draw(state, cam, level) {
    const frameCam = cameraOf(cam);
    if (state.shake) {
      const s = state.shake * 0.02;
      frameCam.eye[0] += Math.sin(state.time * 0.05) * s;
      frameCam.eye[1] += Math.cos(state.time * 0.07) * s;
    }
    view = lookAt(frameCam.eye, frameCam.target, frameCam.up);
    proj = ortho(cam.halfW, cam.halfH, NEAR, FAR);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(skyProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniformMatrix4fv(loc.view, false, view);
    gl.uniformMatrix4fv(loc.proj, false, proj);
    gl.uniform3f(loc.fog, 0.72, 0.48, 0.34);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

    const cx = (level.minC + level.maxC) / 2;
    const cz = -((level.minR + level.maxR) / 2);
    const gw = level.maxC - level.minC + 9;
    const gd = level.maxR - level.minR + 9;
    drawBox(cx, -0.45, cz, gw, 0.7, gd, COLOR.grass);
    drawBox(cx, -0.08, cz, level.maxC - level.minC + 2.4, 0.08, level.maxR - level.minR + 2.4, COLOR.dirt);

    for (const prop of decorFor(level)) {
      if (prop.tree) drawTree(prop);
      else {
        drawHouse(
          { c: prop.c, r: prop.r, h: prop.h, color: prop.color, kind: 'roof', chimney: prop.chimney },
          state.time || 0,
          0,
          false,
        );
      }
    }

    const legal = new Set();
    if (state.stage >= 0 && state.phase === 'play' && !state.player.hop) {
      for (const dir of legalDirs(state)) legal.add(dir);
    }
    const dirs = { forward: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };
    for (const cell of level.cells) {
      const here = cell.c === state.player.c && cell.r === state.player.r;
      const slip = here && cell.kind === 'loose' ? Math.min(1, (state.player.slipMs || 0) / 1000) : 0;
      let mark = false;
      if (legal.size) {
        for (const [dir, step] of Object.entries(dirs)) {
          if (!legal.has(dir)) continue;
          if (cell.c === state.player.c + step[0] && cell.r === state.player.r + step[1]) mark = true;
        }
      }
      drawHouse(cell, state.time || 0, slip, mark);
      if (cell.kind === 'line') drawLine(cell, state.time || 0);
    }
    for (const bird of state.pigeons || []) {
      if (birdSpot(bird)) drawPigeon(bird, level, state.time || 0);
    }
    drawActor(state, level);
  }

  return {
    draw,
    project(row, col, y, cam) {
      return viewProject(row, col, y, cam, cssW, cssH);
    },
    resize(w, h, dpr) {
      cssW = w;
      cssH = h;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
    },
  };
}
