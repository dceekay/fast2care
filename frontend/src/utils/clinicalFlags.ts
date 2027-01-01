export type FlagLevel = 'normal' | 'low' | 'high' | 'critical' | 'abnormal' | 'none'

export type FieldEvaluation = {
  level: FlagLevel
  label: string
}

/**
 * Parses common clinical reference ranges such as:
 * - "12.0 - 17.5"
 * - "< 140" / "< 200"
 * - ">= 15" / "> 90"
 * And flags categorical reactive/positive values automatically.
 */
export function evaluateFieldValue(
  rawValue: string | number | boolean | undefined,
  referenceRange?: string,
  criticalRange?: { low?: number; high?: number },
): FieldEvaluation {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return { level: 'none', label: '' }
  }

  const str = String(rawValue).trim()
  const lower = str.toLowerCase()

  // Categorical clinical flags
  if (
    lower.includes('reactive') &&
    !lower.includes('non-reactive') &&
    !lower.includes('non reactive')
  ) {
    return { level: 'abnormal', label: 'Reactive' }
  }
  if (
    lower.includes('positive') &&
    !lower.includes('o positive') &&
    !lower.includes('a positive') &&
    !lower.includes('b positive') &&
    !lower.includes('ab positive') &&
    !lower.includes('rhesus') &&
    lower !== 'positive (+)'
  ) {
    return { level: 'abnormal', label: 'Positive' }
  }
  if (lower.includes('significant') || lower.includes('1:160') || lower.includes('1:320')) {
    return { level: 'high', label: 'Significant' }
  }

  const num = Number(str)
  if (!Number.isFinite(num)) return { level: 'none', label: '' }

  if (criticalRange?.low !== undefined && num <= criticalRange.low) {
    return { level: 'critical', label: 'CRITICAL LOW' }
  }
  if (criticalRange?.high !== undefined && num >= criticalRange.high) {
    return { level: 'critical', label: 'CRITICAL HIGH' }
  }
  if (!referenceRange) return { level: 'none', label: '' }

  const rangeMatch = referenceRange.match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/)
  if (rangeMatch) {
    const low = Number(rangeMatch[1])
    const high = Number(rangeMatch[2])
    if (num < low) return { level: 'low', label: 'LOW' }
    if (num > high) return { level: 'high', label: 'HIGH' }
    return { level: 'normal', label: 'Normal' }
  }

  const ltMatch = referenceRange.match(/<\s*=?\s*(\d+(?:\.\d+)?)/)
  if (ltMatch) {
    const cap = Number(ltMatch[1])
    return num > cap ? { level: 'high', label: 'HIGH' } : { level: 'normal', label: 'Normal' }
  }

  const gtMatch = referenceRange.match(/>\s*=?\s*(\d+(?:\.\d+)?)/)
  if (gtMatch) {
    const floor = Number(gtMatch[1])
    return num < floor ? { level: 'low', label: 'LOW' } : { level: 'normal', label: 'Normal' }
  }

  return { level: 'none', label: '' }
}
