// Analema: the hero maquette (true-colour, physically based) and the four cyanotype prints of the work section.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, DirectionalLight, HemisphereLight, AmbientLight, Group, Mesh,
  BoxGeometry, CylinderGeometry, PlaneGeometry, ExtrudeGeometry, Shape, Path,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshLambertMaterial, ShadowMaterial,
  PMREMGenerator, NeutralToneMapping, NoToneMapping, SRGBColorSpace, PCFShadowMap,
  WebGLRenderTarget, ShaderMaterial, OrthographicCamera, CanvasTexture, MeshBasicMaterial,
} from 'three'
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js'

const DEG = Math.PI / 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

/** Sun for a given hour in Recife (8° S): compass azimuth and altitude in degrees, plus the day fraction. */
export function sunAt(hour) {
  const f = clamp((hour - 6) / 12, 0, 1)
  const alt = 8 + 70 * Math.sin(Math.PI * f)
  const az = (((90 - f * 180) % 360) + 360) % 360
  return { f, alt, az }
}

/** Direction (unit vector) the scene's sun shines from, for a day fraction and an extra yaw. */
function sunDir(f, alt, extraYaw = 0) {
  const psi = -0.95 + 1.0 * f + extraYaw
  const a = alt * DEG
  return [Math.sin(psi) * Math.cos(a), Math.sin(a), Math.cos(psi) * Math.cos(a)]
}

/** A box; with `r` its edges get a small bevel that catches the light, like a cut plaster block. */
function box(w, h, d, mat, x, y, z, r = 0) {
  let geo
  if (r) {
    const s = new Shape(), a = w / 2 - r, b = d / 2 - r, c = Math.min(r, a, b)
    s.moveTo(-a + c, -b); s.lineTo(a - c, -b); s.quadraticCurveTo(a, -b, a, -b + c); s.lineTo(a, b - c); s.quadraticCurveTo(a, b, a - c, b)
    s.lineTo(-a + c, b); s.quadraticCurveTo(-a, b, -a, b - c); s.lineTo(-a, -b + c); s.quadraticCurveTo(-a, -b, -a + c, -b)
    geo = new ExtrudeGeometry(s, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2, curveSegments: 2 })
    geo.rotateX(-Math.PI / 2)
    geo.center()
  } else geo = new BoxGeometry(w, h, d)
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  return m
}

/** Extrudes a 2D shape (x, z-plan) upward by `h`, edges softly bevelled. */
function extrudeUp(shape, h, mat, r = 0.012) {
  const g = new ExtrudeGeometry(shape, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2, curveSegments: 48 })
  g.rotateX(-Math.PI / 2)
  g.translate(0, r, 0)
  const m = new Mesh(g, mat)
  m.castShadow = m.receiveShadow = true
  return m
}

function shadowRig(light, size, ext) {
  light.castShadow = true
  light.shadow.mapSize.set(size, size)
  const c = light.shadow.camera
  c.left = c.bottom = -ext
  c.right = c.top = ext
  c.near = 0.5
  c.far = 50
  light.shadow.bias = -0.0004
  light.shadow.normalBias = 0.03
}

/** Soft contact shadow: a blurred dark rectangle or disc laid on a surface, where light cannot reach. */
const softCache = {}
function soft(round, w, d, x, y, z, opacity) {
  let t = softCache[round]
  if (!t) {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')
    g.shadowColor = '#000'
    g.shadowBlur = 26
    g.shadowOffsetX = 400
    g.fillStyle = '#000'
    if (round) { g.beginPath(); g.arc(64 - 400, 64, 34, 0, Math.PI * 2); g.fill() } else g.fillRect(30 - 400, 30, 68, 68)
    t = softCache[round] = new CanvasTexture(c)
  }
  const k = round ? 68 / 128 : 68 / 128
  const m = new Mesh(new PlaneGeometry(w / k, d / k), new MeshBasicMaterial({ map: t, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }))
  m.rotation.x = -Math.PI / 2
  m.position.set(x, y, z)
  m.renderOrder = 1
  return m
}

/* ------------------------------------------------------------------ hero */

