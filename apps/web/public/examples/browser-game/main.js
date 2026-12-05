// Vésper: a small 3D arcade game made as an example for the Specialist Agent site.
// three.js only, no downloaded assets: the craft, the monoliths, the canyon, the sky and the sea are built in code.
// The simulation runs at a fixed 120 Hz step fed by requestAnimationFrame timestamps, with seeded randomness,
// so ?autoplay=1 (the AI demo) plays the same flight every time, also under virtual time.
import * as THREE from 'three'
import { Sound } from './audio.js'

const SA = window.SAExample || { lang: 'pt', t: (o) => o.pt }
const tr = (pt, en) => SA.t({ pt, en })
const $ = (s) => document.querySelector(s)
const $$ = (s) => Array.from(document.querySelectorAll(s))
const root = document.documentElement
const AUTOPLAY = new URLSearchParams(location.search).get('autoplay') === '1'
const BEST_KEY = 'sa-example-game-best'

// The corridor the craft may use, its hit box, the depth of a stone and the gap that counts as a close call.
const XR = 5.2, YMIN = 0.7, YMAX = 5.2, YMID = 2.95, HX = 0.6, HY = 0.24, DZ = 1.1, NEAR = 0.6
const STEP = 1 / 120, ROLL_T = 0.6, ROLL_CD = 2.4, AHEAD = 178
const MENU_SEED = 1, DEMO_SEED = 7
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const lerp = (a, b, k) => a + (b - a) * k
const damp = (rate, dt) => 1 - Math.exp(-rate * dt)
const smooth = (k) => k * k * (3 - 2 * k)

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function webgl2() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch (e) {
    return false
  }
}

const stage = $('#stage')
const canvas = $('#view')
let renderer = null
if (!root.classList.contains('vs-nogl') && webgl2()) {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  } catch (e) {
    renderer = null
  }
}
if (renderer) boot()
else root.classList.add('vs-nogl')

