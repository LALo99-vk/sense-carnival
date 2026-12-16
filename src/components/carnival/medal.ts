/**
 * The struck medal: each face is drawn as a height map (names, event, house
 * emblem), then lit as real metal by one small shader. Drawn only while
 * the medal is moving and on screen.
 */
import type { Medal } from "@/lib/carnival/model";

export type Strike = { key: string; medal: Medal; won: boolean; rim: string; event: string; emblem?: string | undefined; back: string[] };
export type Faces = { front: HTMLCanvasElement; back: HTMLCanvasElement };

/** Half the width of the square canvas, in medal radii: leaves room for the ring on top. */
export const EXTENT = 1.3;
const FACE = 1024;

/* ── Faces ──────────────────────────────────────────────── */

const images = new Map<string, Promise<HTMLImageElement>>();
const loadImage = (src: string) => {
  if (!images.has(src)) images.set(src, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }));
  return images.get(src)!;
};

function arc(c: CanvasRenderingContext2D, text: string, radius: number, maxAngle: number, size: number, below = false) {
  const gap = below ? 0.12 : 0.07;
  const measure = (px: number) => { c.font = `400 ${px}px Anton, sans-serif`; return [...text].map((ch) => c.measureText(ch).width + px * gap); };
  let widths = measure(size);
  const total = () => widths.reduce((a, b) => a + b, 0);
  if (total() > maxAngle * radius) widths = measure((size * maxAngle * radius) / total());
  let a = -total() / radius / 2;
  c.textAlign = "center";
  c.textBaseline = "middle";
  [...text].forEach((ch, i) => {
    const half = widths[i]! / radius / 2;
    a += half;
    c.save();
    c.rotate(below ? -a : a);
    c.translate(0, below ? radius : -radius);
    c.fillText(ch, 0, 0);
    c.restore();
    a += half;
  });
}

function blank(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement("canvas");
  el.width = el.height = FACE;
  const c = el.getContext("2d")!;
  c.fillStyle = "#3a3a3a";
  c.fillRect(0, 0, FACE, FACE);
  c.translate(FACE / 2, FACE / 2);
  const ring = (r: number, w: number, tone: string) => { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.lineWidth = w; c.strokeStyle = tone; c.stroke(); };
  ring(494, 36, "#fff");
  ring(330, 7, "#c8c8c8");
  c.fillStyle = "#e8e8e8";
  return [el, c];
}

/** The house emblem as relief: lighter than its own background stands up, darker sinks in. */
const reliefs = new Map<string, Promise<HTMLCanvasElement>>();
const emblem = (src: string) => {
  if (!reliefs.has(src)) reliefs.set(src, carve(src));
  return reliefs.get(src)!;
};
async function carve(src: string) {
  const img = await loadImage(src);
  const n = 310; // the emblems are 192px, so more adds work and no detail
  const t = document.createElement("canvas");
  t.width = t.height = n;
  const x = t.getContext("2d", { willReadFrequently: true })!;
  x.imageSmoothingQuality = "high";
  x.drawImage(img, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n);
  const lum = (i: number) => (d.data[i]! * 0.3 + d.data[i + 1]! * 0.59 + d.data[i + 2]! * 0.11) / 255;
  const ground = lum((n * 12 + 12) * 4);
  for (let i = 0; i < d.data.length; i += 4) {
    const px = (i / 4) % n - n / 2;
    const py = Math.floor(i / 4 / n) - n / 2;
    const edge = Math.min(1, Math.max(0, (153 - Math.hypot(px, py)) / 5));
    const rise = (lum(i) - ground) / Math.max(0.35, 1 - ground);
    const v = 58 + edge * (rise > 0 ? Math.min(1, rise * 1.25) * 185 : rise * 120);
    d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.max(0, v);
    d.data[i + 3] = Math.hypot(px, py) < 154 ? 255 : 0;
  }
  x.putImageData(d, 0, 0);
  return t;
}

