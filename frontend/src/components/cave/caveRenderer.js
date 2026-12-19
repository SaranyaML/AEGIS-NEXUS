/**
 * WebGL 1 renderer for the ice-cave background — the Alpha Project depth-parallax shader,
 * extended to cross-fade between two frames (A → B) so route changes and drift are seamless.
 * Each slot has its own colour + depth texture; textures upload only when a slot's frame changes.
 */
const VERT = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
uniform sampler2D uColorA;
uniform sampler2D uDepthA;
uniform sampler2D uColorB;
uniform sampler2D uDepthB;
uniform float uMix;
uniform vec2 uPointer;
uniform vec2 uStrength;
uniform vec2 uCoverScale;
uniform float uZoom;
varying vec2 vUv;
vec4 sampleFrame(sampler2D color, sampler2D depthTex, vec2 uv) {
  float depth = texture2D(depthTex, uv).r;
  vec2 displaced = uv + uPointer * uStrength * (depth - 0.5) * 2.0;
  displaced = clamp(displaced, vec2(0.008), vec2(0.992));
  return texture2D(color, displaced);
}
void main() {
  vec2 uv = (vUv - 0.5) * uCoverScale / uZoom + 0.5;
  vec4 a = sampleFrame(uColorA, uDepthA, uv);
  vec4 b = sampleFrame(uColorB, uDepthB, uv);
  gl_FragColor = mix(a, b, uMix);
}`;

export class CaveRenderer {
  constructor(canvas, { maxDpr = 1.5 } = {}) {
    this.canvas = canvas;
    this.maxDpr = maxDpr;
    this.slots = [
      { frame: -1, color: null, depth: null },
      { frame: -1, color: null, depth: null },
    ];
    this.gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!this.gl) return;
    this.init();
  }

  get ok() {
    return !!this.gl && !this.gl.isContextLost();
  }

  init() {
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    this.vs = compile(gl.VERTEX_SHADER, VERT);
    this.fs = compile(gl.FRAGMENT_SHADER, FRAG);
    this.program = gl.createProgram();
    gl.attachShader(this.program, this.vs);
    gl.attachShader(this.program, this.fs);
    gl.linkProgram(this.program);
    gl.useProgram(this.program);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.program, 'aPosition');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const u = (n) => gl.getUniformLocation(this.program, n);
    this.u = {
      colorA: u('uColorA'), depthA: u('uDepthA'), colorB: u('uColorB'), depthB: u('uDepthB'),
      mix: u('uMix'), pointer: u('uPointer'), strength: u('uStrength'), cover: u('uCoverScale'), zoom: u('uZoom'),
    };
    gl.uniform1i(this.u.colorA, 0);
    gl.uniform1i(this.u.depthA, 1);
    gl.uniform1i(this.u.colorB, 2);
    gl.uniform1i(this.u.depthB, 3);
    gl.uniform2f(this.u.strength, 0.0144, 0.0108); // Alpha DEPTH_STRENGTH
    this.slots.forEach((s) => {
      s.frame = -1;
      s.color = this.texture();
      s.depth = this.texture();
    });
  }

  texture() {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([6, 17, 32, 255]));
    return t;
  }

  /** Put a loaded frame ({index, color, depth}) into slot 0 (A) or 1 (B). */
  setSlot(slotIndex, frame) {
    const gl = this.gl;
    const slot = this.slots[slotIndex];
    if (!this.ok || !frame || slot.frame === frame.index) return;
    gl.bindTexture(gl.TEXTURE_2D, slot.color);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame.color);
    gl.bindTexture(gl.TEXTURE_2D, slot.depth);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame.depth);
    slot.frame = frame.index;
  }

  slotFrame(i) {
    return this.slots[i].frame;
  }

  draw({ mix = 0, pointer = [0, 0], zoom = 1 }) {
    const gl = this.gl;
    if (!this.ok) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    const w = Math.round(this.canvas.clientWidth * dpr);
    const h = Math.round(this.canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    const view = w / h;
    const image = 1920 / 1080;
    if (view > image) gl.uniform2f(this.u.cover, 1, image / view);
    else gl.uniform2f(this.u.cover, view / image, 1);
    gl.uniform1f(this.u.mix, mix);
    gl.uniform2f(this.u.pointer, pointer[0], pointer[1]);
    gl.uniform1f(this.u.zoom, zoom);
    [this.slots[0].color, this.slots[0].depth, this.slots[1].color, this.slots[1].depth].forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (!gl.isContextLost()) {
      this.slots.forEach((s) => {
        gl.deleteTexture(s.color);
        gl.deleteTexture(s.depth);
      });
      gl.deleteBuffer(this.buffer);
      gl.deleteProgram(this.program);
      gl.deleteShader(this.vs);
      gl.deleteShader(this.fs);
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
