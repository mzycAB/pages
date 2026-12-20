// FRPHI 网页端 — 异象 effects 的 WebGL GLSL 渲染器（Phira 10 预设）
// 片段着色器按 Phira / Android PezEffectRenderer 的数学语义重写：grayscale / chromatic / pixel / vignette /
// noise / fisheye / shockwave / glitch / radialBlur / circleBlur；多个效果按顺序 ping-pong 串起来。
// 不支持 WebGL2 或着色器编译失败时返回 false，由调用方回退 Canvas 2D 近似实现。
const VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_res;
uniform float u_time;
in vec2 v_uv;
out vec4 outColor;
vec4 base() { return texture(u_tex, v_uv); }
// 统一用「左上角为原点」的坐标做数学（对齐 Android Canvas 坐标系）
vec2 P() { return vec2(v_uv.x, 1.0 - v_uv.y); }
vec4 S(vec2 p) { return texture(u_tex, vec2(p.x, 1.0 - p.y)); }
float hash1(float x) { return fract(sin(x * 543.2543) * 3525.46); }
`;

const FRAGS = {
  // 灰度
  grayscale: HEAD + `
uniform float u_factor;
void main() {
  vec4 c = base();
  float f = clamp(u_factor, 0.0, 1.0);
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  outColor = vec4(mix(c.rgb, vec3(l), f), c.a);
}`,

  // 色散（红蓝左右分离）
  chromatic: HEAD + `
uniform float u_power;
void main() {
  vec2 p = P();
  float off = u_power * 0.5;
  vec4 c0 = base();
  float r = S(vec2(p.x - off, p.y)).r;
  float g = c0.g;
  float b = S(vec2(p.x + off, p.y)).b;
  outColor = vec4(r, g, b, c0.a);
}`,

  // 像素化
  pixel: HEAD + `
uniform float u_size;
void main() {
  vec2 p = P();
  float block = max(1.0, floor(max(1.0, u_size) * u_res.y / 900.0));
  vec2 pix = p * u_res;
  vec2 cell = floor(pix / block);
  vec2 pp = (cell + 0.5) * block / u_res;
  outColor = S(pp);
}`,

  // 暗角
  vignette: HEAD + `
uniform float u_radius;
uniform float u_extend;
uniform vec4 u_color;
void main() {
  vec4 c = base();
  float inner = clamp((1.0 - u_extend * 0.5) * (1.0 - u_radius / 40.0), 0.1, 0.9);
  float asp = u_res.x / max(1.0, u_res.y);
  vec2 q = (P() - vec2(0.5)) * vec2(asp, 1.0);
  float d = length(q) / (length(vec2(asp, 1.0)) * 0.55);
  float t = smoothstep(inner, 1.0, d);
  vec3 rgb = mix(c.rgb, u_color.rgb, clamp(u_color.a, 0.0, 1.0) * t);
  outColor = vec4(rgb, c.a);
}`,

  // 噪波位移
  noise: HEAD + `
uniform float u_seed;
uniform float u_power;
void main() {
  vec2 p = P();
  float r1 = fract(sin((p.x * 12.9898 + p.y * 78.233 + u_seed)) * 43758.5453);
  float r2 = fract(sin((p.x * -148.998 + p.y * -65.233 + u_seed)) * 43758.5453);
  outColor = S(p + (vec2(r1, r2) - 0.5) * u_power);
}`,

  // 鱼眼
  fisheye: HEAD + `