function lines(c: CanvasRenderingContext2D, text: string[], width: number, tallest = 150) {
  const sized = text.map((t) => {
    c.font = "400 100px Anton, sans-serif";
    return { t, px: Math.min(tallest, (100 * width) / c.measureText(t).width) };
  });
  const total = sized.reduce((a, l) => a + l.px * 1.16, 0);
  let y = -total / 2;
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (const l of sized) {
    c.font = `400 ${l.px}px Anton, sans-serif`;
    c.fillText(l.t, 0, y + l.px * 0.58);
    y += l.px * 1.16;
  }
}

/** Faces are big, so only the last few medals looked at are kept. */
const kept = new Map<string, Promise<Faces>>();
export function facesOf(s: Strike): Promise<Faces> {
  const faces = kept.get(s.key) ?? drawFaces(s);
  kept.delete(s.key);
  kept.set(s.key, faces);
  if (kept.size > 4) kept.delete(kept.keys().next().value!);
  return faces;
}

async function drawFaces(s: Strike): Promise<Faces> {
  await document.fonts.load("400 72px Anton").catch(() => undefined);
  const [front, f] = blank();
  if (s.won) {
    arc(f, s.rim.toUpperCase(), 404, Math.PI * 1.12, 92);
    arc(f, s.event.toUpperCase(), 406, Math.PI * 0.78, 72, true);
    if (s.emblem) f.drawImage(await emblem(s.emblem), -310, -310, 620, 620);
  } else {
    arc(f, s.event.toUpperCase(), 404, Math.PI * 1.2, 84);
  }
  const [back, b] = blank();
  arc(b, "SENSE SPORTS CARNIVAL", 404, Math.PI * 1.1, 84);
  arc(b, "18 DECEMBER 2026", 406, Math.PI * 0.66, 72, true);
  lines(b, s.back.map((t) => t.toUpperCase()), 500);
  return { front, back };
}

/* ── Metal ──────────────────────────────────────────────── */

const METAL: Record<Medal, [number, number, number]> = { gold: [1, 0.55, 0.09], silver: [0.78, 0.83, 0.93], bronze: [0.84, 0.35, 0.14] };

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform float uSize, uYaw, uTilt, uDull, uLod;
uniform vec3 uMetal;
uniform vec2 uLight;
uniform sampler2D uFront, uBack;
out vec4 outColor;
const float H = .075;

mat3 turn(){ float a=cos(uYaw),b=sin(uYaw),c=cos(uTilt),d=sin(uTilt);
  return mat3(a,0.,-b, 0.,1.,0., b,0.,a) * mat3(1.,0.,0., 0.,c,d, 0.,-d,c); }

// A photographer's light tent: dark room, one big soft window, two strip lights, a warm floor.
float studio(vec3 r, float rough){
  float w = mix(.10, .42, rough);
  float room = mix(.05, .34, smoothstep(-1., 1., r.y));
  float window = smoothstep(.62 - w, .62 + w, dot(r, normalize(vec3(-.45 + uLight.x, .62 + uLight.y, .64))));
  float a = (r.x + r.y * .55 - .50 - uLight.x) / (.07 + w * .5);
  float b = (r.x + r.y * .55 + .78 - uLight.x) / (.04 + w * .5);
  float strips = exp(-a * a) * .95 + exp(-b * b) * .6;
  float ground = smoothstep(-.35, -.95, r.y) * .35;
  return room + window * 1.25 + strips * mix(1.1, .55, rough) + ground;
}
float relief(sampler2D s, vec2 uv){ return textureLod(s, uv, uLod).r * .5 + textureLod(s, uv, uLod + 1.6).r * .5; }
float grain(vec2 p){ return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }

vec3 shade(vec3 pos, vec3 n, vec3 rd, float rough, float cavity){
  vec3 r = normalize(reflect(rd, n) + vec3(pos.xy * .62, 0.));
  float light = studio(r, rough);
  float fres = pow(1. - clamp(dot(n, -rd), 0., 1.), 4.);
  vec3 metal = mix(uMetal, vec3(.17, .18, .36) + uMetal * .05, uDull);
  vec3 c = mix(metal, vec3(1.), fres * .5) * light;
  c += metal * metal * light * light * .22;
  return c * cavity * mix(1., .6, uDull);
}

