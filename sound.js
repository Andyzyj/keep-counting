'use strict'

// All pitched elements have been removed from the paper path. Different parts
// of a stroke excite different bands of the same strip of filtered noise.
const SAMPLE_RATE = 22050
const TAU = Math.PI * 2
const DURATION = { press: .062, feed: .132, note: .125, bundle: .215, upgrade: .24, boost: .245, skill: .17, receipt: .32, motor: 1, jam: .19, extract: .22 }
const KIND = Object.keys(DURATION)
const sampleVariants = kind => kind === 'feed' || kind === 'note' ? 3 : 1

function acousticFilter(type, hz, q) {
  const angle = TAU * hz / SAMPLE_RATE
  const cosine = Math.cos(angle)
  const alpha = Math.sin(angle) / (2 * q)
  const normal = 1 / (1 + alpha)
  const b0 = (type === 'band' ? alpha : (1 + cosine) / 2) * normal
  const b1 = type === 'band' ? 0 : -(1 + cosine) * normal
  const b2 = type === 'band' ? -b0 : b0
  const a1 = -2 * cosine * normal, a2 = (1 - alpha) * normal
  let z1 = 0, z2 = 0
  return input => {
    const out = b0 * input + z1
    z1 = input * b1 - a1 * out + z2
    z2 = input * b2 - a2 * out
    return out
  }
}

// A gradual approach and a short release form a brush stroke rather than an impact.
function stroke(t, start, rise, fall) {
  const age = t - start
  if (age < 0 || age > rise + fall) return 0
  const u = age < rise ? age / rise : 1 - (age - rise) / fall
  return u * u * (3 - 2 * u)
}

function makeSample(kind, variant) {
  const loop = kind === 'motor'
  const length = Math.round(DURATION[kind] * SAMPLE_RATE)
  const overlap = loop ? Math.round(.014 * SAMPLE_RATE) : 0
  const sample = new Float32Array(length + overlap)
  let seed = 92371 + KIND.indexOf(kind) * 283 + variant * 867
  const size = [1, .93, 1.06][variant] || 1
  const lift = acousticFilter('high', 750, .72)
  const fibre = acousticFilter('band', 1450 / size, .95)
  const edge = acousticFilter('band', 2740 / size, 1.18)
  const air = acousticFilter('band', 4400 / size, 1.30)
  for (let i = 0; i < sample.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const source = lift(seed / 2147483648 - 1)
    const f = fibre(source), e = edge(source), a = air(source)
    const t = i / SAMPLE_RATE / size
    // Tiny variations in friction break up a continuous hiss between edges.
    const friction = .88 + .075 * Math.sin(TAU * 57 * t) + .045 * Math.sin(TAU * 113 * t + 1.2)
    const slide = (.94 * f + .50 * e + .12 * a) * friction
    const rim = (.28 * f + .92 * e + .38 * a) * friction
    let v = 0
    switch (kind) {
      case 'press':
        v = .47 * slide * stroke(t, 0, .009, .029)
        break
      case 'feed':
        v = .85 * slide * stroke(t, 0, .032, .046)
        v += .67 * rim * stroke(t, .028, .022, .060)
        break
      case 'note':
        v = .72 * slide * stroke(t, 0, .021, .040)
        v += 1.03 * rim * stroke(t, .016, .024, .046)
        v += .30 * rim * stroke(t, .058, .003, .021)
        break
      case 'bundle':
        v = .76 * slide * stroke(t, 0, .021, .060)
        v += rim * (.79 * stroke(t, .019, .008, .038) + .52 * stroke(t, .060, .008, .035) + .34 * stroke(t, .111, .009, .047))
        break
      case 'boost':
        v = slide * (.84 * stroke(t, 0, .018, .044) + .71 * stroke(t, .077, .014, .037))
        v += rim * (.62 * stroke(t, .145, .010, .032) + .42 * stroke(t, .190, .008, .033))
        break
      case 'upgrade':
      case 'skill':
        v = .9 * slide * stroke(t, 0, .009, .042)
        v += .86 * rim * stroke(t, kind === 'upgrade' ? .077 : .062, .006, .037)
        if (kind === 'upgrade') v += .60 * slide * stroke(t, .145, .008, .050)
        break
      case 'receipt':
        v = .74 * slide * stroke(t, 0, .045, .093)
        v += rim * (.57 * stroke(t, .084, .027, .075) + .63 * stroke(t, .202, .015, .076))
        break
      case 'jam':
        v = slide * (.83 * stroke(t, 0, .009, .045) + .67 * stroke(t, .064, .008, .037))
        v += .94 * rim * stroke(t, .135, .003, .021)
        break
      case 'extract':
        v = slide * stroke(t, 0, .065, .081) * (.77 + .22 * Math.sin(t * TAU * 32))
        v += .88 * rim * stroke(t, .14, .006, .034)
        break
      case 'motor': {
        // The loop is a quiet overlapping sequence of paper edges. Lower speeds
        // stay discrete; at higher speeds only the gaps between edges fill in.
        const phase = (t * 11 + .045 * Math.sin(TAU * 3 * t)) % 1
        const flutter = stroke(phase, .035, .215, .44)
        v = (.50 * f + .41 * e + .09 * a) * (.08 + .78 * flutter)
        break
      }
    }
    sample[i] = Math.tanh(v * 1.22) * .84
  }
  for (let i = 0; i < overlap; i++) {
    const blend = i / overlap
    sample[i] = sample[length + i] * (1 - blend) + sample[i] * blend
  }
  return sample.subarray(0, length)
}

