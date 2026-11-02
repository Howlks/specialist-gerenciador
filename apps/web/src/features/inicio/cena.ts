// Desenho da cena do logo: bolinhas laranja orbitam o cubo (canvas atrás e na frente) e linhas tracejadas
// ligam as etiquetas. Para quando a cena sai da tela ou a aba fica escondida.
const COR = ['#F07B1F', '#FFB25E', '#C7570F']

interface Ponto { x: number; y: number; r: number; a: number; s: number; d: number; c: string }
interface Orbita { rx: number; ry: number; r: number; v: number; a: number; c: string; o: number; t: { x: number; y: number; b: boolean }[] }

export interface Cena { parar: () => void }

export function iniciarCena(raiz: HTMLElement, atras: HTMLCanvasElement, frente: HTMLCanvasElement, cubo: Element, aoLigar: () => void): Cena {
  const bc = atras.getContext('2d')
  const fc = frente.getContext('2d')
  if (!bc || !fc) return { parar: () => undefined }
  let W = 0, H = 0, cx = 0, cy = 0, cw = 104, cor = '#888', visivel = true, ligada = false, quadro = 0
  let pontos: Ponto[] = []
  let orbitas: Orbita[] = []
  let linhas: number[][] = []
  const inicio = performance.now()

  function medir() {
    const r = raiz.getBoundingClientRect()
    const c = cubo.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    W = r.width; H = r.height; cw = c.width || 104
    cx = c.left - r.left + c.width / 2; cy = c.top - r.top + c.height / 2
    for (const cv of [atras, frente]) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    cor = getComputedStyle(raiz).color
    linhas = Array.from(raiz.querySelectorAll('[data-etiqueta] span'), (el) => {
      const b = el.getBoundingClientRect()
      const x = b.left - r.left + b.width / 2, y = b.top - r.top + b.height / 2
      const dx = cx - x, dy = cy - y, l = Math.sqrt(dx * dx + dy * dy) || 1
      return [x + (dx / l) * Math.min(b.width / 2 + 4, l), y + (dy / l) * Math.min(b.height / 2 + 4, l), x + (dx / l) * (l - cw * 0.6), y + (dy / l) * (l - cw * 0.6)]
    })
    pontos = Array.from({ length: 24 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.2 + 0.4, a: Math.random() * 0.25 + 0.06, s: Math.random() * 0.15 + 0.05, d: Math.random() * Math.PI * 2, c: COR[i % 3] }))
    orbitas = [
      { k: 1.15, q: 0.34, r: 3.4, v: 0.012, a: 0, c: '#F07B1F', o: 0.75 },
      { k: 1, q: 0.27, r: 2.7, v: 0.009, a: 2.09, c: '#FFB25E', o: 0.65 },
      { k: 1.32, q: 0.42, r: 2.2, v: 0.007, a: 4.19, c: '#C7570F', o: 0.55 },
    ].map((o) => ({ rx: cw * o.k, ry: cw * o.q, r: o.r, v: o.v, a: o.a, c: o.c, o: o.o, t: [] }))
  }

  function bolinha(g: CanvasRenderingContext2D, x: number, y: number, r: number, alfa: number, c: string) {
    g.globalAlpha = alfa; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill()
  }

  function desenhar(b: CanvasRenderingContext2D, f: CanvasRenderingContext2D) {
    b.clearRect(0, 0, W, H); f.clearRect(0, 0, W, H)
    b.globalAlpha = 0.45; b.strokeStyle = cor; b.lineWidth = 0.8; b.setLineDash([3, 4]); b.beginPath()
    for (const l of linhas) { b.moveTo(l[0], l[1]); b.lineTo(l[2], l[3]) }
    b.stroke(); b.setLineDash([])
    for (const p of pontos) {
      p.x += Math.cos(p.d) * p.s; p.y += Math.sin(p.d) * p.s; p.d += (Math.random() - 0.5) * 0.03
      if (p.x < -5) p.x = W + 5; if (p.x > W + 5) p.x = -5; if (p.y < -5) p.y = H + 5; if (p.y > H + 5) p.y = -5
      bolinha(b, p.x, p.y, p.r, p.a, p.c)
    }
    for (const o of orbitas) {
      o.a += o.v
      const x = cx + Math.cos(o.a) * o.rx, y = cy + Math.sin(o.a) * o.ry, naFrente = Math.sin(o.a) > 0
      o.t.push({ x, y, b: !naFrente }); if (o.t.length > 26) o.t.shift()
      o.t.slice(0, -1).forEach((q, i) => { const fr = i / o.t.length; bolinha(q.b ? b : f, q.x, q.y, o.r * (0.3 + fr * 0.5), fr * o.o * 0.35, o.c) })
      const g = naFrente ? f : b
      bolinha(g, x, y, o.r * 3, o.o * 0.15, o.c); bolinha(g, x, y, o.r, o.o, o.c)
    }
    b.globalAlpha = 1; f.globalAlpha = 1
  }

  function passo() {
    quadro = requestAnimationFrame(passo)
    if (!visivel || performance.now() - inicio < 2300) return
    if (!ligada) { ligada = true; aoLigar() }
    desenhar(bc!, fc!)
  }

  medir()
  const ro = new ResizeObserver(medir)
  ro.observe(raiz)
  const io = new IntersectionObserver((e) => { visivel = e[0]?.isIntersecting ?? true })
  io.observe(raiz)
  const aba = () => { visivel = !document.hidden }
  document.addEventListener('visibilitychange', aba)
  const tema = matchMedia('(prefers-color-scheme: dark)')
  const mudarTema = () => { cor = getComputedStyle(raiz).color }
  tema.addEventListener('change', mudarTema)
  quadro = requestAnimationFrame(passo)
  return {
    parar() {
      cancelAnimationFrame(quadro); ro.disconnect(); io.disconnect()
      document.removeEventListener('visibilitychange', aba); tema.removeEventListener('change', mudarTema)
    },
  }
}