vec4 trace(vec2 p){
  mat3 R = turn();
  vec3 ro = vec3(0., 0., 7.), rd = normalize(vec3(p, 0.) - ro);
  vec3 o = ro * R, d = rd * R;              // into the medal's own space
  float best = 1e9; vec3 n = vec3(0.); float rough = .3, cavity = 1.;
  float side = sign(o.z), t = (side * H - o.z) / d.z;
  vec3 q = o + d * t; float rr = length(q.xy);
  if (t > 0. && rr < 1.) {
    best = t;
    vec2 uv = vec2(q.x * side, q.y) * .5 + .5; float e = exp2(uLod) * 1.2 / 1024.;
    float h, hx, hy, low;
    if (side > 0.) { h = relief(uFront, uv); hx = relief(uFront, uv + vec2(e,0.)) - relief(uFront, uv - vec2(e,0.)); hy = relief(uFront, uv + vec2(0.,e)) - relief(uFront, uv - vec2(0.,e)); low = textureLod(uFront, uv, 5.).r; }
    else { h = relief(uBack, uv); hx = relief(uBack, uv + vec2(e,0.)) - relief(uBack, uv - vec2(e,0.)); hy = relief(uBack, uv + vec2(0.,e)) - relief(uBack, uv - vec2(0.,e)); low = textureLod(uBack, uv, 5.).r; }
    float field = 1. - smoothstep(.25, .55, h);
    vec2 g = vec2(grain(uv * 900.), grain(uv * 900. + 37.)) - .5;
    vec2 slope = vec2(hx, hy) * 1.5 + g * field * .10;
    float lip = smoothstep(.965, 1., rr);
    n = normalize(vec3(-slope.x * side + q.x * lip * 1.1, -slope.y + q.y * lip * 1.1, side));
    rough = mix(.12, .95, field);
    cavity = clamp(1. - (low - h) * 1.5, .25, 1.1) * mix(1.1, .62, field);
  } else {
    float a = dot(d.xy, d.xy), b = dot(o.xy, d.xy), k = b * b - a * (dot(o.xy, o.xy) - 1.);
    if (k > 0.) { float s = (-b - sqrt(k)) / a; vec3 e = o + d * s;
      if (s > 0. && abs(e.z) < H) { best = s; q = e; float reed = sin(atan(e.y, e.x) * 150.);
        n = normalize(vec3(e.xy, 0.) + vec3(-e.y, e.x, 0.) * reed * .35); rough = .35; cavity = .8 + reed * .2; } }
  }
  // the ring the ribbon runs through
  vec3 c0 = vec3(0., 1.11, 0.); float m = dot(c0 - o, d);
  if (length(o + d * m - c0) < .2) {
    float s = m - .2;
    for (int i = 0; i < 18; i++) { vec3 z = o + d * s - c0; float f = length(vec2(length(z.xy) - .125, z.z)) - .034; if (f < .0012) break; s += f; }
    vec3 z = o + d * s - c0; vec2 l = vec2(length(z.xy) - .125, z.z);
    if (length(l) - .034 < .004 && s < best) { best = s; q = z; n = normalize(vec3(z.xy / length(z.xy) * l.x, l.y)); rough = .15; cavity = 1.; }
  }
  if (best > 1e8) return vec4(0.);
  return vec4(shade(R * q, R * n, rd, rough, cavity), 1.);
}