function buildPavilion(env) {
  const g = new Group()
  const plaster = new MeshStandardMaterial({ color: '#efebe4', roughness: 0.92, metalness: 0 })
  const plasterCool = new MeshStandardMaterial({ color: '#dcdcd8', roughness: 0.95, metalness: 0 })
  const bronze = new MeshStandardMaterial({ color: '#c89a62', roughness: 0.28, metalness: 1, envMap: env, envMapIntensity: 1.25 })
  const water = new MeshPhysicalMaterial({ color: '#081a30', roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMap: env, envMapIntensity: 1.3 })

  // Plinth and two steps.
  g.add(box(8, 0.24, 5.2, plasterCool, 0, -0.12, 0, 0.016))
  g.add(box(1.5, 0.16, 0.34, plasterCool, 0.9, -0.16, 2.77, 0.012))
  g.add(box(1.5, 0.08, 0.34, plasterCool, 0.9, -0.2, 3.11, 0.01))

  // Reflecting pool set into the plinth.
  const pool = new Mesh(new BoxGeometry(2.5, 0.012, 1.25), water)
  pool.position.set(-1.75, 0.006, 1.55)
  pool.receiveShadow = true
  g.add(pool)

  // Pavilion roof: a thin slab with an oculus and a long slot.
  const px = 0.95, pz = -0.35
  const roof = new Shape()
  roof.moveTo(-1.95, -1.5); roof.lineTo(1.95, -1.5); roof.lineTo(1.95, 1.5); roof.lineTo(-1.95, 1.5); roof.lineTo(-1.95, -1.5)
  const oc = new Path(); oc.absarc(0.45, 0.25, 0.4, 0, Math.PI * 2, true); roof.holes.push(oc)
  const slot = new Path(); slot.moveTo(-1.55, -0.95); slot.lineTo(-1.55, -0.83); slot.lineTo(-0.25, -0.83); slot.lineTo(-0.25, -0.95); slot.lineTo(-1.55, -0.95); roof.holes.push(slot)
  const slab = extrudeUp(roof, 0.12, plaster)
  slab.position.set(px, 1.5, pz)
  g.add(slab)
  for (const [cx, cz] of [[-1.7, -1.25], [1.7, -1.25], [-1.7, 1.25], [1.7, 1.25]]) {
    const col = new Mesh(new CylinderGeometry(0.036, 0.036, 1.5, 20), plaster)
    col.position.set(px + cx, 0.75, pz + cz)
    col.castShadow = col.receiveShadow = true
    g.add(col)
  }
  g.add(box(1.7, 0.38, 0.42, plaster, px - 0.35, 0.19, pz - 0.9, 0.014))

  // Back wall.
  g.add(box(5.4, 1.2, 0.14, plaster, 0.75, 0.6, -2.35, 0.014))

  // Contact shadows: under the plinth, the wall, the bench and the drum.
  g.add(soft(false, 8.1, 5.3, 0, -0.236, 0.05, 0.55))
  g.add(soft(false, 5.5, 0.34, 0.75, 0.002, -2.3, 0.32))
  g.add(soft(false, 1.8, 0.55, px - 0.35, 0.002, pz - 0.9, 0.3))
  g.add(soft(true, 2.1, 2.1, -2.55, 0.002, -0.95, 0.26))

  // Open drum: a curved wall with a wide opening.
  const r1 = 1.02, r0 = 0.9, gap = 0.75
  const drum = new Shape()
  drum.moveTo(Math.cos(gap) * r1, Math.sin(gap) * r1)
  drum.absarc(0, 0, r1, gap, Math.PI * 2 - gap, false)
  drum.lineTo(Math.cos(-gap) * r0, Math.sin(-gap) * r0)
  drum.absarc(0, 0, r0, Math.PI * 2 - gap, gap, true)
  drum.lineTo(Math.cos(gap) * r1, Math.sin(gap) * r1)
  const drumMesh = extrudeUp(drum, 2.05, plaster)
  drumMesh.position.set(-2.55, 0, -0.95)
  drumMesh.rotation.y = -0.55
  g.add(drumMesh)

  // Bronze sundial: dial and gnomon.
  const dial = new Mesh(new CylinderGeometry(0.5, 0.5, 0.03, 64), bronze)
  dial.position.set(2.85, 0.015, 1.45)
  dial.castShadow = dial.receiveShadow = true
  g.add(dial)
  const tri = new Shape(); tri.moveTo(0, 0); tri.lineTo(0.78, 0); tri.lineTo(0, 0.95); tri.lineTo(0, 0)
  const gn = new Mesh(new ExtrudeGeometry(tri, { depth: 0.035, bevelEnabled: false }), bronze)
  gn.position.set(2.85 - 0.39, 0.03, 1.45 - 0.0175)
  gn.castShadow = true
  g.add(gn)
  return g
}