uniform float u_power;
void main() {
  vec2 p = P();
  float aspect = u_res.x / u_res.y;
  float mx = 0.5;
  float my = 0.5 / aspect;
  float newPower = (2.0 * 3.14159265 / (2.0 * sqrt(mx * mx + my * my))) * u_power;
  float bind = newPower > 0.0 ? sqrt(mx * mx + my * my) : (aspect < 1.0 ? mx : my);
  float px = p.x, py = p.y * u_res.y / u_res.x;
  float dx = px - mx, dy = py - my;
  float r = sqrt(dx * dx + dy * dy);
  float nu = p.x, nv = p.y;
  if (r > 1e-6 && bind > 1e-6 && abs(newPower) > 1e-6) {
    float nx = p.x, ny = p.y;
    if (newPower > 0.0) {
      float t = tan(clamp(r * newPower, -1.5, 1.5));
      float denom = tan(clamp(bind * newPower, -1.5, 1.5));
      if (abs(denom) > 1e-6) { nx = mx + dx / r * t * bind / denom; ny = my + dy / r * t * bind / denom; }
    } else {
      float t = atan(r * -newPower * 10.0);
      float denom = atan(-newPower * bind * 10.0);
      if (abs(denom) > 1e-6) { nx = mx + dx / r * t * bind / denom; ny = my + dy / r * t * bind / denom; }
    }
    nu = nx; nv = ny * aspect;
  }
  outColor = S(vec2(nu, nv));
}`,

  // 冲击波
  shockwave: HEAD + `
uniform float u_progress;
uniform float u_centerX;
uniform float u_centerY;
uniform float u_width;
uniform float u_distortion;
uniform float u_expand;
void main() {
  vec2 p = P();
  float aspect = u_res.y / u_res.x;
  float cx = u_centerX;
  float cy = (u_centerY - 0.5) * aspect + 0.5;
  float tx = p.x;
  float ty = (p.y - 0.5) * aspect + 0.5;
  float dx = tx - cx, dy = ty - cy;
  float dist = sqrt(dx * dx + dy * dy);
  if (u_progress - u_width <= dist && dist <= u_progress + u_width && dist > 1e-5) {
    float diff = dist - u_progress;
    float scaleDiff = 1.0 - pow(abs(diff * u_expand), u_distortion);
    float dt = diff * scaleDiff;
    float denom = u_progress * dist * 40.0;
    if (abs(denom) > 1e-6) { tx += dx / dist * dt / denom; ty += dy / dist * dt / denom; }
  }
  outColor = S(vec2(tx, (ty - 0.5) / aspect + 0.5));
}`,

  // 故障条带
  glitch: HEAD + `
uniform float u_power;
uniform float u_rate;
uniform float u_speed;
uniform float u_blockCount;
void main() {
  vec2 p = P();
  float time = u_time;
  float blocks = clamp(floor(u_blockCount), 4.0, 48.0);
  float enable = hash1(floor(time * u_speed)) < u_rate ? 1.0 : 0.0;
  float band = floor(p.y * blocks);
  float off = (hash1(band / blocks + time) - 0.5) * u_power * enable;
  outColor = S(vec2(p.x + off, p.y));
}`,

  // 径向模糊
  radialBlur: HEAD + `
uniform float u_centerX;
uniform float u_centerY;
uniform float u_power;
uniform float u_sampleCount;
void main() {
  vec2 p = P();
  vec2 c = vec2(u_centerX, u_centerY);
  int n = int(clamp(u_sampleCount, 1.0, 12.0));
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 12; i++) {
    if (i >= n) break;
    float s = clamp(1.0 - u_power * float(i), 0.05, 2.0);
    acc += S(c + (p - c) / s);
  }
  outColor = acc / float(n);
}`,

  // 圆形模糊（低采样盒式 + 双线性近似高斯）
  circleBlur: HEAD + `
uniform float u_size;
void main() {
  vec2 p = P();
  float size = clamp(u_size, 1.0, 60.0);
  vec2 stepUv = vec2(size / u_res.x, size / u_res.y);
  vec4 acc = vec4(0.0);
  int n = 0;
  for (int y = -4; y <= 4; y++) {
    for (int x = -4; x <= 4; x++) {
      vec2 off = vec2(float(x), float(y)) / 4.0 * stepUv;
      acc += S(p + off); n++;
    }
  }
  outColor = acc / float(n);
}`,
};

const COPY_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
in vec2 v_uv;
out vec4 outColor;
void main() { outColor = texture(u_tex, v_uv); }`;

export function glfxSupported() {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2'));
  } catch (_) { return false; }
}