function boot() {
  const ui = {
    score: $('#score'), mult: $('#mult'), hull: $$('#hull i'), hullSr: $('#hull-sr'), rollInd: $('#roll-ind'),
    start: $('#scr-start'), pause: $('#scr-pause'), over: $('#scr-over'), demo: $('#demo'),
    live: $('#live'), toasts: $('#toasts'), hint: $('#hint'), best: $$('.best-val'),
    play: $('#btn-play'), resume: $('#btn-resume'), restart: $('#btn-restart'), again: $('#btn-again'), menu: $('#btn-menu'),
    pauseBtn: $('#btn-pause'), sound: $('#btn-sound'), roll: $('#btn-roll'), take: $('#btn-take'),
    oScore: $('#o-score'), oRecord: $('#o-record'), oShards: $('#o-shards'), oNear: $('#o-near'), oTime: $('#o-time'),
  }
  const sound = new Sound()
  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)')
  let reduce = mqReduce.matches
  const coarse = matchMedia('(pointer: coarse)')
  let best = 0
  try {
    best = Math.max(0, parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0)
  } catch (e) {}

  // ---------- renderer, scene, colours
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const C = {
    top: new THREE.Color('#0e0a26'), mid: new THREE.Color('#3a2966'), hor: new THREE.Color('#e88d7a'), sun: new THREE.Color('#ffcf98'),
    fog: new THREE.Color('#c27383'), sea: new THREE.Color('#1a112c'), glint: new THREE.Color('#ffc69c'),
    shard: new THREE.Color('#7ff3e2'), warm: new THREE.Color('#ffb27a'),
  }
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(C.fog, 18, 180)
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1300)
  const SUN = new THREE.Vector3(0, 0.07, -1).normalize()

  const skyMat = new THREE.ShaderMaterial({
    uniforms: { cTop: { value: C.top }, cMid: { value: C.mid }, cHor: { value: C.hor }, cSun: { value: C.sun }, sunDir: { value: SUN } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 cTop, cMid, cHor, cSun, sunDir; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(cHor, cMid, smoothstep(0.0, 0.2, h));
        col = mix(col, cTop, smoothstep(0.16, 0.72, h));
        col = mix(col, cHor * 0.7, smoothstep(0.0, -0.25, h));
        float s = max(dot(d, sunDir), 0.0);
        col += cSun * (pow(s, 6.0) * 0.38 + pow(s, 60.0) * 0.8 + smoothstep(0.99955, 0.9997, s) * 2.6);
        col += cHor * 0.25 * exp(-abs(h) * 14.0);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  })
  const skyGroup = new THREE.Group()
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), skyMat)
  sky.renderOrder = -2
  skyGroup.add(sky)
  {
    const sr = rng(11), sp = [], sc = []
    for (let i = 0; i < 420; i++) {
      const th = sr() * Math.PI * 2, y = 0.08 + Math.pow(sr(), 0.8) * 0.92, r = Math.sqrt(1 - y * y), b = smooth(clamp((y - 0.1) / 0.45, 0, 1)) * (0.35 + sr() * 0.65)
      sp.push(Math.cos(th) * r * 850, y * 850, Math.sin(th) * r * 850)
      sc.push(b, b * 0.95, b * 0.9)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3))
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    stars.renderOrder = -1
    skyGroup.add(stars)
  }
  scene.add(skyGroup)

  // reflections for the craft and the stones come from the same dusk sky
  const pm = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat))
  const env = pm.fromScene(envScene, 0.03).texture
  pm.dispose()

  scene.add(new THREE.HemisphereLight('#9a84d0', '#2a1622', 1.45))
  const sunLight = new THREE.DirectionalLight('#ffb98a', 2.4)
  sunLight.position.set(0, 14, -100)
  scene.add(sunLight)
  const keyLight = new THREE.DirectionalLight('#d8d0ff', 1.0)
  keyLight.position.set(-6, 10, 14)
  scene.add(keyLight)

  const glowTex = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, 'rgba(255,255,255,1)')
    gr.addColorStop(0.22, 'rgba(255,255,255,.6)')
    gr.addColorStop(0.55, 'rgba(255,255,255,.14)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 64, 64)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  })()
  const additive = (o) => Object.assign({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }, o)

  // ---------- sea of mist with a path of light toward the sun
  const seaMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { cSea: { value: C.sea }, cGlint: { value: C.glint }, uScroll: { value: 0 } }]),
    vertexShader: `#include <fog_pars_vertex>
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 cSea, cGlint; uniform float uScroll; varying vec3 vW;
      #include <fog_pars_fragment>
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        vec2 q = vec2(vW.x, vW.z - uScroll);
        float n = noise(q * vec2(0.42, 1.3)) * 0.6 + noise(q * vec2(1.2, 2.9) + 7.0) * 0.4;
        float dist = max(0.0, -vW.z);
        float path = exp(-abs(vW.x) / (2.4 + dist * 0.17));
        float amt = mix(0.3, 1.1, smoothstep(8.0, 90.0, dist));
        vec3 col = cSea + cGlint * (smoothstep(0.62, 0.92, n) * path * amt + path * 0.06);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    fog: true,
  })
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1250), seaMat)
  sea.rotation.x = -Math.PI / 2
  sea.position.set(0, -8, -580)
  scene.add(sea)

  // ---------- canyon walls: weathered rock spires in two layers on each side, recycled as the world flows
  const rockMat = new THREE.MeshStandardMaterial({ color: '#46304a', roughness: 0.92, metalness: 0.04, flatShading: true })
  const box = new THREE.BoxGeometry(1, 1, 1)
  const hr = (a, b) => {
    const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
    return s - Math.floor(s)
  }
  // a weathered column: a 7-sided cylinder whose rings are pushed in and out (same push for shared vertices)
  const rockGeo = (top, rings, lo, span, seed) => {
    const g = new THREE.CylinderGeometry(top, 0.5, 1, 7, rings)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const ring = Math.round((y + 0.5) * rings), ang = Math.round(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 7) % 7
      const k = lo + hr(ring + seed, ang) * span + (ring % 2 ? 0.05 : 0)
      p.setXYZ(i, x * k, y + (hr(ang, ring + 9) - 0.5) * 0.05 * (ring > 0 && ring < rings ? 1 : 0), z * k)
    }
    return g
  }
  const WALL_N = 30, WALL_LEN = 240
  const wr = rng(4242)
  const rocks = []
  const newRock = (side, layer, z) => {
    const near = layer === 0
    const w = near ? 5 + wr() * 7 : 12 + wr() * 14
    const h = near ? 8 + wr() * 15 : 30 + wr() * 34
    const inner = near ? XR + 5.5 + wr() * 3 : XR + 17 + wr() * 9
    return { side, layer, z, w, h, x: side * (inner + w * 0.4), d: w * (0.8 + wr() * 0.5), ry: wr() * 6.283 }
  }
  for (let layer = 0; layer < 2; layer++) for (let side = -1; side <= 1; side += 2) for (let i = 0; i < WALL_N; i++) rocks.push(newRock(side, layer, 24 - (i * WALL_LEN) / WALL_N))
  const walls = new THREE.InstancedMesh(rockGeo(0.34, 6, 0.78, 0.42, 0), rockMat, rocks.length)
  walls.frustumCulled = false
  scene.add(walls)

  // ---------- monoliths (tapered stone), lintels (stone lying across) and their seams of warm light
  const monoGeo = new THREE.BoxGeometry(1, 1, 1)
  {
    const pa = monoGeo.attributes.position
    for (let i = 0; i < pa.count; i++) if (pa.getY(i) > 0) pa.setX(i, pa.getX(i) * 0.88)
    monoGeo.computeVertexNormals()
  }
  // stones dissolve (ordered dither) when they come within a few units of the camera, so a stone that the craft
  // has just passed never fills the screen
  const nearFade = (mat) => {
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying float vFadeZ;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvFadeZ = -mvPosition.z;')
      sh.fragmentShader =
        'varying float vFadeZ;\nfloat bayer4(vec2 p){ ivec2 i = ivec2(mod(p, 4.0)); float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.); return (m[i.x + i.y * 4] + 0.5) / 16.0; }\n' +
        sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (smoothstep(1.6, 4.8, vFadeZ) < bayer4(gl_FragCoord.xy)) discard;')
    }
    return mat
  }
  const stoneMat = nearFade(new THREE.MeshStandardMaterial({ color: '#251b35', roughness: 0.36, metalness: 0.5, envMap: env, envMapIntensity: 0.5 }))
  const slabs = new THREE.InstancedMesh(monoGeo, stoneMat, 200)
  // natural rock bridges across the canyon: fly over the low ones, under the high ones
  const bridgeGeo = rockGeo(0.5, 12, 0.9, 0.14, 3).rotateZ(Math.PI / 2)
  const bars = new THREE.InstancedMesh(bridgeGeo, nearFade(new THREE.MeshStandardMaterial({ color: '#3b2943', roughness: 0.9, metalness: 0.05, flatShading: true })), 40)
  const seams = new THREE.InstancedMesh(box, nearFade(new THREE.MeshBasicMaterial({ color: '#ffd2a0', toneMapped: false })), 200)
  for (const m of [slabs, bars, seams]) {
    m.frustumCulled = false
    m.count = 0
    scene.add(m)
  }

  // ---------- light shards: faceted crystals with a soft halo
  const gemGeo = new THREE.OctahedronGeometry(0.3, 0)
  gemGeo.scale(0.75, 1.55, 0.75)
  const gemMesh = new THREE.InstancedMesh(gemGeo, new THREE.MeshStandardMaterial({ color: '#e9fffb', emissive: '#4fe6d2', emissiveIntensity: 1.15, roughness: 0.18, metalness: 0.15, envMap: env, envMapIntensity: 1.1, flatShading: true }), 140)
  gemMesh.frustumCulled = false
  gemMesh.count = 0
  scene.add(gemMesh)
  const haloPos = new Float32Array(140 * 3), haloCol = new Float32Array(140 * 3)
  const haloGeo = new THREE.BufferGeometry()
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPos, 3))
  haloGeo.setAttribute('color', new THREE.BufferAttribute(haloCol, 3))
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial(additive({ size: 2.1, map: glowTex, vertexColors: true })))
  halos.frustumCulled = false
  scene.add(halos)

  // ---------- the craft, built from a lathe body, extruded wings and glowing trims
  const craft = new THREE.Group()
  const tips = [new THREE.Object3D(), new THREE.Object3D()]
  let engineGlow
  {
    const pearl = new THREE.MeshStandardMaterial({ color: '#ece5db', metalness: 0.55, roughness: 0.26, envMap: env, envMapIntensity: 1.35 })
    const dark = new THREE.MeshStandardMaterial({ color: '#171221', metalness: 0.85, roughness: 0.14, envMap: env, envMapIntensity: 1.8 })
    const trim = new THREE.MeshBasicMaterial({ color: '#b6fff4', toneMapped: false })
    const prof = [[0, -1.18], [0.06, -1.0], [0.14, -0.62], [0.2, -0.16], [0.19, 0.3], [0.15, 0.62], [0.11, 0.74], [0, 0.76]].map(([r, y]) => new THREE.Vector2(r, y))
    const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), pearl)
    body.rotation.x = Math.PI / 2
    body.scale.z = 0.72
    craft.add(body)
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 12), dark)
    canopy.scale.set(0.13, 0.085, 0.36)
    canopy.position.set(0, 0.1, -0.34)
    craft.add(canopy)
    const wingShape = new THREE.Shape()
    wingShape.moveTo(0.1, -0.36)
    wingShape.lineTo(0.98, 0.24)
    wingShape.lineTo(1.02, 0.44)
    wingShape.lineTo(0.1, 0.56)
    wingShape.closePath()
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 })
    wingGeo.rotateX(Math.PI / 2)
    const finGeo = new THREE.BoxGeometry(0.022, 0.2, 0.26)
    const edgeLen = Math.hypot(0.92, 0.12)
    for (const s of [-1, 1]) {
      const wing = new THREE.Group()
      wing.scale.x = s
      wing.rotation.z = s * 0.07
      wing.add(new THREE.Mesh(wingGeo, pearl))
      const edge = new THREE.Mesh(new THREE.BoxGeometry(edgeLen, 0.014, 0.024), trim)
      edge.position.set(0.56, -0.01, 0.5)
      edge.rotation.y = Math.atan2(0.12, 0.92)
      wing.add(edge)
      const fin = new THREE.Mesh(finGeo, dark)
      fin.position.set(1.0, 0.07, 0.36)
      fin.rotation.z = -0.32
      wing.add(fin)
      const tip = tips[s < 0 ? 0 : 1]
      tip.position.set(1.02, 0.0, 0.44)
      wing.add(tip)
      craft.add(wing)
    }
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.26, 0.34), dark)
    tail.position.set(0, 0.2, 0.52)
    tail.rotation.x = -0.35
    craft.add(tail)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 8, 24), trim)
    ring.position.z = 0.74
    craft.add(ring)
    engineGlow = new THREE.Sprite(new THREE.SpriteMaterial(additive({ map: glowTex, color: C.shard })))
    engineGlow.position.z = 0.82
    engineGlow.scale.setScalar(0.9)
    craft.add(engineGlow)
    craft.scale.setScalar(0.95)
  }
  scene.add(craft)
  const shieldMat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 }, uC: { value: C.shard } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uA; uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); gl_FragColor = vec4(uC * f * uA, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), shieldMat)
  shield.scale.set(1.35, 0.55, 1.45)
  shield.visible = false
  craft.add(shield)

  // ---------- wingtip trails (short ribbons that flow away with the world)
  const TN = 22
  const trailPos = new Float32Array(2 * TN * 2 * 3), trailCol = new Float32Array(2 * TN * 2 * 3)
  const trailGeo = new THREE.BufferGeometry()
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3))
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3))
  {
    const idx = []
    for (let t = 0; t < 2; t++) for (let i = 0; i < TN - 1; i++) {
      const a = (t * TN + i) * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    trailGeo.setIndex(idx)
  }
  const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial(additive({ vertexColors: true, side: THREE.DoubleSide })))
  trail.frustumCulled = false
  scene.add(trail)
  const hist = [[], []]

  // ---------- speed lines and spark particles
  const LN = 150
  const linePos = new Float32Array(LN * 6), lineCol = new Float32Array(LN * 6), lineData = []
  const lr = rng(99)
  const placeLine = (l, z) => {
    let x = (lr() * 2 - 1) * 15, y = -4 + lr() * 15
    if (Math.abs(x) < 2.6 && y > 1 && y < 7) x += Math.sign(x || 1) * 3
    l.x = x
    l.y = y
    l.z = z
  }
  for (let i = 0; i < LN; i++) {
    const l = {}
    placeLine(l, -lr() * 140 + 8)
    lineData.push(l)
  }
  const lineGeo = new THREE.BufferGeometry()
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3))
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3))
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial(additive({ vertexColors: true })))
  lines.frustumCulled = false
  scene.add(lines)

  const PN = 420
  const pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3)
  const pv = new Float32Array(PN * 3), pLife = new Float32Array(PN), pMax = new Float32Array(PN), pBase = new Float32Array(PN * 3)
  let pHead = 0
  const pGeo = new THREE.BufferGeometry()
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3))
  const sparks = new THREE.Points(pGeo, new THREE.PointsMaterial(additive({ size: 0.34, map: glowTex, vertexColors: true })))
  sparks.frustumCulled = false
  scene.add(sparks)

  // ---------- game state
  const S = { mode: 'menu', from: 'menu', obs: [], gems: [], clock: 0, camMix: 0, rng: rng(1), fx: rng(2) }
  const keys = { x: 0, y: 0 }
  const held = new Set()
  const touch = { id: -1, sx: 0, sy: 0, ox: 0, oy: 0, tx: 0, ty: YMID }
  let lastD = 0

  function reset(seed, ai, o = {}) {
    Object.assign(S, {
      rng: rng(seed), fx: rng(seed ^ 0x9e3779b9), ai, calm: !!o.calm,
      t: o.t0 || 0, d: 0, speed: o.v0 || 20, slow: 1, nextS: o.first || 58, prevS: 0, row: 0, opener: true,
      x: 0, y: YMID, vx: 0, vy: 0, atx: 0, aty: YMID, aiTick: 0,
      hull: 3, inv: 0, roll: 0, rollCd: 0, rollDir: 1, runT: 0,
      bonus: 0, score: 0, shards: 0, near: 0, chain: 0, chainT: 0, mult: 1, lastNear: -1,
      safe: { x: 0, y: YMID }, shake: 0, kick: 0, dying: 0,
    })
    S.obs.length = 0
    S.gems.length = 0
    hist[0].length = hist[1].length = 0
    pLife.fill(0)
    lastD = 0
    craft.visible = true
    touch.id = -1
    while (S.nextS < S.d + AHEAD) spawnRow()
  }

  // ---------- level: rows of stone placed by distance, with a trail of light that leads to the safe way through
  function spawnRow() {
    const r = S.rng, R = (a, b) => a + (b - a) * r()
    const p = clamp((S.t + (S.nextS - S.d) / Math.max(S.speed, 1)) / 95, 0, 1)
    const s = S.nextS, row = ++S.row
    const W = [['single', 3 - 1.6 * p], ['pair', 1.5], ['wall', 0.5 + 2.2 * p], ['drift', p > 0.2 ? 1.7 * p : 0], ['low', 0.9], ['high', 0.9], ['cross', p > 0.45 ? 1.8 * p : 0], ['slot', p > 0.6 ? 1.3 * p : 0]]
    let kind = 'single'
    if (S.calm) W.length = 4 // the start screen keeps to standing stones
    if (!S.opener) {
      let u = r() * W.reduce((a, w) => a + w[1], 0)
      for (const w of W) if ((u -= w[1]) <= 0) { kind = w[0]; break }
    }
    S.opener = false
    let sx = S.safe.x, sy = R(1.8, 4.1), risk = null
    const slab = (x, w, edge = 0, amp = 0, ph = 0) => S.obs.push({ kind: 'slab', s, row, x, x0: x, w, y: YMID, h: 60, edge, amp, ph, minGap: 9, passed: false, hit: false })
    const bar = (y, h) => S.obs.push({ kind: 'bar', s, row, x: 0, x0: 0, w: 60, y, h, edge: 0, amp: 0, ph: 0, minGap: 9, passed: false, hit: false })
    const wall = (gx, gw) => {
      const l = -XR - 3.2, rr = XR + 3.2, a = gx - gw / 2, b = gx + gw / 2
      slab((l + a) / 2, a - l, 1)
      slab((b + rr) / 2, rr - b, -1)
    }
    const lowBar = (h) => { bar(0.35 + h / 2, h); return 0.35 + h + HY + 0.35 }
    const highBar = (h) => { bar(5.55 - h / 2, h); return 5.55 - h - HY - 0.35 }
    switch (kind) {
      case 'single': {
        const w = R(1.5, 2.5), x = row === 1 ? (r() < 0.5 ? -1 : 1) * R(2.4, 3.6) : R(-XR + 1.2, XR - 1.2)
        slab(x, w)
        const side = x > 0.6 ? -1 : x < -0.6 ? 1 : r() < 0.5 ? -1 : 1
        sx = clamp(x + side * (w / 2 + 1.7), -XR + 0.5, XR - 0.5)
        risk = [x + side * (w / 2 + HX + 0.32), sy]
        break
      }
      case 'pair': {
        const w1 = R(1.3, 2), w2 = R(1.3, 2), x1 = R(-XR + 0.8, -2.2), x2 = R(2.2, XR - 0.8)
        slab(x1, w1)
        slab(x2, w2)
        sx = (x1 + w1 / 2 + x2 - w2 / 2) / 2
        risk = [x2 - w2 / 2 - HX - 0.32, sy]
        break
      }
      case 'wall': {
        const gw = lerp(3.9, 2.7, p), gx = R(-XR + gw / 2 + 0.3, XR - gw / 2 - 0.3)
        wall(gx, gw)
        sx = gx
        risk = [gx + (r() < 0.5 ? -1 : 1) * (gw / 2 - HX - 0.3), sy]
        break
      }
      case 'low': {
        const top = lowBar(lerp(1.7, 2.3, p))
        sy = R(Math.max(top + 0.3, 3.2), 4.6)
        sx = clamp(S.safe.x + R(-1.8, 1.8), -XR + 0.6, XR - 0.6)
        risk = [sx, top + 0.05]
        break
      }
      case 'high': {
        const bottom = highBar(lerp(1.7, 2.3, p))
        sy = R(1.3, Math.min(bottom - 0.3, 2.6))
        sx = clamp(S.safe.x + R(-1.8, 1.8), -XR + 0.6, XR - 0.6)
        risk = [sx, bottom - 0.05]
        break
      }
      case 'drift': {
        const w = R(1.6, 2.2), x0 = R(-1.6, 1.6), amp = R(1.6, 2.8), ph = R(0, 6.283)
        slab(x0, w, 0, amp, ph)
        const xa = x0 + amp * Math.sin(ph + s * 0.05)
        sx = clamp(xa > 0 ? xa - w / 2 - 1.8 : xa + w / 2 + 1.8, -XR + 0.5, XR - 0.5)
        break
      }
      case 'cross': {
        const gw = lerp(4.3, 3.3, p), gx = R(-XR + gw / 2 + 0.3, XR - gw / 2 - 0.3)
        wall(gx, gw)
        sx = gx
        if (r() < 0.5) sy = R(lowBar(1.6) + 0.2, 4.6)
        else sy = R(1.3, highBar(1.6) - 0.2)
        break
      }
      case 'slot': {
        lowBar(1.5)
        highBar(1.55)
        sy = YMID
        sx = clamp(S.safe.x + R(-2, 2), -XR + 0.6, XR - 0.6)
        break
      }
    }
    // a trail of light from the last safe point to this one
    const s0 = S.prevS + 6, s1 = s - 3.5
    if (s1 > s0 + 2 && r() < 0.88) {
      const n = s1 - s0 > 10 ? 5 : 3
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1), e = smooth(k)
        S.gems.push({ s: lerp(s0, s1, k), x: lerp(S.safe.x, sx, e), y: lerp(S.safe.y, sy, e), taken: false })
      }
    }
    if (risk && (row === 1 || r() < 0.5)) S.gems.push({ s, x: clamp(risk[0], -XR + 0.3, XR - 0.3), y: clamp(risk[1], YMIN, YMAX), taken: false })
    S.safe = { x: sx, y: sy }
    S.prevS = s
    S.nextS = s + lerp(30, 15.5, p) * R(0.9, 1.12) + (kind === 'cross' || kind === 'slot' ? 4 : 0)
  }

  // ---------- the pilot used by the attract mode and ?autoplay=1: it scores candidate points ahead
  // where the craft will be after ta seconds if it steers toward c (same response as the real controls)
  const pred = (p0, v0, c, vmax, ta) => {
    const vt = clamp((c - p0) * 1.9, -1, 1) * vmax
    const p = p0 + vt * ta + ((v0 - vt) * (1 - Math.exp(-9 * ta))) / 9
    return (c - p0) * (c - p) < 0 ? c : p
  }
  function aiPlan() {
    let bc = Infinity, bx = S.x, by = S.y
    for (let i = 0; i < 13; i++) for (let j = 0; j < 7; j++) {
      const cx = -XR + 0.3 + (i * (2 * XR - 0.6)) / 12, cy = YMIN + 0.1 + (j * (YMAX - YMIN - 0.2)) / 6
      let c = Math.hypot(cx - S.x, cy - S.y) * 0.1 + Math.abs(cy - YMID) * 0.08 + Math.abs(cx) * 0.03
      if (Math.abs(cx - S.atx) + Math.abs(cy - S.aty) < 0.6) c -= 0.4
      for (const o of S.obs) {
        const z = S.d - o.s
        if (z > 1.2 || z < -60) continue
        const ta = Math.max(0.01, -z / S.speed)
        const px = pred(S.x, S.vx, cx, 9.5, ta), py = pred(S.y, S.vy, cy, 7.6, ta)
        const ox = o.amp ? o.x0 + o.amp * Math.sin(o.ph + o.s * 0.05) : o.x
        const g = Math.hypot(Math.max(0, Math.abs(px - ox) - o.w / 2 - HX), Math.max(0, Math.abs(py - o.y) - o.h / 2 - HY))
        if (g < 0.32) c += ((0.9 - g) * 40) / (0.3 + ta)
      }
      for (const gm of S.gems) {
        if (gm.taken) continue
        const z = S.d - gm.s
        if (z > 0.5 || z < -45) continue
        const ta = Math.max(0.01, -z / S.speed)
        if (Math.hypot(pred(S.x, S.vx, cx, 9.5, ta) - gm.x, pred(S.y, S.vy, cy, 7.6, ta) - gm.y) < 1.1) c -= 2.2 / (0.5 + ta)
      }
      if (c < bc) {
        bc = c
        bx = cx
        by = cy
      }
    }
    S.atx = bx
    S.aty = by
  }

  // ---------- simulation step
  const scoring = () => S.mode === 'play' || S.mode === 'demo'
  function step(dt) {
    S.clock += dt
    const m = S.mode
    if (m === 'dying') {
      S.speed = Math.max(5, S.speed * Math.exp(-dt * 1.4))
      S.dying -= dt
      if (S.dying <= 0) endRun()
    } else if (m === 'over') {
      S.speed += (8 - S.speed) * damp(1, dt)
    } else {
      S.t += dt
      if (m !== 'menu') S.runT += dt
      else S.t = Math.min(S.t, 45) // the start screen never gets frantic
      S.slow = Math.min(1, S.slow + dt * 0.3)
      const target = (22 + 25 * (1 - Math.exp(-S.t / 50))) * S.slow
      S.speed += (target - S.speed) * damp(1.5, dt)
    }
    S.d += S.speed * dt
    while (S.nextS < S.d + AHEAD) spawnRow()
    S.camMix += ((m === 'menu' ? 0 : 1) - S.camMix) * damp(reduce ? 60 : 2.4, dt)
    S.shake = Math.max(0, S.shake - dt)
    S.kick = Math.max(0, S.kick - dt * 2.5)

    if (m === 'play' || m === 'demo' || m === 'menu') {
      let ix = 0, iy = 0
      if (S.ai) {
        if (--S.aiTick <= 0) {
          S.aiTick = 6
          aiPlan()
        }
        ix = clamp((S.atx - S.x) * 1.9, -1, 1)
        iy = clamp((S.aty - S.y) * 1.9, -1, 1)
      } else if (touch.id >= 0) {
        ix = clamp((touch.tx - S.x) * 2.4, -1, 1)
        iy = clamp((touch.ty - S.y) * 2.4, -1, 1)
      } else {
        ix = keys.x
        iy = keys.y
      }
      const k = damp(9, dt)
      S.vx += (ix * 9.5 - S.vx) * k
      S.vy += (iy * 7.6 - S.vy) * k
      S.x += S.vx * dt
      S.y += S.vy * dt
      if (S.roll > 0) {
        S.x += S.rollDir * 7 * dt * Math.sin((S.roll / ROLL_T) * Math.PI)
        S.roll -= dt
      }
      S.rollCd = Math.max(0, S.rollCd - dt)
      if (S.x < -XR || S.x > XR) {
        S.x = clamp(S.x, -XR, XR)
        S.vx = 0
      }
      if (S.y < YMIN || S.y > YMAX) {
        S.y = clamp(S.y, YMIN, YMAX)
        S.vy = 0
      }
      S.inv = Math.max(0, S.inv - dt)
      if (S.chainT > 0 && (S.chainT -= dt) <= 0) {
        S.chain = 0
        S.mult = 1
      }

      for (const o of S.obs) {
        if (o.amp) o.x = o.x0 + o.amp * Math.sin(o.ph + S.d * 0.05)
        const z = S.d - o.s
        if (z < -1.2 || o.passed) continue
        if (z > 1.2) {
          o.passed = true
          if (!o.hit && o.minGap < NEAR && o.row !== S.lastNear) nearMiss(o)
          continue
        }
        const g = Math.hypot(Math.max(0, Math.abs(S.x - o.x) - o.w / 2 - HX), Math.max(0, Math.abs(S.y - o.y) - o.h / 2 - HY))
        if (g < o.minGap) o.minGap = g
        if (g === 0 && !o.hit) {
          o.hit = true
          if (S.roll <= 0 && S.inv <= 0) hit()
        }
      }
      for (const gm of S.gems) {
        if (gm.taken) continue
        const z = S.d - gm.s
        if (z < -4.5 || z > 1.5) continue
        const dx = S.x - gm.x, dy = S.y - gm.y, dd = Math.hypot(dx, dy)
        if (dd < 1.6) {
          const pull = (1 - dd / 1.6) * dt * 6
          gm.x += dx * pull
          gm.y += dy * pull
        }
        if (Math.abs(z) < 0.9 && dd < 1.0) collect(gm)
      }
      if (m !== 'menu') S.score = Math.floor(S.d * 0.5) + S.bonus
    }
    // sparks
    for (let i = 0; i < PN; i++) {
      if (pLife[i] <= 0) continue
      pLife[i] -= dt
      const j = i * 3, f = 1 - 1.6 * dt
      pv[j] *= f
      pv[j + 1] = pv[j + 1] * f - 1.2 * dt
      pv[j + 2] *= f
      pPos[j] += pv[j] * dt
      pPos[j + 1] += pv[j + 1] * dt
      pPos[j + 2] += (pv[j + 2] + S.speed * 0.85) * dt
    }
    if (S.obs.length > 60) S.obs = S.obs.filter((o) => S.d - o.s < 14)
    if (S.gems.length > 90) S.gems = S.gems.filter((g) => !g.taken && S.d - g.s < 8)
  }

  function burst(x, y, z, col, n, spd) {
    for (let i = 0; i < n; i++) {
      const k = pHead++ % PN, j = k * 3
      const u = S.fx() * 2 - 1, a = S.fx() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = spd * (0.35 + S.fx() * 0.65)
      pPos[j] = x
      pPos[j + 1] = y
      pPos[j + 2] = z
      pv[j] = Math.cos(a) * r * v
      pv[j + 1] = u * v
      pv[j + 2] = Math.sin(a) * r * v
      pMax[k] = pLife[k] = 0.45 + S.fx() * 0.5
      pBase[j] = col.r
      pBase[j + 1] = col.g
      pBase[j + 2] = col.b
    }
  }

  function collect(gm) {
    gm.taken = true
    S.shards++
    S.chain++
    S.chainT = 1.7
    const m = Math.min(4, 1 + Math.floor(S.chain / 5))
    S.mult = m
    burst(gm.x, gm.y, S.d - gm.s, C.shard, 16, 5)
    if (!scoring()) return
    S.bonus += 10 * m
    sound.collect(S.chain)
  }
  function nearMiss(o) {
    S.lastNear = o.row
    if (!scoring()) return
    S.near++
    const pts = 30 * S.mult
    S.bonus += pts
    S.kick = 1
    toast(tr('Por um triz', 'Close call'), '+' + pts, '')
    sound.near()
  }
  function hit() {
    S.shake = 0.42
    S.inv = 1.5
    S.slow = 0.7
    S.chain = 0
    S.chainT = 0
    S.mult = 1
    burst(S.x, S.y, 0, C.warm, 26, 7)
    if (!scoring()) return
    S.hull--
    sound.hit()
    flash()
    if (S.hull <= 0) die()
    else say(tr(`Casco atingido. Restam ${S.hull}.`, `Hull hit. ${S.hull} left.`))
  }
  function doRoll() {
    if (S.mode !== 'play' || S.rollCd > 0) return
    S.roll = ROLL_T
    S.rollCd = ROLL_CD
    S.rollDir = keys.x || (touch.id >= 0 ? Math.sign(touch.tx - S.x) : Math.sign(S.vx)) || 1
    sound.roll()
    hideHint()
  }
  function die() {
    setMode('dying')
    S.dying = 1.3
    craft.visible = false
    S.shake = 0.6
    burst(S.x, S.y, 0, C.warm, 60, 9)
    burst(S.x, S.y, 0, C.shard, 40, 6)
    sound.over()
    sound.wind(0, 0)
  }
  function endRun() {
    if (S.from === 'demo') {
      reset(DEMO_SEED + S.clock * 1000, true, { t0: 14, v0: 27, first: 26 })
      setMode('demo')
      return
    }
    const rec = S.score > best
    if (rec) {
      best = S.score
      try {
        localStorage.setItem(BEST_KEY, String(best))
      } catch (e) {}
    }
    ui.oScore.textContent = fmt(S.score)
    ui.oRecord.hidden = !rec
    ui.oShards.textContent = fmt(S.shards)
    ui.oNear.textContent = fmt(S.near)
    ui.oTime.textContent = clock(S.runT)
    paintBest()
    setMode('over')
    ui.again.focus({ preventScroll: true })
    say(tr(`Fim de voo. ${fmt(S.score)} pontos.${rec ? ' Novo recorde.' : ''}`, `Flight over. ${fmt(S.score)} points.${rec ? ' New best.' : ''}`))
  }

  // ---------- drawing
  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), sc3 = new THREE.Vector3()
  const UP = new THREE.Vector3(0, 1, 0)
  const put = (mesh, i, x, y, z, sx, sy, sz, ry = 0) => {
    q4.setFromAxisAngle(UP, ry)
    m4.compose(v3.set(x, y, z), q4, sc3.set(sx, sy, sz))
    mesh.setMatrixAt(i, m4)
  }
  const camPos = new THREE.Vector3(0, 4, 8), camLook = new THREE.Vector3(0, 2, -16), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3()
  const lookNow = new THREE.Vector3(0, 2, -16)

  function draw(dt) {
    const dz = S.d - lastD
    lastD = S.d
    // canyon
    for (let i = 0; i < rocks.length; i++) {
      let w = rocks[i]
      w.z += dz
      if (w.z > 30) w = rocks[i] = newRock(w.side, w.layer, w.z - WALL_LEN)
      put(walls, i, w.x, -12 + w.h / 2, w.z, w.w, w.h, w.d, w.ry)
    }
    walls.instanceMatrix.needsUpdate = true
    // stones
    let ns = 0, nb = 0, nm = 0
    for (const o of S.obs) {
      const z = S.d - o.s
      if (z > 14 || z < -AHEAD - 12) continue
      if (o.kind === 'slab') {
        const bob = Math.sin(S.clock * 0.7 + o.s * 0.37) * 0.14, ry = o.edge ? 0 : Math.sin(o.s * 1.7) * 0.12
        put(slabs, ns++, o.x, 3.1 + bob, z, o.w, 10.4, DZ, ry)
        put(slabs, ns++, o.x + o.w * 0.08, -3.1 + bob * 1.8, z, Math.min(o.w, 2.2) * 0.4, 0.8, DZ * 0.7, 0.6 + ry)
        const f = DZ / 2 + 0.02
        put(seams, nm++, (o.edge ? o.x + o.edge * (o.w / 2 - 0.3) : o.x) + Math.sin(ry) * f, 3.3 + bob, z + Math.cos(ry) * f, 0.08, 7.4, 0.03, ry)
      } else {
        put(bars, nb++, 0, o.y, z, 27, o.h, DZ * 1.4)
        put(seams, nm++, 0, o.y + (o.y < YMID ? 1 : -1) * (o.h / 2 - 0.28), z + DZ * 0.78, 2 * XR + 3, 0.08, 0.03)
      }
    }
    slabs.count = ns
    bars.count = nb
    seams.count = nm
    slabs.instanceMatrix.needsUpdate = bars.instanceMatrix.needsUpdate = seams.instanceMatrix.needsUpdate = true
    // shards
    let ng = 0
    for (const g of S.gems) {
      if (g.taken) continue
      const z = S.d - g.s
      if (z > 6 || z < -AHEAD) continue
      const y = g.y + Math.sin(S.clock * 2.2 + g.s) * 0.07
      put(gemMesh, ng, g.x, y, z, 1, 1, 1, S.clock * 2.1 + g.s)
      const j = ng * 3, f = clamp((z + 165) / 95, 0, 1) * 0.6
      haloPos[j] = g.x
      haloPos[j + 1] = y
      haloPos[j + 2] = z
      haloCol[j] = 0.42 * f
      haloCol[j + 1] = 1 * f
      haloCol[j + 2] = 0.9 * f
      ng++
    }
    gemMesh.count = ng
    gemMesh.instanceMatrix.needsUpdate = true
    haloGeo.setDrawRange(0, ng)
    haloGeo.attributes.position.needsUpdate = haloGeo.attributes.color.needsUpdate = true

    // craft
    const rollK = S.roll > 0 ? 1 - S.roll / ROLL_T : 0
    craft.position.set(S.x, S.y + (S.mode === 'menu' ? Math.sin(S.clock * 1.3) * 0.06 : 0), 0)
    craft.rotation.set(S.vy * 0.035 + 0.03, -S.vx * 0.018, -S.vx * 0.075 - smooth(rollK) * Math.PI * 2 * S.rollDir)
    engineGlow.scale.setScalar(0.75 + S.speed * 0.012 + Math.sin(S.clock * 30) * 0.03)
    shield.visible = S.inv > 0 && craft.visible
    shieldMat.uniforms.uA.value = Math.min(1, S.inv / 0.5) * 0.9
    craft.updateMatrixWorld(true)

    // trails from the wingtips
    for (let t = 0; t < 2; t++) {
      const h = hist[t]
      tips[t].getWorldPosition(v3)
      if (craft.visible) h.unshift({ x: v3.x, y: v3.y, z: v3.z, d: S.d })
      while (h.length > TN || (h.length && S.d - h[h.length - 1].d > 2.6)) h.pop()
      for (let i = 0; i < TN; i++) {
        const p = h[Math.min(i, h.length - 1)] || { x: 0, y: -50, z: 0, d: S.d }
        const a = (t * TN + i) * 2, j = a * 3, z = p.z + (S.d - p.d), u = Math.min(1, (S.d - p.d) / 2.6), wdt = 0.03 * (1 - u)
        const f = h.length > 1 ? Math.pow(1 - u, 1.6) * 0.4 : 0
        trailPos[j] = p.x - wdt
        trailPos[j + 1] = p.y
        trailPos[j + 2] = z
        trailPos[j + 3] = p.x + wdt
        trailPos[j + 4] = p.y
        trailPos[j + 5] = z
        for (let c = 0; c < 2; c++) {
          trailCol[j + c * 3] = 0.6 * f
          trailCol[j + c * 3 + 1] = 1 * f
          trailCol[j + c * 3 + 2] = 0.95 * f
        }
      }
    }
    trailGeo.attributes.position.needsUpdate = trailGeo.attributes.color.needsUpdate = true

    // speed lines
    const len = clamp(S.speed * 0.045, 0.3, 2.4), bright = reduce ? 0.18 : 0.42
    for (let i = 0; i < LN; i++) {
      const l = lineData[i]
      l.z += dz
      if (l.z > 9) placeLine(l, l.z - 140)
      const j = i * 6, f = smooth(clamp((l.z + 132) / 60, 0, 1)) * (1 - smooth(clamp((l.z - 2) / 7, 0, 1))) * bright
      linePos[j] = linePos[j + 3] = l.x
      linePos[j + 1] = linePos[j + 4] = l.y
      linePos[j + 2] = l.z
      linePos[j + 5] = l.z - len
      lineCol[j] = 1 * f
      lineCol[j + 1] = 0.86 * f
      lineCol[j + 2] = 0.78 * f
      lineCol[j + 3] = lineCol[j + 4] = lineCol[j + 5] = 0
    }
    lineGeo.attributes.position.needsUpdate = lineGeo.attributes.color.needsUpdate = true
    for (let i = 0; i < PN; i++) {
      const j = i * 3, f = pLife[i] > 0 ? Math.pow(pLife[i] / pMax[i], 1.5) : 0
      pCol[j] = pBase[j] * f
      pCol[j + 1] = pBase[j + 1] * f
      pCol[j + 2] = pBase[j + 2] * f
    }
    pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = true
    seaMat.uniforms.uScroll.value = S.d % 2000

    // camera: a three-quarter view on the start screen, a chase view in flight
    const portrait = camera.aspect < 0.9
    const calm = reduce ? 0.55 : 1
    const mix = smooth(S.camMix)
    tmpA.set(S.x * 0.82 * calm, S.y * 0.55 + 2.35, portrait ? 8.6 : 7)
    tmpB.set(S.x * 0.65 * calm, S.y * 0.45 + 1.2, -16)
    if (mix < 1) {
      if (portrait) {
        v3.set(S.x - 0.8, S.y + 0.7, 6.6)
        tmpA.lerpVectors(v3, tmpA, mix)
        v3.set(S.x - 0.1, S.y - 4.2, -14)
        tmpB.lerpVectors(v3, tmpB, mix)
      } else {
        v3.set(S.x - 2.9, S.y + 0.85, 5.9)
        tmpA.lerpVectors(v3, tmpA, mix)
        v3.set(S.x - 1.4, S.y + 0.2, -14)
        tmpB.lerpVectors(v3, tmpB, mix)
      }
    }
    const kc = damp(reduce ? 4 : 7, dt)
    camPos.lerp(tmpA, kc)
    camLook.lerp(tmpB, kc)
    camera.position.copy(camPos)
    if (S.shake > 0 && !reduce) {
      const a = S.shake * 0.55
      camera.position.x += Math.sin(S.clock * 57) * a * 0.5
      camera.position.y += Math.cos(S.clock * 43) * a * 0.4
    }
    lookNow.copy(camLook)
    camera.lookAt(lookNow)
    if (!reduce) camera.rotateZ(-S.vx * 0.01 * mix)
    const aspect = camera.aspect
    let fov = aspect < 1 ? clamp((2 * Math.atan(Math.tan((54 * Math.PI) / 360) / aspect) * 180) / Math.PI, 58, 84) : 58
    if (!reduce) fov += clamp((S.speed - 22) * 0.16, 0, 5) + S.kick * 2.5
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    skyGroup.position.copy(camera.position)
    renderer.render(scene, camera)
  }

  // ---------- HUD and screens
  const nf = { pt: new Intl.NumberFormat('pt-BR'), en: new Intl.NumberFormat('en-US') }
  const fmt = (n) => (nf[SA.lang] || nf.pt).format(n)
  const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
  const H = { score: -1, mult: 0, hull: -1, roll: -1, hint: false }
  function paintBest() {
    for (const el of ui.best) el.textContent = fmt(best)
    stage.classList.toggle('no-best', best <= 0)
  }
  function hud() {
    if (S.score !== H.score) {
      H.score = S.score
      ui.score.textContent = fmt(S.score)
    }
    if (S.mult !== H.mult) {
      ui.mult.textContent = '×' + S.mult
      ui.mult.classList.toggle('on', S.mult > 1)
      if (S.mult > H.mult && S.mult > 1 && !reduce) {
        ui.mult.classList.remove('pop')
        void ui.mult.offsetWidth
        ui.mult.classList.add('pop')
      }
      H.mult = S.mult
    }
    if (S.hull !== H.hull) {
      H.hull = S.hull
      ui.hull.forEach((c, i) => c.classList.toggle('off', i >= S.hull))
      ui.hullSr.textContent = tr(`Casco: ${S.hull} de 3`, `Hull: ${S.hull} of 3`)
    }
    const rr = S.rollCd > 0 ? 1 - S.rollCd / ROLL_CD : 1, q = Math.round(rr * 40)
    if (q !== H.roll) {
      H.roll = q
      ui.rollInd.style.setProperty('--p', rr.toFixed(3))
      ui.roll.style.setProperty('--p', rr.toFixed(3))
      ui.rollInd.classList.toggle('ready', rr >= 1)
    }
    const showHint = S.mode === 'play' && S.runT < 4.5 && !H.hintDone
    if (showHint !== H.hint) {
      H.hint = showHint
      if (showHint) ui.hint.textContent = hintText()
      ui.hint.classList.toggle('on', showHint)
    }
  }
  const hintText = () => (coarse.matches ? tr('Arraste para pilotar · Giro atravessa um monólito', 'Drag to steer · Roll passes through a monolith') : tr('Setas ou WASD para pilotar · Espaço para o giro', 'Arrows or WASD to steer · Space to roll'))
  function hideHint() {
    if (S.runT > 0.6) H.hintDone = true
  }
  function toast(label, pts, cls) {
    const el = document.createElement('span')
    el.className = 'toast ' + cls
    el.textContent = label
    const b = document.createElement('b')
    b.textContent = pts
    el.appendChild(b)
    v3.set(S.x, S.y + 1.25, 0).project(camera)
    el.style.left = (((v3.x + 1) / 2) * stage.clientWidth).toFixed(1) + 'px'
    el.style.top = (((1 - v3.y) / 2) * stage.clientHeight).toFixed(1) + 'px'
    ui.toasts.appendChild(el)
    setTimeout(() => el.remove(), 1100)
    while (ui.toasts.childElementCount > 3) ui.toasts.firstChild.remove()
  }
  function flash() {
    stage.classList.remove('hit')
    void stage.offsetWidth
    stage.classList.add('hit')
  }
  function say(text) {
    ui.live.textContent = text
  }

  function setMode(m) {
    S.mode = m
    stage.dataset.mode = m
    ui.start.hidden = m !== 'menu'
    ui.pause.hidden = m !== 'paused'
    ui.over.hidden = m !== 'over'
    ui.demo.hidden = m !== 'demo'
    if (m !== 'play') {
      touch.id = -1
      sound.wind(0, 0)
    }
    kick()
  }
  function startRun() {
    reset((Math.random() * 4294967295) >>> 0, false)
    S.from = 'play'
    H.hintDone = false
    held.clear()
    updKeys()
    setMode('play')
    stage.focus({ preventScroll: true })
    sound.start()
    say(tr('Voo iniciado.', 'Flight started.'))
  }
  function toMenu() {
    reset(MENU_SEED, true, { t0: 10, v0: 24, first: 34, calm: true })
    S.from = 'menu'
    S.camMix = 0
    setMode('menu')
  }
  function startDemo() {
    reset(DEMO_SEED, true, { t0: 14, v0: 27, first: 22 })
    S.from = 'demo'
    S.camMix = 1
    setMode('demo')
  }
  function pauseGame() {
    if (S.mode !== 'play') return
    setMode('paused')
    held.clear()
    updKeys()
    ui.resume.focus({ preventScroll: true })
    say(tr('Jogo pausado.', 'Game paused.'))
  }
  function resumeGame() {
    if (S.mode !== 'paused') return
    setMode('play')
    stage.focus({ preventScroll: true })
  }
  function toggleSound() {
    sound.set(!sound.on)
    ui.sound.setAttribute('aria-pressed', String(sound.on))
  }

  // ---------- loop: runs only while something moves, the tab is visible and the stage is on screen
  let running = false, onScreen = true, last = -1, acc = 0
  const animating = () => {
    const m = S.mode
    if (m === 'play' || m === 'dying' || m === 'demo') return true
    if (m === 'menu' || m === 'over') return !reduce
    return false
  }
  function frame(ts) {
    const dt = last < 0 ? 1 / 60 : Math.min(0.05, (ts - last) / 1000)
    last = ts
    if (S.mode !== 'paused') {
      acc += dt
      let n = 0
      while (acc >= STEP && n < 10) {
        step(STEP)
        acc -= STEP
        n++
      }
      if (n === 10) acc = 0
    }
    if (S.mode === 'play') sound.wind(1, S.speed)
    draw(dt)
    hud()
    if (!stage.classList.contains('ready')) stage.classList.add('ready')
    if (!animating()) kick()
  }
  function kick() {
    const want = onScreen && !document.hidden && animating()
    if (want && !running) {
      running = true
      last = -1
      renderer.setAnimationLoop(frame)
    } else if (!want && running) {
      running = false
      renderer.setAnimationLoop(null)
    }
    if (!running) still()
  }
  function still() {
    draw(0.5)
    hud()
    stage.classList.add('ready')
  }
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(() => {
    resize()
    if (!running) still()
  }).observe(stage)
  new IntersectionObserver((es) => {
    onScreen = es[es.length - 1].isIntersecting
    if (!onScreen) pauseGame()
    kick()
  }).observe(stage)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseGame()
    kick()
  })
  window.addEventListener('blur', () => {
    held.clear()
    updKeys()
    pauseGame()
  })
  // The shared bar's "how it was made" panel covers the game: pause it, like a lost focus.
  window.addEventListener('sa:panel', (e) => {
    if (!e.detail || !e.detail.open) return
    held.clear()
    updKeys()
    pauseGame()
  })
  mqReduce.addEventListener('change', (e) => {
    reduce = e.matches
    kick()
  })
  window.addEventListener('sa:lang', () => {
    H.score = -1
    H.hull = -1
    H.hint = false
    paintBest()
    if (S.mode === 'over') {
      ui.oScore.textContent = fmt(S.score)
      ui.oShards.textContent = fmt(S.shards)
      ui.oNear.textContent = fmt(S.near)
    }
    hud()
  })

  // ---------- input
  const DIR = { ArrowLeft: 1, KeyA: 1, ArrowRight: 1, KeyD: 1, ArrowUp: 1, KeyW: 1, ArrowDown: 1, KeyS: 1 }
  function updKeys() {
    const h = (a, b) => held.has(a) || held.has(b)
    keys.x = (h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0)
    keys.y = (h('ArrowUp', 'KeyW') ? 1 : 0) - (h('ArrowDown', 'KeyS') ? 1 : 0)
  }
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    const t = e.target && e.target.closest ? e.target : null
    if (t && t.closest('#sa-bar, .about')) return
    const m = S.mode, code = e.code
    if (DIR[code]) {
      if (m !== 'menu' && m !== 'over') e.preventDefault()
      held.add(code)
      updKeys()
      if (m === 'play') hideHint()
      return
    }
    if (code === 'Space' && m === 'play') e.preventDefault()
    if (e.repeat) return
    const onBtn = t && t.closest('button, a')
    switch (code) {
      case 'KeyP':
        if (m === 'play') pauseGame()
        else if (m === 'paused') resumeGame()
        break
      case 'Escape':
        pauseGame()
        break
      case 'KeyM':
        toggleSound()
        break
      case 'KeyR':
        startRun()
        break
      case 'Space':
      case 'Enter':
      case 'NumpadEnter':
        if (m === 'play') {
          e.preventDefault()
          if (code === 'Space') doRoll()
          break
        }
        if (onBtn) return
        e.preventDefault()
        if (m === 'paused') resumeGame()
        else if (m !== 'dying') startRun()
        break
    }
  })
  window.addEventListener('keyup', (e) => {
    if (DIR[e.code]) {
      held.delete(e.code)
      updKeys()
    }
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (S.mode !== 'play' || (e.pointerType === 'mouse' && e.button !== 0)) return
    touch.id = e.pointerId
    touch.sx = e.clientX
    touch.sy = e.clientY
    touch.ox = touch.tx = S.x
    touch.oy = touch.ty = S.y
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch (err) {}
    hideHint()
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touch.id) return
    const k = (2 * XR) / Math.max(260, stage.clientWidth * 0.72)
    touch.tx = clamp(touch.ox + (e.clientX - touch.sx) * k, -XR, XR)
    touch.ty = clamp(touch.oy - (e.clientY - touch.sy) * k, YMIN, YMAX)
  })
  const endTouch = (e) => {
    if (e.pointerId === touch.id) touch.id = -1
  }
  canvas.addEventListener('pointerup', endTouch)
  canvas.addEventListener('pointercancel', endTouch)
  canvas.addEventListener('lostpointercapture', endTouch)

  ui.play.addEventListener('click', startRun)
  ui.take.addEventListener('click', startRun)
  ui.again.addEventListener('click', startRun)
  ui.restart.addEventListener('click', startRun)
  ui.resume.addEventListener('click', resumeGame)
  ui.menu.addEventListener('click', () => {
    toMenu()
    ui.play.focus({ preventScroll: true })
  })
  ui.pauseBtn.addEventListener('click', pauseGame)
  ui.sound.addEventListener('click', (e) => {
    toggleSound()
    if (e.detail > 0 && S.mode === 'play') ui.sound.blur()
  })
  ui.roll.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    doRoll()
  })
  ui.roll.addEventListener('click', (e) => {
    if (e.detail === 0) doRoll()
  })

  paintBest()
  resize()
  if (AUTOPLAY) startDemo()
  else toMenu()
}