export function createHero(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.setClearColor(0x000000, 0)

  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const env = pmrem.fromScene(room, 0.04).texture
  scene.environment = env
  scene.environmentIntensity = 0.22
  room.dispose()
  pmrem.dispose()

  // Warm sun, blue sky fill: shadows go blue the way they do outdoors.
  scene.add(new HemisphereLight('#9fbde6', '#1a2c48', 0.48))
  const sun = new DirectionalLight('#fff0dc', 4.2)
  shadowRig(sun, window.innerWidth < 700 ? 1024 : 2048, 8.5)
  sun.shadow.radius = 5
  sun.shadow.blurSamples = 16
  scene.add(sun, sun.target)

  const model = buildPavilion(env)
  scene.add(model)
  const ground = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ color: '#020d1f', opacity: 0.5 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.24
  ground.receiveShadow = true
  scene.add(ground)

  const camera = new PerspectiveCamera(24, 1, 0.5, 160)
  const target = [0.15, 0.45, 0.1]
  let w = 1, h = 1, dist = 18, wide = true

  /** band: optional { top, bottom } fractions of the canvas height left free by the text (portrait only). */
  function resize(band) {
    const r = canvas.getBoundingClientRect()
    w = Math.max(1, Math.round(r.width))
    h = Math.max(1, Math.round(r.height))
    renderer.setSize(w, h, false)
    const aspect = w / h
    camera.aspect = aspect
    wide = aspect >= 1.05
    const R = 4.7
    const tv = Math.tan((camera.fov * DEG) / 2)
    const th = tv * aspect
    if (wide) {
      const k = clamp((aspect - 1.5) * 0.09, 0, 0.06)
      const fillH = 0.62 + clamp((aspect - 1.4) / 0.3, 0, 1) * 0.08
      const fillV = 0.86 - k - clamp((1.6 - aspect) / 0.2, 0, 1) * 0.09
      dist = Math.max(R / (fillH * th), R / (fillV * tv))
      camera.setViewOffset(w, h, -w * (0.2 + k), h * 0.06, w, h)
    } else {
      // Fit the model into the free band between the header and the title.
      const b = band && band.bottom - band.top > 0.12 ? band : { top: 0.1, bottom: 0.58 }
      const fill = clamp((b.bottom - b.top) * 1.75, 0.3, 0.62)
      dist = Math.max(R / (0.86 * th), R / (fill * tv))
      camera.setViewOffset(w, h, 0, h * (0.485 - (b.top + b.bottom) / 2), w, h)
    }
    camera.updateProjectionMatrix()
  }

  /** state: { hour, yaw, pitch, sunYaw } */
  function render(state) {
    const s = sunAt(state.hour)
    const d = sunDir(s.f, s.alt, state.sunYaw || 0)
    sun.position.set(target[0] + d[0] * 14, target[1] + d[1] * 14, target[2] + d[2] * 14)
    sun.target.position.set(target[0], 0, target[2])
    const low = clamp((s.alt - 8) / 50, 0, 1)
    sun.color.setRGB(1, 0.86 + 0.1 * low, 0.72 + 0.2 * low, SRGBColorSpace)
    sun.intensity = 3.4 + 1.6 * low
    const yaw = state.yaw, pitch = state.pitch
    camera.position.set(
      target[0] + Math.sin(yaw) * Math.cos(pitch) * dist,
      target[1] + Math.sin(pitch) * dist,
      target[2] + Math.cos(yaw) * Math.cos(pitch) * dist,
    )
    camera.lookAt(target[0], target[1], target[2])
    renderer.render(scene, camera)
    return s
  }

  resize()
  return { resize, render, get wide() { return wide } }
}

/* ------------------------------------------------------------------ prints */

