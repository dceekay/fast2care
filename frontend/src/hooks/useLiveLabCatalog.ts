import { useEffect, useMemo, useState } from 'react'
import { LAB_TESTS, type LabDepartment, type LabTest, type TatBadge } from '../data/labTests'
import { TEMPLATES_UPDATED_EVENT, limsStore } from '../services/limsStore'
import type { LabTemplate } from '../types/lims'

const VALID_DEPTS: readonly LabDepartment[] = [
  'Haematology',
  'Chemical Pathology',
  'Microbiology',
  'Serology',
]

function normalizeDepartment(category: string): LabDepartment {
  if (VALID_DEPTS.includes(category as LabDepartment)) {
    return category as LabDepartment
  }
  const lower = category.toLowerCase()
  if (lower.includes('haem') || lower.includes('hem')) return 'Haematology'
  if (lower.includes('micro') || lower.includes('para')) return 'Microbiology'
  if (lower.includes('sero') || lower.includes('immuno')) return 'Serology'
  return 'Chemical Pathology'
}

function parseTat(label: string): { tatLabel: TatBadge; tatHours: number } {
  const upper = label.trim().toUpperCase()
  if (upper.includes('1HR') || upper === '1 HR') return { tatLabel: '1HR', tatHours: 1 }
  if (upper.includes('2HR')) return { tatLabel: '2HRS', tatHours: 2 }
  if (upper.includes('3HR')) return { tatLabel: '3HRS', tatHours: 3 }
  if (upper.includes('4HR')) return { tatLabel: '4HRS', tatHours: 4 }
  if (upper.includes('8HR')) return { tatLabel: '8HRS', tatHours: 8 }
  if (upper.includes('DAY')) return { tatLabel: '2DAYS', tatHours: 48 }
  return { tatLabel: '2HRS', tatHours: 2 }
}

/**
 * Live catalog synchronized with Admin custom prices & active templates from Lab Studio.
 */
export function useLiveLabCatalog() {
  const [templates, setTemplates] = useState<LabTemplate[]>(() => limsStore.listTemplates())

  useEffect(() => {
    const sync = () => setTemplates(limsStore.listTemplates())
    window.addEventListener(TEMPLATES_UPDATED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(TEMPLATES_UPDATED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const liveTests = useMemo<LabTest[]>(() => {
    const baseById = new Map(LAB_TESTS.map((item) => [item.id, item]))
    const result: LabTest[] = []

    for (const tpl of templates) {
      if (!tpl.isActive) continue
      const base = baseById.get(tpl.id)
      const parsedTat = parseTat(tpl.turnaroundTime)
      if (base) {
        result.push({
          ...base,
          code: tpl.code,
          name: tpl.name,
          department: normalizeDepartment(tpl.category),
          priceNaira: tpl.priceNgn,
          tatLabel: parsedTat.tatLabel,
          tatHours: parsedTat.tatHours,
        })
      } else {
        result.push({
          id: tpl.id,
          code: tpl.code,
          name: tpl.name,
          department: normalizeDepartment(tpl.category),
          tatLabel: parsedTat.tatLabel,
          tatHours: parsedTat.tatHours,
          priceNaira: tpl.priceNgn,
          specimenNote: tpl.notes || tpl.specimen,
          keywords: [tpl.name.toLowerCase(), tpl.code.toLowerCase(), tpl.category.toLowerCase()],
        })
      }
    }

    return result
  }, [templates])

  const priceById = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of liveTests) {
      map.set(item.id, item.priceNaira)
    }
    return map
  }, [liveTests])

  const priceRange = useMemo(() => {
    if (liveTests.length === 0) return { min: 1500, max: 15000 }
    let min = Infinity
    let max = 0
    for (const t of liveTests) {
      if (t.priceNaira > 0 && t.priceNaira < min) min = t.priceNaira
      if (t.priceNaira > max) max = t.priceNaira
    }
    return { min: Number.isFinite(min) ? min : 0, max }
  }, [liveTests])

  return { liveTests, priceById, priceRange, templates }
}
