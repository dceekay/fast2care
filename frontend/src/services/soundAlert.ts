/**
 * Zero-dependency Web Audio clinical sound alert engine for Fast2Care.
 * - Continuous repeating two-tone chime for Lab/Radiology until pending samples are collected.
 * - Crisp one-shot chimes for Test Ready, MLS Review, Pharmacy Sale, and Audit alerts.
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

function playTone(freq: number, startOffsetSec: number, durationSec: number, gainPeak = 0.22) {
  const ctx = ensureContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime + startOffsetSec
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + durationSec + 0.02)
  } catch {
    // Ignore autoplay restrictions until user interacts
  }
}

function playLabUrgentDoubleChime() {
  if (alarmMuted) return
  // Distinct clinical double-ring (A5 -> D6 -> A5 -> D6)
  playTone(880, 0, 0.24, 0.26)
  playTone(1174.66, 0.22, 0.28, 0.26)
  playTone(880, 0.62, 0.24, 0.24)
  playTone(1174.66, 0.84, 0.34, 0.24)
}

export function playOneShotChime(kind: 'ready' | 'alert' | 'success'): void {
  if (kind === 'ready') {
    // Bright rising 3-note triad (C5 -> E5 -> G5) for Test Ready
    playTone(523.25, 0, 0.18, 0.2)
    playTone(659.25, 0.15, 0.18, 0.2)
    playTone(783.99, 0.3, 0.32, 0.22)
  } else if (kind === 'alert') {
    playTone(784, 0, 0.2, 0.22)
    playTone(987.77, 0.18, 0.26, 0.22)
  } else {
    playTone(659.25, 0, 0.14, 0.16)
    playTone(880, 0.12, 0.22, 0.18)
  }
}

export function startContinuousLabAlarm(): void {
  if (alarmActive) return
  alarmActive = true
  playLabUrgentDoubleChime()
  alarmTimer = window.setInterval(() => {
    if (!alarmActive) return
    playLabUrgentDoubleChime()
  }, 3500)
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
