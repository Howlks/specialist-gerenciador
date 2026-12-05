// Vésper sound: every effect is synthesized with WebAudio (no sound files). It stays off until the player turns it on,
// and the AudioContext is only created from that click, so the browser never blocks it.
export class Sound {
  constructor() {
    this.on = false
    this.ctx = null
  }

  ensure() {
    if (this.ctx) return this.ctx
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    const c = (this.ctx = new AC())
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.connect(c.destination)
    this.out = c.createGain()
    this.out.gain.value = 0.6
    this.out.connect(comp)
    // one second of white noise, reused by the wind bed and the whooshes
    const len = c.sampleRate
    this.noise = c.createBuffer(1, len, c.sampleRate)
    const d = this.noise.getChannelData(0)
    let s = 7
    for (let i = 0; i < len; i++) {
      s = (s * 16807) % 2147483647
      d[i] = (s / 2147483647) * 2 - 1
    }
    const src = c.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    this.windF = c.createBiquadFilter()
    this.windF.type = 'lowpass'
    this.windF.frequency.value = 300
    this.windG = c.createGain()
    this.windG.gain.value = 0
    src.connect(this.windF).connect(this.windG).connect(this.out)
    src.start()
    return c
  }

  set(v) {
    this.on = v
    if (v) {
      const c = this.ensure()
      if (c && c.state === 'suspended') c.resume()
      this.ui()
    } else if (this.ctx) {
      this.windG.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05)
    }
  }

  /** Soft wind that follows the flight speed; level 0 silences it. */
  wind(level, speed) {
    if (!this.on || !this.ctx) return
    const t = this.ctx.currentTime
    this.windG.gain.setTargetAtTime(level * 0.06, t, 0.25)
    this.windF.frequency.setTargetAtTime(220 + speed * 16, t, 0.3)
  }

  tone(freq, dur, type = 'sine', vol = 0.2, when = 0, slideTo = 0) {
    if (!this.on || !this.ctx) return
    const c = this.ctx
    const t = c.currentTime + when
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(this.out)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  whoosh(dur, f0, f1, vol, type = 'bandpass', q = 1.4) {
    if (!this.on || !this.ctx) return
    const c = this.ctx
    const t = c.currentTime
    const src = c.createBufferSource()
    src.buffer = this.noise
    const f = c.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0, t)
    f.frequency.exponentialRampToValueAtTime(f1, t + dur)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(f).connect(g).connect(this.out)
    src.start(t, Math.random() * 0.5)
    src.stop(t + dur + 0.05)
  }

  /** A pentatonic chime that climbs with the chain of shards. */
  collect(n) {
    const scale = [0, 2, 4, 7, 9]
    const k = Math.min(Math.max(n - 1, 0), 12)
    const semi = scale[k % 5] + 12 * Math.floor(k / 5)
    const f = 587.33 * Math.pow(2, semi / 12)
    this.tone(f, 0.5, 'sine', 0.14)
    this.tone(f * 2, 0.28, 'triangle', 0.035, 0.012)
  }
  near() {
    this.whoosh(0.42, 2600, 520, 0.2)
  }
  hit() {
    this.tone(150, 0.5, 'sine', 0.32, 0, 42)
    this.whoosh(0.32, 1100, 180, 0.22, 'lowpass', 0.8)
  }
  roll() {
    this.whoosh(0.38, 420, 2400, 0.14)
  }
  start() {
    this.tone(392, 0.35, 'sine', 0.1)
    this.tone(587.33, 0.6, 'sine', 0.1, 0.13)
  }
  over() {
    ;[523.25, 392, 293.66].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.1, i * 0.17))
  }
  ui() {
    this.tone(880, 0.12, 'sine', 0.06)
  }
}
