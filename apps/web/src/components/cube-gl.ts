// The logo cube in WebGL: the same cube as the SVG logo (light top, two orange sides with two cream bands), turning
// slowly. Shading is a ramp of the logo's own colors, so at rest it looks like the flat logo. Loaded on demand by
// LogoCube; draws only while on the screen and the tab is visible; pixel ratio capped at 2.
export interface CubeHandle {
  /** Stops for good and frees the WebGL context. */
  stop: () => void
  /** Holds the cube still (true) or lets it turn again (false), keeping the context. */
  pause: (still: boolean) => void
}

const VS = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec2 aUv;
attribute float aSide;
uniform mat4 uModel;
uniform mat4 uProj;
varying vec3 vN;
varying vec2 vUv;
varying float vSide;
void main() {
  vN = mat3(uModel) * aNormal;
  vUv = aUv;
  vSide = aSide;
  gl_Position = uProj * uModel * vec4(aPos, 1.0);
}`

const FS = `
precision mediump float;
varying vec3 vN;
varying vec2 vUv;
varying float vSide;
uniform vec3 uLight;
vec3 ramp(float d) {
  vec3 c0 = vec3(0.698, 0.298, 0.047);
  vec3 c1 = vec3(0.780, 0.341, 0.059);
  vec3 c2 = vec3(0.941, 0.482, 0.122);
  vec3 c3 = vec3(1.000, 0.698, 0.369);
  if (d < 0.02) return mix(c0, c1, d / 0.02);
  if (d < 0.34) return mix(c1, c2, (d - 0.02) / 0.32);
  return mix(c2, c3, smoothstep(0.34, 0.86, d));
}
float band(float v, float a, float b) {
  return smoothstep(a - 0.006, a + 0.006, v) * (1.0 - smoothstep(b - 0.006, b + 0.006, v));
}
void main() {
  float d = max(dot(normalize(vN), uLight), 0.0);
  vec3 col = ramp(d);
  float stripe = vSide * max(band(vUv.y, 0.574, 0.746), band(vUv.y, 0.270, 0.443));
  vec3 cream = mix(vec3(0.945, 0.831, 0.733), vec3(1.0, 0.957, 0.910), smoothstep(0.0, 0.34, d));
  col = mix(col, cream, stripe);
  vec2 e = min(vUv, 1.0 - vUv);
  col *= mix(0.9, 1.0, smoothstep(0.0, 0.03, min(e.x, e.y)));
  gl_FragColor = vec4(col, 1.0);
}`

/** 6 faces x 4 corners: position, normal, uv, side (1 for the four upright faces, which carry the bands). */
function geometry() {
  const faces: [number[], number[], number[], number[], number][] = [
    // [normal, origin corner, u axis, v axis, side]
    [[0, 0, 1], [-1, -1, 1], [2, 0, 0], [0, 2, 0], 1],
    [[0, 0, -1], [1, -1, -1], [-2, 0, 0], [0, 2, 0], 1],
    [[1, 0, 0], [1, -1, 1], [0, 0, -2], [0, 2, 0], 1],
    [[-1, 0, 0], [-1, -1, -1], [0, 0, 2], [0, 2, 0], 1],
    [[0, 1, 0], [-1, 1, 1], [2, 0, 0], [0, 0, -2], 0],
    [[0, -1, 0], [-1, -1, -1], [2, 0, 0], [0, 0, 2], 0],
  ]
  const data: number[] = []
  const index: number[] = []
  faces.forEach(([n, o, u, v, side], f) => {
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      data.push(o[0]! + u[0]! * a + v[0]! * b, o[1]! + u[1]! * a + v[1]! * b, o[2]! + u[2]! * a + v[2]! * b, n[0]!, n[1]!, n[2]!, a, b, side)
    }
    const k = f * 4
    index.push(k, k + 1, k + 2, k, k + 2, k + 3)
  })
  return { data: new Float32Array(data), index: new Uint16Array(index) }
}

type M4 = Float32Array
const mul = (a: M4, b: M4): M4 => {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r]! * b[c * 4]! + a[4 + r]! * b[c * 4 + 1]! + a[8 + r]! * b[c * 4 + 2]! + a[12 + r]! * b[c * 4 + 3]!
  return o
}
const rotX = (t: number): M4 => new Float32Array([1, 0, 0, 0, 0, Math.cos(t), Math.sin(t), 0, 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 0, 1])
const rotY = (t: number): M4 => new Float32Array([Math.cos(t), 0, -Math.sin(t), 0, 0, 1, 0, 0, Math.sin(t), 0, Math.cos(t), 0, 0, 0, 0, 1])
const move = (x: number, y: number, z: number): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1])
function perspective(fov: number, aspect: number, near: number, far: number): M4 {
  const f = 1 / Math.tan(fov / 2)
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0])
}

function shader(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
}

const ISO_X = Math.atan(1 / Math.SQRT2)
const REV_MS = 16000

/**
 * Starts the cube on the canvas, sized to its box. Null when WebGL is not there (the still logo stays).
 * `onLost`: the GPU dropped the context (a phone often does after the tab was in the background); the cube stops and
 * the caller shows the still logo again.
 */
export function startCube(canvas: HTMLCanvasElement, box: HTMLElement, onLost?: () => void): CubeHandle | null {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' })
  if (!gl) return null
  const vs = shader(gl, gl.VERTEX_SHADER, VS)
  const fs = shader(gl, gl.FRAGMENT_SHADER, FS)
  if (!vs || !fs) return null
  const prog = gl.createProgram()!
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  const { data, index } = geometry()
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW)
  const stride = 9 * 4
  const attr = (name: string, size: number, offset: number) => {
    const at = gl.getAttribLocation(prog, name)
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset * 4)
  }
  attr('aPos', 3, 0)
  attr('aNormal', 3, 3)
  attr('aUv', 2, 6)
  attr('aSide', 1, 8)
  const uModel = gl.getUniformLocation(prog, 'uModel')
  const uProj = gl.getUniformLocation(prog, 'uProj')
  const light = [-0.5, 0.8, 0.6]
  const len = Math.hypot(...light)
  gl.uniform3f(gl.getUniformLocation(prog, 'uLight'), light[0]! / len, light[1]! / len, light[2]! / len)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.CULL_FACE)
  gl.clearColor(0, 0, 0, 0)

  let w = 0
  let h = 0
  const size = () => {
    const r = box.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    w = Math.max(1, Math.round(r.width * dpr))
    h = Math.max(1, Math.round(r.height * dpr))
    canvas.width = w
    canvas.height = h
    gl.viewport(0, 0, w, h)
  }
  size()

  // The pointer leans the cube a little toward it; the lean eases back when it leaves.
  const lean = { x: 0, y: 0, tx: 0, ty: 0 }
  const onMove = (e: PointerEvent) => {
    const r = box.getBoundingClientRect()
    lean.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1))
    lean.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1))
  }
  const onLeave = () => {
    lean.tx = 0
    lean.ty = 0
  }
  box.addEventListener('pointermove', onMove)
  box.addEventListener('pointerleave', onLeave)

  let frame = 0
  let visible = true
  let shown = true
  let paused = false
  let dead = false
  let spin = 0
  let last = 0
  const draw = (now: number) => {
    frame = 0
    const dt = last ? Math.min(64, now - last) : 16
    last = now
    spin += (dt / REV_MS) * Math.PI * 2
    lean.x += (lean.tx - lean.x) * 0.06
    lean.y += (lean.ty - lean.y) * 0.06
    const bob = Math.sin(now / 1400) * 0.06
    const model = mul(move(0, bob, -9.6), mul(rotX(ISO_X + lean.y * 0.12), rotY(Math.PI / 4 + spin + lean.x * 0.2)))
    gl.uniformMatrix4fv(uModel, false, model)
    gl.uniformMatrix4fv(uProj, false, perspective(0.42, w / h, 1, 30))
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0)
    loop()
  }
  const loop = () => {
    if (!frame && visible && shown && !paused && !dead) frame = requestAnimationFrame(draw)
  }
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(size)
  ro?.observe(box)
  const io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    if (visible) {
      last = 0
      loop()
    }
  })
  io.observe(box)
  const tab = () => {
    shown = !document.hidden
    if (shown) {
      last = 0
      loop()
    }
  }
  document.addEventListener('visibilitychange', tab)
  const release = () => {
    dead = true
    cancelAnimationFrame(frame)
    frame = 0
    ro?.disconnect()
    io.disconnect()
    document.removeEventListener('visibilitychange', tab)
    box.removeEventListener('pointermove', onMove)
    box.removeEventListener('pointerleave', onLeave)
    canvas.removeEventListener('webglcontextlost', lost)
  }
  const lost = () => {
    if (dead) return
    release()
    onLost?.()
  }
  canvas.addEventListener('webglcontextlost', lost)
  loop()
  return {
    stop() {
      if (dead) return
      release()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
    pause(still) {
      paused = still
      if (still) {
        cancelAnimationFrame(frame)
        frame = 0
      } else {
        last = 0
        loop()
      }
    },
  }
}