export class GlFx {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.gl = null;
    this.ok = false;
    this.progs = new Map();
    this.failed = new Set();
    this.w = 0; this.h = 0;
    this.tex = [null, null]; this.fbo = [null, null];
    this._init();
  }

  _init() {
    try {
      const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
      if (!gl) return;
      this.gl = gl;
      this.vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      this.copyProg = this._link(VERT, COPY_FRAG);
      if (!this.copyProg) return;
      for (let i = 0; i < 2; i++) {
        this.tex[i] = this._mkTex(); this.fbo[i] = gl.createFramebuffer();
      }
      this.ok = true;
    } catch (_) { this.ok = false; }
  }
  _mkTex() {
    const gl = this.gl; const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }
  _compile(type, src) {
    const gl = this.gl; const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
    return s;
  }
  _link(vsrc, fsrc) {
    const gl = this.gl; const v = this._compile(gl.VERTEX_SHADER, vsrc), f = this._compile(gl.FRAGMENT_SHADER, fsrc);
    if (!v || !f) { if (v) gl.deleteShader(v); if (f) gl.deleteShader(f); return null; }
    const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f);
    gl.bindAttribLocation(p, 0, 'a_pos'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { gl.deleteProgram(p); return null; }
    gl.deleteShader(v); gl.deleteShader(f);
    const locs = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); if (info) locs[info.name] = gl.getUniformLocation(p, info.name); }
    return { p, locs };
  }
  _prog(name) {
    if (this.progs.has(name)) return this.progs.get(name);
    if (this.failed.has(name)) return null;
    const src = FRAGS[name];
    if (!src) { this.failed.add(name); return null; }
    const prog = this._link(VERT, src);
    if (!prog) { this.failed.add(name); return null; }
    this.progs.set(name, prog); return prog;
  }
  _ensureSize(w, h) {
    if (this.w === w && this.h === h) return;
    const gl = this.gl; this.canvas.width = w; this.canvas.height = h; this.w = w; this.h = h;
    for (let i = 0; i < 2; i++) {
      gl.bindTexture(gl.TEXTURE_2D, this.tex[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[i]);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex[i], 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  _draw(prog, tex, time, vars, w, h) {
    const gl = this.gl; gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (prog.locs.u_tex) gl.uniform1i(prog.locs.u_tex, 0);
    if (prog.locs.u_res) gl.uniform2f(prog.locs.u_res, w, h);
    if (prog.locs.u_time) gl.uniform1f(prog.locs.u_time, time);
    for (const [k, v] of Object.entries(vars || {})) {
      const loc = prog.locs['u_' + k]; if (!loc) continue;
      if (Array.isArray(v)) {
        if (v.length === 4) gl.uniform4f(loc, +v[0], +v[1], +v[2], +v[3]);
        else if (v.length === 3) gl.uniform3f(loc, +v[0], +v[1], +v[2]);
        else if (v.length === 2) gl.uniform2f(loc, +v[0], +v[1]);
      } else if (typeof v === 'number' && Number.isFinite(v)) gl.uniform1f(loc, v);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /**
   * 把 srcCanvas 依次经过 passes 渲染到最后一张纹理并拷贝到本对象 canvas。
   * passes: [{ name, time (秒), vars: {power: 0.01, color:[r,g,b,a], ...} }]
   * 返回 true = GL 路径成功；false = 不可用（调用方回退 Canvas2D）。
   */
  apply(srcCanvas, passes) {
    if (!this.ok) return false;
    const gl = this.gl; const w = srcCanvas.width, h = srcCanvas.height;
    if (!w || !h || !passes || !passes.length) return false;
    try {
      this._ensureSize(w, h);
      // 上传源画面到 tex[0]（翻转 Y 使 v=0 对应画面底部）
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[0]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      let cur = 0, drawn = 0;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      for (const pass of passes) {
        const prog = this._prog(pass.name); if (!prog) continue;
        const dst = 1 - cur; const fbo = this.fbo[dst];
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex[dst], 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
        gl.viewport(0, 0, w, h);
        this._draw(prog, this.tex[cur], +pass.time || 0, pass.vars, w, h);
        cur = dst; drawn++;
      }
      if (!drawn) return false;
      // 拷贝到默认帧缓冲
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      this._draw(this.copyProg, this.tex[cur], 0, {}, w, h);
      gl.finish();
      return true;
    } catch (_) { return false; }
  }
}
