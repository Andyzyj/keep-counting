'use strict'

// Run with node scripts/sound-assets.js after editing the shared sound model.
const fs = require('node:fs')
const path = require('node:path')
const { makeSample, sampleKinds, sampleVariants, sampleRate } = require('../sound')
const out = path.join(__dirname, '..', 'assets', 'audio')
fs.mkdirSync(out, { recursive: true })

function encodePcm(samples) {
  const wav = Buffer.alloc(44 + samples.length * 2)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((value, i) => wav.writeInt16LE(Math.round(value * 32767), 44 + i * 2))
  return wav
}

for (const kind of sampleKinds) {
  for (let variant = 0; variant < sampleVariants(kind); variant++) {
    const name = kind + (variant || '') + '.wav'
    fs.writeFileSync(path.join(out, name), encodePcm(makeSample(kind, variant)))
  }
}