function graphAudio(context) {
  const cache = new Map()
  const active = new Set()
  function bufferFor(kind, variant) {
    const key = kind + variant
    if (!cache.has(key)) {
      const raw = makeSample(kind, variant)
      const buffer = context.createBuffer(1, raw.length, SAMPLE_RATE)
      buffer.getChannelData(0).set(raw)
      cache.set(key, buffer)
    }
    return cache.get(key)
  }
  function stop(voice) {
    if (!voice || !active.has(voice)) return
    active.delete(voice)
    try { voice.source.stop() } catch (_) {}
    disconnect(voice)
  }
  function disconnect(voice) {
    try { voice.source.disconnect(); voice.gain.disconnect() } catch (_) {}
  }
  function play(kind, variant, level, loop) {
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = bufferFor(kind, variant)
    source.loop = !!loop
    gain.gain.value = level
    source.connect(gain)
    gain.connect(context.destination)
    const voice = { source, gain, kind }
    source.onended = () => { if (active.delete(voice)) disconnect(voice) }
    active.add(voice)
    try { source.start(0) } catch (error) { stop(voice); throw error }
    return voice
  }
  return {
    active, play, stop,
    tune(voice, volume, speed) {
      voice.gain.gain.value = volume
      if (voice.source.playbackRate) voice.source.playbackRate.value = speed
    },
    resume() { if (context.resume) ignorePromise(context.resume()) },
    suspend() { if (context.suspend) ignorePromise(context.suspend()) }
  }
}

function ignorePromise(value) {
  if (value && typeof value.catch === 'function') value.catch(() => {})
}

function nativeAudio(wx) {
  const pool = new Map()
  const active = new Set()
  function play(kind, variant, level, loop) {
    const key = kind + variant
    const slots = pool.get(key) || []
    let voice = slots.find(item => !active.has(item))
    if (!voice && slots.length < (kind === 'note' ? 2 : 1)) {
      const audio = wx.createInnerAudioContext()
      voice = { audio, kind }
      audio.onEnded(() => active.delete(voice))
      if (audio.onError) audio.onError(() => active.delete(voice))
      audio.src = 'assets/audio/' + kind + (variant || '') + '.wav'
      slots.push(voice)
      pool.set(key, slots)
    }
    if (!voice) return null
    voice.audio.loop = !!loop
    voice.audio.volume = level
    active.add(voice)
    try { voice.audio.play() } catch (error) { active.delete(voice); throw error }
    return voice
  }
  return {
    active, play,
    stop(voice) {
      if (!voice || !active.delete(voice)) return
      try { voice.audio.stop() } catch (_) {}
    },
    tune(voice, volume, speed) {
      voice.audio.volume = volume
      // Older WeChat versions support volume while ignoring playbackRate.
      try { voice.audio.playbackRate = speed } catch (_) {}
    },
    resume() {}, suspend() {}
  }
}