// Each project is lit in plain white light, then printed: luminance is mapped onto the cyanotype ramp
// (Prussian blue where the paper saw no light, paper white where the sun hit the model).
function buildProject(i, white) {
  const g = new Group()
  let cam
  if (i === 0) {
    // Deep courtyard house: four wings of different heights around a square court.
    g.add(box(6.4, 0.14, 6.4, white, 0, -0.07, 0))
    g.add(box(4.4, 1.0, 1.4, white, 0, 0.5, -1.5))
    g.add(box(4.4, 0.7, 1.4, white, 0, 0.35, 1.5))
    g.add(box(1.4, 1.0, 1.7, white, -1.5, 0.5, 0))
    g.add(box(1.4, 1.55, 1.7, white, 1.5, 0.775, 0))
    g.add(box(1.2, 0.06, 0.5, white, 0.1, 1.03, -0.55))
    cam = { yaw: 0.62, pitch: 36, R: 3.7, ty: 0.2, sun: { f: 0.35, alt: 52, yaw: -0.95 } }
  } else if (i === 1) {
    // Salt chapel: a mono-pitch nave cut through by one slit, and a free-standing wall.
    g.add(box(5.6, 0.14, 5.6, white, 0, -0.07, 0))
    const prof = new Shape(); prof.moveTo(-0.95, 0); prof.lineTo(0.95, 0); prof.lineTo(0.95, 2.05); prof.lineTo(-0.95, 3.05); prof.lineTo(-0.95, 0)
    for (const [z0, len] of [[-1.7, 2.1], [0.48, 1.25]]) {
      const m = new Mesh(new ExtrudeGeometry(prof, { depth: len, bevelEnabled: false }), white)
      m.position.set(-0.3, 0, z0)
      m.castShadow = m.receiveShadow = true
      g.add(m)
    }
    g.add(box(0.14, 3.5, 1.0, white, 1.35, 1.75, 1.25))
    g.add(box(0.9, 0.1, 0.9, white, -0.3, 0.05, 2.45))
    cam = { yaw: -0.72, pitch: 15, R: 3.3, ty: 1.35, sun: { f: 0.3, alt: 32, yaw: -1.25 } }
  } else if (i === 2) {
    // Hillside library: four reading rooms stepping down, each with a roof light.
    g.add(box(5.6, 0.14, 6.2, white, 0, -0.07, 0))
    for (let k = 0; k < 4; k++) {
      const top = 2.3 - k * 0.55
      const z = -1.95 + k * 1.3
      g.add(box(3.6, top, 1.3, white, 0, top / 2, z))
      g.add(box(3.0, 0.22, 0.2, white, 0, top + 0.11, z - 0.48))
    }
    cam = { yaw: 1.0, pitch: 21, R: 3.6, ty: 0.9, sun: { f: 0.45, alt: 40, yaw: 2.6 } }
  } else {
    // Fresta shop: a cut-away room with a long opening in the ceiling.
    g.add(box(5.2, 0.12, 2.8, white, 0, -0.06, 0))
    g.add(box(5.2, 1.7, 0.12, white, 0, 0.85, -1.34))
    g.add(box(0.12, 1.7, 2.8, white, -2.54, 0.85, 0))
    g.add(box(5.2, 0.1, 1.08, white, 0, 1.75, -0.86))
    g.add(box(5.2, 0.1, 1.42, white, 0, 1.75, 0.69))
    g.add(box(2.1, 0.46, 0.62, white, -0.5, 0.23, 0.35))
    for (const [x, hh] of [[1.25, 0.62], [1.95, 0.42], [-1.95, 0.52]]) g.add(box(0.46, hh, 0.46, white, x, hh / 2, -0.6))
    for (const [x, y, z, r, hh] of [[1.25, 0.62, -0.6, 0.1, 0.32], [1.95, 0.42, -0.6, 0.13, 0.22], [-0.9, 0.46, 0.35, 0.09, 0.26], [-0.2, 0.46, 0.4, 0.12, 0.18]]) {
      const v = new Mesh(new CylinderGeometry(r * 0.8, r, hh, 28), white)
      v.position.set(x, y + hh / 2, z)
      v.castShadow = v.receiveShadow = true
      g.add(v)
    }
    cam = { yaw: 0.36, pitch: 17, R: 2.9, ty: 0.7, sun: { f: 0.5, alt: 70, yaw: 3.3 } }
  }
  return { group: g, cam }
}

