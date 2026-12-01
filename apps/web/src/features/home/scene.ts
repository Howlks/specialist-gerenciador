// Drawing of the logo scene: orange dots orbit the cube (canvas behind and in front) and dashed lines
// connect the tags. Stops when the scene leaves the screen or the tab is hidden.
const COLOR = ['#F07B1F', '#FFB25E', '#C7570F']

interface Point { x: number; y: number; r: number; a: number; s: number; d: number; c: string }
interface Orbit { rx: number; ry: number; r: number; v: number; a: number; c: string; o: number; t: { x: number; y: number; b: boolean }[] }

export interface Scene { parar: () => void }

export function startScene(root: HTMLElement, back: HTMLCanvasElement, front: HTMLCanvasElement, cube: Element, onEnable: () => void): Scene {
  const bc = back.getContext('2d')
  const fc = front.getContext('2d')
  if (!bc || !fc) return { parar: () => undefined }
  let W = 0, H = 0, cx = 0, cy = 0, cw = 104, color = '#888', visible = true, on = false, frame = 0
  let points: Point[] = []
  let orbits: Orbit[] = []
  let lines: number[][] = []
  const start = performance.now()

  function measure() {
    const r = root.getBoundingClientRect()
    const c = cube.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    W = r.width; H = r.height; cw = c.width || 104
    cx = c.left - r.left + c.width / 2; cy = c.top - r.top + c.height / 2
    for (const cv of [back, front]) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    color = getComputedStyle(root).color
    lines = Array.from(root.querySelectorAll('[data-etiqueta] span'), (el) => {
      const b = el.getBoundingClientRect()
      const x = b.left - r.left + b.width / 2, y = b.top - r.top + b.height / 2
      const dx = cx - x, dy = cy - y, l = Math.sqrt(dx * dx + dy * dy) || 1
      return [x + (dx / l) * Math.min(b.width / 2 + 4, l), y + (dy / l) * Math.min(b.height / 2 + 4, l), x + (dx / l) * (l - cw * 0.6), y + (dy / l) * (l - cw * 0.6)]
    })
    points = Array.from({ length: 24 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.2 + 0.4, a: Math.random() * 0.25 + 0.06, s: Math.random() * 0.15 + 0.05, d: Math.random() * Math.PI * 2, c: COLOR[i % 3] }))
    orbits = [
      { k: 1.15, q: 0.34, r: 3.4, v: 0.012, a: 0, c: '#F07B1F', o: 0.75 },
      { k: 1, q: 0.27, r: 2.7, v: 0.009, a: 2.09, c: '#FFB25E', o: 0.65 },
      { k: 1.32, q: 0.42, r: 2.2, v: 0.007, a: 4.19, c: '#C7570F', o: 0.55 },
    ].map((o) => ({ rx: cw * o.k, ry: cw * o.q, r: o.r, v: o.v, a: o.a, c: o.c, o: o.o, t: [] }))
  }

  function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, c: string) {
    g.globalAlpha = alpha; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill()
  }

  function draw(b: CanvasRenderingContext2D, f: CanvasRenderingContext2D) {
    b.clearRect(0, 0, W, H); f.clearRect(0, 0, W, H)
    b.globalAlpha = 0.45; b.strokeStyle = color; b.lineWidth = 0.8; b.setLineDash([3, 4]); b.beginPath()
    for (const l of lines) { b.moveTo(l[0], l[1]); b.lineTo(l[2], l[3]) }
    b.stroke(); b.setLineDash([])
    for (const p of points) {
      p.x += Math.cos(p.d) * p.s; p.y += Math.sin(p.d) * p.s; p.d += (Math.random() - 0.5) * 0.03
      if (p.x < -5) p.x = W + 5; if (p.x > W + 5) p.x = -5; if (p.y < -5) p.y = H + 5; if (p.y > H + 5) p.y = -5
      dot(b, p.x, p.y, p.r, p.a, p.c)
    }
    for (const o of orbits) {
      o.a += o.v
      const x = cx + Math.cos(o.a) * o.rx, y = cy + Math.sin(o.a) * o.ry, inFront = Math.sin(o.a) > 0
      o.t.push({ x, y, b: !inFront }); if (o.t.length > 26) o.t.shift()
      o.t.slice(0, -1).forEach((q, i) => { const fr = i / o.t.length; dot(q.b ? b : f, q.x, q.y, o.r * (0.3 + fr * 0.5), fr * o.o * 0.35, o.c) })
      const g = inFront ? f : b
      dot(g, x, y, o.r * 3, o.o * 0.15, o.c); dot(g, x, y, o.r, o.o, o.c)
    }
    b.globalAlpha = 1; f.globalAlpha = 1
  }

  function step() {
    frame = requestAnimationFrame(step)
    if (!visible || performance.now() - start < 2300) return
    if (!on) { on = true; onEnable() }
    draw(bc!, fc!)
  }

  measure()
  const ro = new ResizeObserver(measure)
  ro.observe(root)
  const io = new IntersectionObserver((e) => { visible = e[0]?.isIntersecting ?? true })
  io.observe(root)
  const tab = () => { visible = !document.hidden }
  document.addEventListener('visibilitychange', tab)
  const theme = matchMedia('(prefers-color-scheme: dark)')
  const changeTheme = () => { color = getComputedStyle(root).color }
  theme.addEventListener('change', changeTheme)
  frame = requestAnimationFrame(step)
  return {
    parar() {
      cancelAnimationFrame(frame); ro.disconnect(); io.disconnect()
      document.removeEventListener('visibilitychange', tab); theme.removeEventListener('change', changeTheme)
    },
  }
}
