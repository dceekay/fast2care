import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../context/useLanguage'
import {
  LAB_DEPARTMENTS,
  formatEstimatedTurnaround,
  formatNaira,
  type LabDepartment,
  type LabTest,
} from '../../data/labTests'
import { SITE_INFO, buildWhatsappHref } from '../../data/siteInfo'
import { getCopy } from '../../data/translations'
import { useLiveLabCatalog } from '../../hooks/useLiveLabCatalog'
import { copyTextToClipboard } from '../../utils/clipboard'
import { Icon } from '../ui/Icon'

type DepartmentFilter = 'All Tests' | LabDepartment

const QUICK_SEARCH_CHIPS = [
  { label: 'Malaria & Typhoid', query: 'malaria' },
  { label: 'Pre-Marital', query: 'marriage' },
  { label: 'Sugar / Diabetes', query: 'diabetes' },
  { label: 'Hepatitis', query: 'hepatitis' },
] as const

type NeedBundle = {
  id: string
  titleEn: string
  titleHa: string
  subEn: string
  subHa: string
  testIds: readonly string[]
  prepTag?: string
}

const SYMPTOM_BUNDLES: readonly NeedBundle[] = [
  {
    id: 'fever',
    titleEn: 'Fever & Body Ache',
    titleHa: 'Zazzaɓi & Ciwon Jiki',
    subEn: 'MP & Widal + Full Blood Count',
    subHa: 'Gwajin Malaria, Typhoid + FBC',
    testIds: ['mp-widal', 'fbc'],
  },
  {
    id: 'ulcer',
    titleEn: 'Stomach Burn / Ulcer',
    titleHa: 'Ciwon Ciki / Ulcer',
    subEn: 'H. Pylori + Stool Check',
    subHa: 'Gwajin Ulcer (H. Pylori) + Stool',
    testIds: ['h-pylori', 'stool-mcs'],
  },
  {
    id: 'marriage',
    titleEn: 'Getting Married',
    titleHa: 'Shirin Aure',
    subEn: 'Pre-Marital Screening Package',
    subHa: 'Genotype, Blood Group & Cututtuka',
    testIds: ['pre-marital-screening'],
  },
  {
    id: 'sugar',
    titleEn: 'Sugar & Cholesterol',
    titleHa: 'Suga & Kitse',
    subEn: 'Fasting Sugar + Lipid Profile',
    subHa: 'Gwajin Suga (FBS) + Lipid',
    testIds: ['fbs', 'lipid-profile'],
    prepTag: '8–10h Fast',
  },
] as const

const FASTING_TEST_IDS = new Set(['fbs', 'lipid-profile', 'ogtt'])
const CULTURE_TEST_IDS = new Set(['urine-mcs', 'stool-mcs', 'hvs-mcs', 'wound-swab-mcs'])

function getTatToneClass(test: LabTest): string {
  if (test.tatLabel === '1HR') return 'tat-badge tat-express-1h'
  if (test.tatHours <= 2) return 'tat-badge tat-fast-2h'
  if (test.tatHours <= 4) return 'tat-badge tat-same-day'
  return 'tat-badge tat-extended'
}

type LabCatalogProps = {
  selectedIds: readonly string[]
  onToggleTest: (id: string) => void
  onAddTests: (ids: readonly string[]) => void
  onClearTests: () => void
}