void main(){
  float px = 2. * ${EXTENT} / uSize; vec4 sum = vec4(0.);
  vec2 p = (gl_FragCoord.xy / uSize - .5) * 2. * ${EXTENT};
  if (length(p) > 1.32) { outColor = vec4(0.); return; }
  sum += trace(p + px * vec2(-.125, -.375)); sum += trace(p + px * vec2(.375, -.125));
  sum += trace(p + px * vec2(.125, .375)); sum += trace(p + px * vec2(-.375, .125));
  sum *= .25; if (sum.a == 0.) { outColor = sum; return; }
  vec3 c = sum.rgb / sum.a; c = 1. - exp(-c * 1.75); c = pow(c, vec3(1. / 2.2));
  outColor = vec4(c * sum.a, sum.a);
}`;

export type Pose = { yaw: number; tilt: number; light: [number, number] };
export const REST: Pose = { yaw: -0.2, tilt: 0.05, light: [0, 0] };

export class Mint {
  private gl: WebGL2RenderingContext | null = null;
  private at: Record<string, WebGLUniformLocation | null> = {};
  private loaded: Faces | null = null;
  private gone = false;

  /** `onReady` runs when the metal can be drawn, and again if the browser had to take the graphics back. */
  constructor(private canvas: HTMLCanvasElement, private onReady: () => void) {
    this.setup();
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.gl = null; });
    canvas.addEventListener("webglcontextrestored", () => { if (!this.gone) this.setup(); });
  }

  private setup() {
    this.loaded = null;
    const gl = this.canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return void queueMicrotask(this.onReady); // falls back to the flat medal
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    // Let the graphics driver build the shader in the background: asking too early would freeze the page.
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    const wait = () => {
      if (this.gone) return;
      if (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return void setTimeout(wait, 30);
      if (gl.getProgramParameter(program, gl.LINK_STATUS)) this.start(gl, program);
      this.onReady();
    };
    setTimeout(wait, 0);
  }

  private start(gl: WebGL2RenderingContext, program: WebGLProgram) {
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const u of ["uSize", "uYaw", "uTilt", "uDull", "uLod", "uMetal", "uLight", "uFront", "uBack"]) this.at[u] = gl.getUniformLocation(program, u);
    for (const i of [0, 1]) {
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.uniform1i(this.at["uFront"]!, 0);
    gl.uniform1i(this.at["uBack"]!, 1);
    this.gl = gl;
  }

  render(strike: Strike, faces: Faces, pose: Pose) {
    const size = this.canvas.width;
    const gl = this.gl;
    if (!gl) {
      const out = this.canvas.getContext("2d");
      return out ? flat(out, size, strike, faces) : undefined;
    }
    if (this.loaded !== faces) {
      [faces.front, faces.back].forEach((face, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face);
        gl.generateMipmap(gl.TEXTURE_2D);
      });
      this.loaded = faces;
    }
    gl.viewport(0, 0, size, size);
    gl.uniform1f(this.at["uSize"]!, size);
    gl.uniform1f(this.at["uYaw"]!, pose.yaw);
    gl.uniform1f(this.at["uTilt"]!, pose.tilt);
    gl.uniform1f(this.at["uDull"]!, strike.won ? 0 : 1);
    gl.uniform1f(this.at["uLod"]!, Math.max(0, Math.log2((FACE * EXTENT) / size)));
    gl.uniform3fv(this.at["uMetal"]!, METAL[strike.medal]);
    gl.uniform2fv(this.at["uLight"]!, pose.light);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  free() {
    this.gone = true;
  }
}

/** No WebGL: the same face, tinted flat. */
function flat(c: CanvasRenderingContext2D, size: number, s: Strike, faces: Faces) {
  const r = size / 2 / EXTENT;
  const [red, green, blue] = METAL[s.medal].map((v) => Math.round(Math.sqrt(v) * 255));
  c.clearRect(0, 0, size, size);
  c.save();
  c.beginPath();
  c.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  c.clip();
  c.drawImage(faces.front, size / 2 - r, size / 2 - r, r * 2, r * 2);
  c.globalCompositeOperation = "multiply";
  c.fillStyle = `rgb(${red} ${green} ${blue})`;
  c.fillRect(0, 0, size, size);
  c.restore();
}