const PRINT_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const PRINT_FRAG = `
uniform sampler2D tMap; uniform vec3 cDeep; uniform vec3 cMid; uniform vec3 cPaper; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = texture2D(tMap, vUv).rgb;
  float l = pow(clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0), 0.4545);
  vec2 q = vUv - 0.5;
  l *= 1.0 - 0.28 * dot(q, q);
  l += (hash(gl_FragCoord.xy) - 0.5) * 0.035;
  l = smoothstep(0.06, 0.94, l);
  vec3 col = l < 0.55 ? mix(cDeep, cMid, l / 0.55) : mix(cMid, cPaper, (l - 0.55) / 0.45);
  gl_FragColor = vec4(col, 1.0);
}`

export function createPrints(canvases) {
  const glCanvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({ canvas: glCanvas, antialias: false, powerPreference: 'low-power' })
  renderer.setPixelRatio(1)
  renderer.toneMapping = NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const white = new MeshLambertMaterial({ color: '#ffffff' })
  const groundMat = new MeshLambertMaterial({ color: '#4a4a4a' })
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const target = new WebGLRenderTarget(4, 4, { samples: 4 })
  const tone = new ShaderMaterial({
    vertexShader: PRINT_VERT,
    fragmentShader: PRINT_FRAG,
    uniforms: { tMap: { value: target.texture }, cDeep: { value: new Color(0x0b2a52) }, cMid: { value: new Color(0x3d6c9f) }, cPaper: { value: new Color(0xeef1ee) } },
    depthTest: false,
    depthWrite: false,
  })
  // Colours here are already display values: no conversion on the way out.
  for (const k of ['cDeep', 'cMid', 'cPaper']) tone.uniforms[k].value.convertLinearToSRGB()
  const quadScene = new Scene()
  quadScene.add(new Mesh(new PlaneGeometry(2, 2), tone))
  const quadCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const items = canvases.map((canvas, i) => {
    const scene = new Scene()
    scene.background = new Color(0x1c1c1c)
    scene.add(new AmbientLight('#ffffff', 0.5))
    const sun = new DirectionalLight('#ffffff', 2.4)
    shadowRig(sun, 1024, 6)
    sun.shadow.radius = 3
    sun.shadow.blurSamples = 12
    sun.shadow.normalBias = 0
    sun.shadow.bias = -0.0006
    scene.add(sun, sun.target)
    const { group, cam } = buildProject(i, white)
    scene.add(group)
    const ground = new Mesh(new PlaneGeometry(60, 60), groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.14
    ground.receiveShadow = true
    scene.add(ground)
    const camera = new PerspectiveCamera(26, 1, 0.5, 80)
    return { canvas, ctx: canvas.getContext('2d'), scene, sun, camera, cam, lit: 0 }
  })

  function draw(it) {
    const r = it.canvas.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return
    const cw = Math.round(r.width * dpr), ch = Math.round(r.height * dpr)
    if (it.canvas.width !== cw || it.canvas.height !== ch) { it.canvas.width = cw; it.canvas.height = ch }
    renderer.setSize(cw, ch, false)
    target.setSize(cw, ch)
    const c = it.cam, cam = it.camera
    cam.aspect = cw / ch
    cam.updateProjectionMatrix()
    const half = Math.min(cam.fov / 2, (Math.atan(Math.tan((cam.fov * DEG) / 2) * cam.aspect)) / DEG) * DEG
    const p = c.pitch * DEG, dist = c.R / Math.tan(half)
    cam.position.set(Math.sin(c.yaw) * Math.cos(p) * dist, c.ty + Math.sin(p) * dist, Math.cos(c.yaw) * Math.cos(p) * dist)
    cam.lookAt(0, c.ty, 0)
    // Hover moves the sun: a later hour, lower and more raking.
    const lit = it.lit
    const d = sunDir(c.sun.f, c.sun.alt - 12 * lit, c.sun.yaw + 0.6 * lit)
    it.sun.position.set(d[0] * 12, d[1] * 12, d[2] * 12)
    renderer.setRenderTarget(target)
    renderer.render(it.scene, cam)
    renderer.setRenderTarget(null)
    renderer.render(quadScene, quadCam)
    it.ctx.drawImage(glCanvas, 0, 0, cw, ch)
  }

  return {
    items,
    draw(i) { draw(items[i]) },
    drawAll() { items.forEach(draw) },
  }
}