/**
 * High-efficiency Web Audio 2-way clinical sound engine for Fast2Care.
 * - Uses ONE shared master DynamicsCompressorNode bus (zero per-beep node leaks).
 * - Cleans up every oscillator on `onended` for 12-hour shift stability.
 * - Debounces rapid one-shot chimes (350ms cooldown) so batch events never overlap.
 */

let audioCtx: AudioContext | null = null
let masterBus: DynamicsCompressorNode | null = null
let alarmTimer: number | null = null
let alarmActive = false
let alarmMuted = false
let lastChimeMs = 0

function ensureAudioBus(): { ctx: AudioContext; bus: DynamicsCompressorNode } | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null

  if (!audioCtx) {
    audioCtx = new Ctor()
    masterBus = audioCtx.createDynamicsCompressor()
    masterBus.threshold.setValueAtTime(-12, audioCtx.currentTime)
    masterBus.knee.setValueAtTime(10, audioCtx.currentTime)
    masterBus.ratio.setValueAtTime(12, audioCtx.currentTime)
    masterBus.attack.setValueAtTime(0.002, audioCtx.currentTime)
    masterBus.release.setValueAtTime(0.08, audioCtx.currentTime)
    masterBus.connect(audioCtx.destination)
  }

  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {})
  }

  return masterBus ? { ctx: audioCtx, bus: masterBus } : null
}

export function unlockAudioContext(): void {
  ensureAudioBus()
}

function playToneNode(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  wave: OscillatorType,
  harmonicRatio = 2,
  harmonicMix = 0.35,
) {
  const audio = ensureAudioBus()
  if (!audio) return
  try {
    const { ctx, bus } = audio
    const now = ctx.currentTime + startOffsetSec

    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const overtoneGain = ctx.createGain()
    const gain = ctx.createGain()

    osc1.type = wave
    osc1.frequency.setValueAtTime(freq, now)
    osc2.type = wave === 'square' ? 'sawtooth' : 'sine'
    osc2.frequency.setValueAtTime(freq * harmonicRatio, now)

    overtoneGain.gain.setValueAtTime(harmonicMix, now)

    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012)
    gain.gain.setValueAtTime(gainPeak, now + Math.max(0.02, durationSec - 0.025))
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec)

    osc1.connect(gain)
    osc2.connect(overtoneGain)
    overtoneGain.connect(gain)
    gain.connect(bus)

    osc1.onended = () => {
      osc1.disconnect()
      osc2.disconnect()
      overtoneGain.disconnect()
      gain.disconnect()
    }

    osc1.start(now)
    osc2.start(now)
    osc1.stop(now + durationSec + 0.02)
    osc2.stop(now + durationSec + 0.02)
  } catch {
    // Ignore autoplay blocks until user interacts
  }
}

export function playLabUrgentAlarmBurst(): void {
  if (alarmMuted) return
  // Loud, piercing, hard-to-ignore 5-beep ER/pager siren for Lab & Radiology
  playToneNode(1396.91, 0.0, 0.16, 0.92, 'square', 1.5, 0.45)
  playToneNode(1975.53, 0.18, 0.16, 0.92, 'square', 1.5, 0.45)
  playToneNode(1396.91, 0.36, 0.16, 0.92, 'square', 1.5, 0.45)
  playToneNode(1975.53, 0.54, 0.16, 0.92, 'square', 1.5, 0.45)
  playToneNode(2217.46, 0.72, 0.28, 0.95, 'square', 1.5, 0.45)
}

export function playOneShotChime(kind: 'ready' | 'alert' | 'success'): void {
  if (alarmMuted) return
  const nowMs = Date.now()
  if (kind !== 'ready' && nowMs - lastChimeMs < 350) return
  lastChimeMs = nowMs

  if (kind === 'ready') {
    // Loud 2-burst rising chime for Reception & Admin when a test result is finalized
    playToneNode(659.25, 0, 0.2, 0.55, 'triangle', 2, 0.35)
    playToneNode(880, 0.16, 0.2, 0.55, 'triangle', 2, 0.35)
    playToneNode(1318.5, 0.32, 0.4, 0.58, 'triangle', 2, 0.35)

    playToneNode(659.25, 0.95, 0.2, 0.55, 'triangle', 2, 0.35)
    playToneNode(880, 1.11, 0.2, 0.55, 'triangle', 2, 0.35)
    playToneNode(1318.5, 1.27, 0.46, 0.58, 'triangle', 2, 0.35)
  } else if (kind === 'alert') {
    playToneNode(784, 0, 0.2, 0.48, 'triangle', 2, 0.32)
    playToneNode(1046.5, 0.18, 0.32, 0.5, 'triangle', 2, 0.32)
  } else {
    playToneNode(659.25, 0, 0.14, 0.32, 'sine', 2, 0.25)
    playToneNode(880, 0.12, 0.22, 0.34, 'sine', 2, 0.25)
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