export function LabCatalog({
  selectedIds,
  onToggleTest,
  onAddTests,
  onClearTests,
}: LabCatalogProps) {
  const { lang } = useLanguage()
  const t = getCopy(lang).catalog
  const { liveTests, priceRange } = useLiveLabCatalog()

  const [activeDept, setActiveDept] = useState<DepartmentFilter>('All Tests')
  const [expressOnly, setExpressOnly] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [showAllUnfiltered, setShowAllUnfiltered] = useState(false)
  const [copiedEstimate, setCopiedEstimate] = useState(false)

  const departmentCounts = useMemo(() => {
    const counts: Record<DepartmentFilter, number> = {
      'All Tests': liveTests.length,
      Haematology: 0,
      'Chemical Pathology': 0,
      Microbiology: 0,
      Serology: 0,
    }
    for (const test of liveTests) {
      counts[test.department] += 1
    }
    return counts
  }, [liveTests])

  const expressTotalCount = useMemo(
    () => liveTests.filter((test) => test.tatHours <= 2).length,
    [liveTests],
  )

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const isDefaultOverview =
    activeDept === 'All Tests' && !expressOnly && normalizedQuery.length === 0

  const filteredTests = useMemo(() => {
    return liveTests.filter((test) => {
      if (activeDept !== 'All Tests' && test.department !== activeDept) {
        return false
      }
      if (expressOnly && test.tatHours > 2) {
        return false
      }
      if (normalizedQuery.length > 0) {
        const haystack = [
          test.name,
          test.code,
          test.department,
          test.specimenNote,
          ...test.keywords,
        ]
          .join(' ')
          .toLowerCase()
        return haystack.includes(normalizedQuery)
      }
      return true
    })
  }, [liveTests, activeDept, expressOnly, normalizedQuery])

  const displayedTests = useMemo(() => {
    if (isDefaultOverview && !showAllUnfiltered) {
      const popular = liveTests.filter((test) => test.popular)
      return popular.length > 0 ? popular : liveTests.slice(0, 12)
    }
    return filteredTests
  }, [liveTests, filteredTests, isDefaultOverview, showAllUnfiltered])

  const selectedTests = useMemo(() => {
    if (selectedIds.length === 0) return []
    const idSet = new Set(selectedIds)
    return liveTests.filter((test) => idSet.has(test.id))
  }, [liveTests, selectedIds])

  const estimateStats = useMemo(() => {
    let totalNaira = 0
    let maxHours = 0
    let needsFasting = false
    let hasCulture = false
    for (const item of selectedTests) {
      totalNaira += item.priceNaira
      if (item.tatHours > maxHours) {
        maxHours = item.tatHours
      }
      if (FASTING_TEST_IDS.has(item.id)) needsFasting = true
      if (CULTURE_TEST_IDS.has(item.id)) hasCulture = true
    }
    return {
      count: selectedTests.length,
      totalNaira,
      turnaroundWindow: maxHours > 0 ? formatEstimatedTurnaround(maxHours) : '—',
      needsFasting,
      hasCulture,
    }
  }, [selectedTests])

  const toggleTestInEstimate = (id: string) => {
    onToggleTest(id)
    setCopiedEstimate(false)
  }

  const clearEstimate = () => {
    onClearTests()
    setCopiedEstimate(false)
  }

  const resetFilters = () => {
    setActiveDept('All Tests')
    setExpressOnly(false)
    setSearchQuery('')
  }

  const buildEstimateLines = () => [
    'Hello Fast2Care, I would like to book these tests:',
    ...selectedTests.map(
      (test, idx) => `${idx + 1}. ${test.name} (${test.tatLabel}) - ${formatNaira(test.priceNaira)}`,
    ),
    `Total: ${formatNaira(estimateStats.totalNaira)} for ${estimateStats.count} ${
      estimateStats.count === 1 ? 'test' : 'tests'
    }`,
    `Ready in ${estimateStats.turnaroundWindow}`,
  ]

  const handleCopyEstimate = async () => {
    if (selectedTests.length === 0) return
    const lines = [
      ...buildEstimateLines(),
      `Fast2Care: ${SITE_INFO.shortLocation}`,
      `Phone: ${SITE_INFO.primaryPhoneDisplay} / ${SITE_INFO.secondaryPhoneDisplay}`,
    ]
    const ok = await copyTextToClipboard(lines.join('\n'))
    if (ok) {
      setCopiedEstimate(true)
      window.setTimeout(() => setCopiedEstimate(false), 2600)
    }
  }

  return (
    <section
      className="catalog-section"
      id="price-list"
      aria-labelledby="catalog-heading"
    >
      <div className="container">
        <div className="catalog-header" data-reveal="up">
          <div>
            <p className="kicker-line">
              <span>{t.kicker}</span>
            </p>
            <h2 id="catalog-heading">{t.heading}</h2>
            <p className="catalog-subtitle">{t.subtitle}</p>
          </div>

          <div className="catalog-stat-callout">
            <div className="callout-metric">
              <span className="mono-num callout-big">{formatNaira(priceRange.min)}</span>
              <span className="callout-sep">to</span>
              <span className="mono-num callout-big">{formatNaira(priceRange.max)}</span>
            </div>
            <p>
              Walk-in prices · <strong>{expressTotalCount} tests</strong> ready in{' '}
              <span className="mono-num">1–2 hrs</span>
            </p>
          </div>
        </div>

        {/* "Not Sure Which Test?" 3-Tap Symptom-to-Test Helper */}
        <div className="need-helper-shell" data-reveal="up">
          <p className="need-helper-label">{t.helperTitle}</p>
          <div className="need-bundles-grid">
            {SYMPTOM_BUNDLES.map((bundle) => {
              const bundleTests = liveTests.filter((test) => bundle.testIds.includes(test.id))
              const bundleTotal = bundleTests.reduce((sum, item) => sum + item.priceNaira, 0)
              const allIncluded = bundle.testIds.every((id) => selectedIds.includes(id))

              return (
                <button
                  key={bundle.id}
                  type="button"
                  className={allIncluded ? 'need-bundle-card active' : 'need-bundle-card'}
                  onClick={() => {
                    onAddTests(bundle.testIds)
                    setCopiedEstimate(false)
                  }}
                >
                  <div className="need-bundle-top">
                    <strong>{lang === 'ha' ? bundle.titleHa : bundle.titleEn}</strong>
                    {bundle.prepTag && <span className="mono-num need-prep-tag">{bundle.prepTag}</span>}
                  </div>
                  <span className="need-bundle-sub">
                    {lang === 'ha' ? bundle.subHa : bundle.subEn}
                  </span>
                  <div className="need-bundle-foot">
                    <span className="mono-num need-bundle-price">{formatNaira(bundleTotal)}</span>
                    <span className="need-bundle-cta">
                      <Icon name={allIncluded ? 'check' : 'plus'} />
                      {allIncluded ? t.added : t.add}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Frosted Instrument Filter Deck */}
        <div className="catalog-deck" data-reveal="up">
          <div className="catalog-search-row">
            <div className="search-field-wrap">
              <Icon name="search" className="search-icon" />
              <input
                type="search"
                className="catalog-search-input"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label="Search lab tests"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                >
                  <Icon name="close" />
                </button>
              )}
            </div>

            <button
              type="button"
              className={expressOnly ? 'express-toggle active' : 'express-toggle'}
              aria-pressed={expressOnly}
              onClick={() => setExpressOnly((prev) => !prev)}
            >
              <Icon name="bolt" />
              <span>{t.expressLabel}</span>
              <span className="mono-num express-count">{expressTotalCount}</span>
            </button>
          </div>

          <div className="catalog-quick-row">
            <div className="dept-tabs" role="tablist" aria-label="Filter by department">
              {(['All Tests', ...LAB_DEPARTMENTS] as const).map((dept) => {
                const isActive = activeDept === dept
                return (
                  <button
                    key={dept}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={isActive ? 'dept-tab active' : 'dept-tab'}
                    onClick={() => setActiveDept(dept)}
                  >
                    <span>{dept}</span>
                    <span className="mono-num dept-count">{departmentCounts[dept]}</span>
                  </button>
                )
              })}
            </div>

            <div className="quick-chips" aria-label="Common searches">
              <span className="quick-label">{t.popularLabel}</span>
              {QUICK_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  className={
                    normalizedQuery === chip.query ? 'quick-chip active' : 'quick-chip'
                  }
                  onClick={() =>
                    setSearchQuery((prev) =>
                      prev.trim().toLowerCase() === chip.query ? '' : chip.query,
                    )
                  }
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Status Bar above rows */}
        <div className="catalog-meta-bar">
          <p className="catalog-showing-text">
            {isDefaultOverview && !showAllUnfiltered ? (
              <>
                Showing the <strong>12 most popular tests</strong> out of{' '}
                <strong>{liveTests.length}</strong>
              </>
            ) : (
              <>
                Showing <strong>{displayedTests.length}</strong>{' '}
                {displayedTests.length === 1 ? 'test' : 'tests'}
                {activeDept !== 'All Tests' ? ` in ${activeDept}` : ''}
                {expressOnly ? ' · ready in 2 hours or less' : ''}
              </>
            )}
          </p>

          {(activeDept !== 'All Tests' || expressOnly || normalizedQuery.length > 0) && (
            <button type="button" className="reset-link-btn" onClick={resetFilters}>
              Clear filters
            </button>
          )}
        </div>

        {/* Results Table / Instrument List or Empty State */}
        {displayedTests.length === 0 ? (
          <div className="catalog-empty-state" role="status">
            <div className="empty-icon-orb">
              <Icon name="test" />
            </div>
            <h3>No test found</h3>
            <p>
              We could not find <strong>&ldquo;{searchQuery}&rdquo;</strong>
              {activeDept !== 'All Tests' ? ` in ${activeDept}` : ''}
              {expressOnly ? ' in the 2-hour list' : ''}. Try another word, or call us and we will
              help you.
            </p>
            <div className="empty-actions">
              <button type="button" className="btn-glass-inline" onClick={resetFilters}>
                Show all 46 tests
              </button>
              <a href={SITE_INFO.primaryPhoneHref} className="btn-primary-inline mono-num">
                <Icon name="phone" />
                Call {SITE_INFO.primaryPhoneDisplay}
              </a>
            </div>
          </div>
        ) : (
          <div className="lab-instrument-table" role="region" aria-label="Laboratory price list">
            <div className="lab-table-head" aria-hidden="true">
              <span>Code &amp; Department</span>
              <span>Test &amp; What It Checks</span>
              <span>Ready In</span>
              <span>Price</span>
              <span>Add</span>
            </div>

            <div className="lab-rows">
              {displayedTests.map((test) => {
                const isSelected = selectedIds.includes(test.id)
                return (
                  <div
                    key={test.id}
                    className={isSelected ? 'lab-row selected' : 'lab-row'}
                  >
                    <div className="lab-cell-code">
                      <span className="mono-num assay-code">{test.code}</span>
                      <span className="assay-dept-tag">{test.department}</span>
                    </div>

                    <div className="lab-cell-title">
                      <div className="assay-title-line">
                        <Link
                          to={`/tests/${encodeURIComponent(test.id)}`}
                          className="assay-title-link"
                        >
                          <strong>{test.name}</strong>
                        </Link>
                        {test.popular && <span className="popular-tag">Popular</span>}
                      </div>
                      <span className="assay-specimen">{test.specimenNote}</span>
                    </div>

                    <div className="lab-cell-tat">
                      <span className={`mono-num ${getTatToneClass(test)}`}>
                        {test.tatLabel === '1HR' && <Icon name="bolt" />}
                        {test.tatLabel}
                      </span>
                    </div>

                    <div className="lab-cell-price">
                      <strong className="mono-num assay-price">
                        {formatNaira(test.priceNaira)}
                      </strong>
                    </div>

                    <div className="lab-cell-action">
                      <button
                        type="button"
                        className={isSelected ? 'add-est-btn added' : 'add-est-btn'}
                        onClick={() => toggleTestInEstimate(test.id)}
                        aria-pressed={isSelected}
                        aria-label={
                          isSelected
                            ? `Remove ${test.name} from estimate`
                            : `Add ${test.name} to estimate`
                        }
                      >
                        <Icon name={isSelected ? 'check' : 'plus'} />
                        <span>{isSelected ? t.added : t.add}</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Executive Rhythm Expand / Collapse Toggle */}
        {isDefaultOverview && (
          <div className="catalog-expand-wrap">
            <button
              type="button"
              className="btn-expand-catalog"
              onClick={() => setShowAllUnfiltered((prev) => !prev)}
              aria-expanded={showAllUnfiltered}
            >
              <span>
                {showAllUnfiltered
                  ? 'Show only the 12 popular tests'
                  : `Show all ${liveTests.length} tests`}
              </span>
              <span className="mono-num expand-pill">
                {showAllUnfiltered ? `12 / ${liveTests.length}` : `${liveTests.length} / ${liveTests.length}`}
              </span>
            </button>
            <p className="catalog-tariff-footnote">
              Prices are for walk-in patients. For fasting tests (FBS and cholesterol), please do
              not eat for 8 to 10 hours before your visit. Water is fine.
            </p>
          </div>
        )}

        {/* Interactive Test Estimate Basket + Automatic Smart Fasting / Culture Prep Alert */}
        {selectedTests.length === 0 ? (
          <div className="estimate-discovery-hint">
            <div className="hint-left">
              <span className="hint-icon" aria-hidden="true">
                <Icon name="layers" />
              </span>
              <p>
                <strong>Need more than one test?</strong> Tap <em>+ {t.add}</em> on each test to
                see your total price, fasting tips and when results will be ready.
              </p>
            </div>
            <a href={SITE_INFO.primaryPhoneHref} className="hint-call mono-num">
              <Icon name="phone" />
              {SITE_INFO.primaryPhoneDisplay}
            </a>
          </div>
        ) : (
          <div
            className="estimate-dock"
            role="region"
            aria-live="polite"
            aria-label="Your selected tests"
          >
            {(estimateStats.needsFasting || estimateStats.hasCulture) && (
              <div className="estimate-prep-alert">
                <Icon name="clock" />
                <p>
                  {estimateStats.needsFasting ? (
                    <>
                      <strong>{t.fastingAlertTitle}</strong> {t.fastingAlertBody}
                    </>
                  ) : (
                    <>
                      <strong>{t.cultureAlertTitle}</strong> {t.cultureAlertBody}
                    </>
                  )}
                </p>
              </div>
            )}

            <div className="estimate-dock-inner">
              <div className="estimate-summary-group">
                <div className="estimate-count-badge">
                  <span className="mono-num count-circle">{estimateStats.count}</span>
                  <div>
                    <strong>
                      {estimateStats.count === 1
                        ? '1 Test Selected'
                        : `${estimateStats.count} Tests Selected`}
                    </strong>
                    <span className="estimate-tat-note">
                      {t.readyIn} <span className="mono-num">{estimateStats.turnaroundWindow}</span>
                    </span>
                  </div>
                </div>

                <div className="estimate-selected-chips" aria-label="Selected tests">
                  {selectedTests.slice(0, 3).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="selected-mini-chip"
                      onClick={() => toggleTestInEstimate(item.id)}
                      title={`Remove ${item.name}`}
                    >
                      <span>{item.name}</span>
                      <Icon name="close" />
                    </button>
                  ))}
                  {selectedTests.length > 3 && (
                    <span className="mono-num more-chip">
                      +{selectedTests.length - 3} more
                    </span>
                  )}
                </div>
              </div>

              <div className="estimate-actions-group">
                <div className="estimate-total-block">
                  <span className="total-label">{t.totalLabel}</span>
                  <strong className="mono-num total-amount">
                    {formatNaira(estimateStats.totalNaira)}
                  </strong>
                </div>

                <div className="estimate-buttons">
                  <button
                    type="button"
                    className="btn-dock-secondary"
                    onClick={handleCopyEstimate}
                  >
                    <Icon name={copiedEstimate ? 'check' : 'copy'} />
                    <span>{copiedEstimate ? t.copied : t.copy}</span>
                  </button>

                  <button
                    type="button"
                    className="btn-dock-clear"
                    onClick={clearEstimate}
                    aria-label="Clear selected tests"
                  >
                    <Icon name="trash" />
                    <span>{t.clear}</span>
                  </button>

                  <a
                    href={buildWhatsappHref(buildEstimateLines().join('\n'))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-dock-whatsapp"
                  >
                    <Icon name="whatsapp" />
                    <span>{t.sendWhatsapp}</span>
                  </a>

                  <a href={SITE_INFO.primaryPhoneHref} className="btn-dock-primary">
                    <Icon name="phone" />
                    <span>{t.callToBook}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