function createSound(platform = {}) {
  const wx = platform.wx
  let engine, motor, unlocked = false, enabled = true, haptics = true, hidden = false
  let lastVibration = -Infinity, speed = 0, loudness = -1, motorSpeed = -1
  const lastHit = Object.create(null)
  const variations = { note: 0, feed: 0 }
  function createEngine() {
    try {
      let context
      if (wx && wx.createWebAudioContext) context = wx.createWebAudioContext()
      else if (!wx && typeof window !== 'undefined') {
        const Factory = window.AudioContext || window.webkitAudioContext
        if (Factory) context = new Factory()
      }
      if (context && context.createBufferSource && context.createBuffer && context.createGain) {
        context.createBuffer(1, 1, SAMPLE_RATE).getChannelData(0)[0] = 0
        return graphAudio(context)
      }
    } catch (_) {}
    if (wx && wx.createInnerAudioContext) return nativeAudio(wx)
    return null
  }
  function vibrate(kind, now) {
    if (!haptics || now - lastVibration < 300) return
    if (kind === 'press' && lastVibration !== -Infinity) return
    if (!['press', 'bundle', 'upgrade', 'skill', 'boost', 'jam', 'extract'].includes(kind)) return
    lastVibration = now
    try {
      const firm = kind === 'bundle' || kind === 'jam'
      if (wx && wx.vibrateShort) wx.vibrateShort({ type: firm ? 'medium' : 'light', fail() {} })
      else if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(firm ? 20 : 10)
    } catch (_) {}
  }
  function killMotor() {
    if (motor) engine.stop(motor)
    motor = null
    loudness = -1
    motorSpeed = -1
  }
  function hush() {
    if (!engine) return
    killMotor()
    for (const voice of Array.from(engine.active)) engine.stop(voice)
    try { engine.suspend() } catch (_) {}
  }
  function wake() {
    if (!unlocked || hidden || !enabled) return
    engine = engine || createEngine()
    if (engine) { try { engine.resume() } catch (_) {} }
  }
  const gains = { press: .20, feed: .44, note: .53, bundle: .56, upgrade: .49, boost: .44, skill: .46, receipt: .51, jam: .51, extract: .56 }
  const gaps = { press: 80, feed: 85, note: 70, bundle: 180, upgrade: 100, boost: 160, skill: 100, receipt: 220, jam: 200, extract: 55 }
  return {
    unlock() {
      unlocked = true
      wake()
    },
    hit(kind) {
      if (hidden || !unlocked || !Object.prototype.hasOwnProperty.call(gains, kind)) return
      const now = Date.now()
      vibrate(kind, now)
      if (!enabled || !engine) return
      let gap = gaps[kind]
      if (kind === 'feed' && speed > 5) gap = 150
      if (kind === 'note' && speed > 12) gap = 112
      if (lastHit[kind] !== undefined && now - lastHit[kind] < gap) return
      lastHit[kind] = now
      if (engine.active.size >= 6) {
        if (['note', 'feed', 'press'].includes(kind)) return
        const shortVoice = Array.from(engine.active).find(v => ['note', 'feed', 'press'].includes(v.kind))
        if (!shortVoice) return
        engine.stop(shortVoice)
      }
      const variant = Object.prototype.hasOwnProperty.call(variations, kind) ? variations[kind]++ % sampleVariants(kind) : 0
      let level = gains[kind]
      if (speed > 8 && (kind === 'note' || kind === 'feed')) level *= .68
      // Exit and next intake often share a frame. Let the exiting edge speak.
      if (kind === 'feed' && now - lastHit.note < 45) level *= .38
      try { engine.play(kind, variant, level, false) } catch (_) {}
    },
    tick({ rate = 0, running = false, boost = false } = {}) {
      speed = Math.max(0, Number(rate) || 0)
      if (!engine || !enabled || !unlocked || hidden) return
      if (!running || speed < 3) { killMotor(); return }
      const intensity = Math.min(1, (speed - 3) / 17)
      const volume = .13 + intensity * .17 + (boost ? .015 : 0)
      const pitch = .68 + intensity * .54 + (boost ? .035 : 0)
      try {
        if (!motor || !engine.active.has(motor)) motor = engine.play('motor', 0, volume, true)
        if (motor && (Math.abs(volume - loudness) + Math.abs(pitch - motorSpeed) > .008)) {
          engine.tune(motor, volume, pitch)
          loudness = volume
          motorSpeed = pitch
        }
      } catch (_) { killMotor() }
    },
    setEnabled(value) { enabled = !!value; if (enabled) wake(); else hush() },
    setHaptics(value) { haptics = !!value },
    suspend() { hidden = true; hush() },
    resume() { hidden = false; wake() }
  }
}

module.exports = { createSound, makeSample, sampleVariants, sampleKinds: KIND, sampleRate: SAMPLE_RATE }
