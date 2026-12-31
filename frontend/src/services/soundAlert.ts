/**
 * Loud, unmistakable 2-way Web Audio clinical sound alert engine for Fast2Care.
 * - Direction 1 (Reception -> Lab/Radiology & Admin): Loud continuous clinical alarm until sample is collected.
 * - Direction 2 (Lab/Radiology -> Reception & Admin): Loud double-burst chime when test results are finalized.
 * Works 100% offline & online on Windows, Mac, Android, and iOS.
 */

let audioCtx: AudioContext | null = null
let alarmTimer: number | null = null
let alarmActive = false
let alarmMuted = false

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!audioCtx) {
    audioCtx = new Ctor()
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

export function unlockAudioContext(): void {
  ensureContext()
}

function playHarmonicTone(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak = 0.52,
  wave: OscillatorType = 'triangle',
) {
  const ctx = ensureContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime + startOffsetSec

    // Primary oscillator (triangle cuts clearly through room noise)
    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const gain = ctx.createGain()

    osc1.type = wave
    osc1.frequency.setValueAtTime(freq, now)
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(freq * 2, now) // crisp octave overtone

    const overtoneGain = ctx.createGain()
    overtoneGain.gain.setValueAtTime(0.35, now)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)

    osc1.connect(gain)
    osc2.connect(overtoneGain)
    overtoneGain.connect(gain)
    gain.connect(ctx.destination)

    osc1.start(now)
    osc2.start(now)
    osc1.stop(now + durationSec + 0.03)
    osc2.stop(now + durationSec + 0.03)
  } catch {
    // Ignore autoplay restrictions until user interacts
  }
}

function playPiercingBeep(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak = 0.92,
) {
  const ctx = ensureContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime + startOffsetSec

    // DynamicsCompressor maximizes loudness cleanly without harsh digital clipping
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.setValueAtTime(-12, now)
    compressor.knee.setValueAtTime(10, now)
    compressor.ratio.setValueAtTime(12, now)
    compressor.attack.setValueAtTime(0.002, now)
    compressor.release.setValueAtTime(0.08, now)

    const oscSquare = ctx.createOscillator()
    const oscSaw = ctx.createOscillator()
    const gain = ctx.createGain()

    oscSquare.type = 'square'
    oscSquare.frequency.setValueAtTime(freq, now)

    oscSaw.type = 'sawtooth'
    oscSaw.frequency.setValueAtTime(freq * 1.5, now) // piercing fifth harmonic

    const sawGain = ctx.createGain()
    sawGain.gain.setValueAtTime(0.45, now)

    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01)
    gain.gain.setValueAtTime(gainPeak, now + Math.max(0.02, durationSec - 0.02))
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec)

    oscSquare.connect(gain)
    oscSaw.connect(sawGain)
    sawGain.connect(gain)
    gain.connect(compressor)
    compressor.connect(ctx.destination)

    oscSquare.start(now)
    oscSaw.start(now)
    oscSquare.stop(now + durationSec + 0.02)
    oscSaw.stop(now + durationSec + 0.02)
  } catch {
    // Ignore autoplay restrictions until user interacts
  }
}

export function playLabUrgentAlarmBurst(): void {
  if (alarmMuted) return
  // Loud, piercing, hard-to-ignore 5-beep ER/pager siren (cuts straight through lab equipment noise)
  playPiercingBeep(1396.91, 0.0, 0.16, 0.94)
  playPiercingBeep(1975.53, 0.18, 0.16, 0.94)
  playPiercingBeep(1396.91, 0.36, 0.16, 0.94)
  playPiercingBeep(1975.53, 0.54, 0.16, 0.94)
  playPiercingBeep(2217.46, 0.72, 0.28, 0.96)
}

export function playOneShotChime(kind: 'ready' | 'alert' | 'success'): void {
  if (kind === 'ready') {
    // Loud, unmistakable 2-burst rising clinical chime for Reception & Admin when a test is ready!
    // Burst 1
    playHarmonicTone(659.25, 0, 0.22, 0.54, 'triangle')
    playHarmonicTone(880, 0.16, 0.22, 0.54, 'triangle')
    playHarmonicTone(1318.5, 0.32, 0.42, 0.58, 'triangle')
    // Burst 2 (1.0s later so it's impossible to miss across a busy desk)
    playHarmonicTone(659.25, 1.0, 0.22, 0.54, 'triangle')
    playHarmonicTone(880, 1.16, 0.22, 0.54, 'triangle')
    playHarmonicTone(1318.5, 1.32, 0.5, 0.58, 'triangle')
  } else if (kind === 'alert') {
    playHarmonicTone(784, 0, 0.22, 0.48, 'triangle')
    playHarmonicTone(1046.5, 0.2, 0.34, 0.5, 'triangle')
  } else {
    playHarmonicTone(659.25, 0, 0.16, 0.32, 'sine')
    playHarmonicTone(880, 0.14, 0.24, 0.34, 'sine')
  }
}

export function startContinuousLabAlarm(): void {
  if (alarmActive) return
  alarmActive = true
  playLabUrgentAlarmBurst()
  alarmTimer = window.setInterval(() => {
    if (!alarmActive) return
    playLabUrgentAlarmBurst()
  }, 1900)
}

export function stopContinuousLabAlarm(): void {
  alarmActive = false
  if (alarmTimer !== null) {
    window.clearInterval(alarmTimer)
    alarmTimer = null
  }
}

export function setLabAlarmMuted(muted: boolean): void {
  alarmMuted = muted
}

export function isLabAlarmMuted(): boolean {
  return alarmMuted
}
