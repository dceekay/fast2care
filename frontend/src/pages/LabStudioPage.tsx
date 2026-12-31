import { useMemo, useState, type FormEvent } from 'react'
import {
  SweetConfirmModal,
  type SweetConfirmConfig,
} from '../components/portal/SweetConfirmModal'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { formatNaira } from '../data/labTests'
import { limsStore } from '../services/limsStore'
import type {
  LabTemplate,
  LabTemplateField,
  TemplateFieldType,
  TemplateFormType,
} from '../types/lims'
import { evaluateFieldValue } from '../utils/clinicalFlags'

const CATEGORIES = [
  'All',
  'Haematology',
  'Chemical Pathology',
  'Microbiology',
  'Serology',
  'Radiology',
] as const

const FIELD_TYPES: readonly TemplateFieldType[] = [
  'number',
  'select',
  'text',
  'textarea',
  'section',
] as const

const FORM_TYPES: readonly { value: TemplateFormType; label: string }[] = [
  { value: 'numeric_table', label: 'Numeric Table' },
  { value: 'categorical_panel', label: 'Categorical Panel' },
  { value: 'mixed_report', label: 'Mixed Report' },
  { value: 'narrative_report', label: 'Narrative Report' },
] as const

function createBlankTemplate(): LabTemplate {
  const now = new Date().toISOString()
  return {
    id: `tpl-${Date.now().toString(36)}`,
    code: 'LAB-NEW',
    name: '',
    category: 'Haematology',
    formType: 'numeric_table',
    specimen: 'Whole Blood (EDTA)',
    reportTitle: 'FAST2CARE LABORATORY REPORT',
    priceNgn: 3000,
    turnaroundTime: '2HRS',
    fields: [
      {
        key: 'result_value',
        label: 'Primary Result',
        type: 'number',
        unit: '',
        referenceRange: '',
        required: true,
      },
    ],
    notes: '',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }
}

export function LabStudioPage() {
  const { user, hasPermission } = useAuth()
  const isAdmin = hasPermission('users.manage')

  const [templates, setTemplates] = useState<LabTemplate[]>(() => limsStore.listTemplates())
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string>('All')

  // Inline quick price editing (Admin only)
  const [quickPriceId, setQuickPriceId] = useState<string | null>(null)
  const [quickPriceValue, setQuickPriceValue] = useState<string>('')

  // Full Template Editor Drawer/Modal
  const [editing, setEditing] = useState<LabTemplate | null>(null)
  const [isNewDraft, setIsNewDraft] = useState(false)
  const [confirmConfig, setConfirmConfig] = useState<SweetConfirmConfig | null>(null)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [previewValues, setPreviewValues] = useState<Record<string, string>>({})

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text })
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev))
    }, 3600)
  }

  const refresh = () => setTemplates(limsStore.listTemplates())

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return templates.filter((tpl) => {
      if (category !== 'All' && tpl.category !== category) return false
      if (!q) return true
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.code.toLowerCase().includes(q) ||
        tpl.specimen.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q)
      )
    })
  }, [templates, search, category])

  const startQuickPrice = (tpl: LabTemplate) => {
    if (!isAdmin) return
    setQuickPriceId(tpl.id)
    setQuickPriceValue(String(tpl.priceNgn))
  }

  const saveQuickPrice = (tpl: LabTemplate) => {
    const nextPrice = Math.max(0, Math.round(Number(quickPriceValue) || 0))
    setConfirmConfig({
      tone: 'warning',
      title: 'Are you sure you want to change this price?',
      message: 'The new Naira price will update immediately on both Reception and the public Fast2Care website.',
      details: [
        { label: 'Test', value: tpl.name },
        { label: 'Current Price', value: formatNaira(tpl.priceNgn) },
        { label: 'New Price', value: formatNaira(nextPrice), highlight: true },
      ],
      confirmLabel: 'Yes, Update Price',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        try {
          const updated = limsStore.updateTemplatePrice(tpl.id, nextPrice, user)
          setConfirmConfig(null)
          setQuickPriceId(null)
          refresh()
          showToast(
            'ok',
            `Updated ${updated.name} to ${formatNaira(updated.priceNgn)} — live on the public price list.`,
          )
        } catch (err) {
          setConfirmConfig(null)
          showToast('err', err instanceof Error ? err.message : 'Could not update price.')
        }
      },
    })
  }

  const openEditor = (tpl: LabTemplate) => {
    setIsNewDraft(false)
    setPreviewValues({})
    setEditing({
      ...tpl,
      fields: tpl.fields.map((f) => ({ ...f, options: f.options ? [...f.options] : undefined })),
    })
  }

  const openNewTemplate = () => {
    setIsNewDraft(true)
    setPreviewValues({})
    setEditing(createBlankTemplate())
  }

  const handleSaveEditor = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editing) return
    if (!editing.name.trim()) {
      showToast('err', 'Please enter a test name.')
      return
    }
    const target = editing
    setConfirmConfig({
      tone: 'confirm',
      title: isNewDraft
        ? 'Are you sure you want to create this new template?'
        : 'Are you sure you want to save template changes?',
      message: 'This template will be available immediately in Reception and Laboratory.',
      details: [
        { label: 'Test Name', value: target.name.trim() },
        { label: 'Department', value: target.category },
        { label: 'Fields', value: `${target.fields.length} parameter(s)` },
        { label: 'Price', value: formatNaira(target.priceNgn), highlight: true },
      ],
      confirmLabel: isNewDraft ? 'Yes, Create Template' : 'Yes, Save Changes',
      cancelLabel: 'Keep Editing',
      onConfirm: () => {
        try {
          const saved = limsStore.saveTemplate(target, user)
          setConfirmConfig(null)
          setEditing(null)
          refresh()
          showToast(
            'ok',
            isNewDraft
              ? `Created "${saved.name}" (${formatNaira(saved.priceNgn)}) and synced to front page.`
              : `Saved changes to "${saved.name}".`,
          )
        } catch (err) {
          setConfirmConfig(null)
          showToast('err', err instanceof Error ? err.message : 'Unable to save template.')
        }
      },
    })
  }

  const updateField = (idx: number, patch: Partial<LabTemplateField>) => {
    if (!editing) return
    const nextFields = editing.fields.map((f, i) => (i === idx ? { ...f, ...patch } : f))
    setEditing({ ...editing, fields: nextFields })
  }

  const addField = () => {
    if (!editing) return
    const num = editing.fields.length + 1
    setEditing({
      ...editing,
      fields: [
        ...editing.fields,
        {
          key: `field_${num}`,
          label: `Parameter ${num}`,
          type: 'number',
          unit: '',
          referenceRange: '',
          required: false,
        },
      ],
    })
  }

  const removeField = (idx: number) => {
    if (!editing || editing.fields.length <= 1) return
    setEditing({
      ...editing,
      fields: editing.fields.filter((_, i) => i !== idx),
    })
  }

  const handleResetPrices = () => {
    if (!isAdmin) return
    try {
      limsStore.resetTemplatesToDefault(user)
      refresh()
      showToast('ok', 'Restored all 50 seeded laboratory and radiology templates with configured prices.')
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to reset.')
    }
  }

  return (
    <div className="portal-page">
      <div className="portal-page-header studio-header-row">
        <div>
          <p className="portal-kicker">LAB STUDIO · {templates.length} STRUCTURED TEMPLATES</p>
          <h1>Templates &amp; Live Price Control</h1>
          <p className="portal-sub">
            {isAdmin
              ? 'Edit report fields or update custom Naira prices—every price change reflects immediately on the public Fast2Care website.'
              : 'View and refine laboratory report fields, units, and reference ranges. Pricing is locked to Admin accounts.'}
          </p>
        </div>

        <div className="studio-top-actions">
          {isAdmin && (
            <button type="button" className="btn-portal-ghost" onClick={handleResetPrices}>
              Reset Default Prices
            </button>
          )}
          <button type="button" className="btn-login-submit inline" onClick={openNewTemplate}>
            <Icon name="plus" />
            <span>New Template</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className={toast.type === 'ok' ? 'portal-alert ok' : 'portal-alert err'} role="status">
          <Icon name={toast.type === 'ok' ? 'check' : 'shieldCheck'} />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Search & Department Filter Bar */}
      <div className="studio-toolbar portal-card">
        <div className="studio-search-box">
          <Icon name="search" />
          <input
            type="search"
            placeholder="Search template name, code (e.g. HEM-01, FBC, LFT, Malaria)…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="studio-cat-pills" role="tablist" aria-label="Filter templates by category">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={category === cat}
              className={category === cat ? 'studio-cat-pill active' : 'studio-cat-pill'}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Templates Grid */}
      <div className="studio-grid">
        {filtered.map((tpl) => {
          const isQuickEditing = quickPriceId === tpl.id
          return (
            <article
              key={tpl.id}
              className={tpl.isActive ? 'studio-tpl-card' : 'studio-tpl-card inactive'}
            >
              <div className="studio-tpl-top">
                <div className="studio-code-row">
                  <span className="mono-num studio-code">{tpl.code}</span>
                  <span className="studio-dept">{tpl.category}</span>
                  {!tpl.isActive && <span className="studio-hidden-pill">Hidden on Web</span>}
                </div>
                <span className="mono-num studio-tat">{tpl.turnaroundTime}</span>
              </div>

              <h3>{tpl.name}</h3>
              <p className="studio-specimen">
                {tpl.specimen} · <strong>{tpl.fields.length}</strong> report{' '}
                {tpl.fields.length === 1 ? 'field' : 'fields'}
              </p>

              {/* Price Row: Admin inline quick editor vs Read-only badge */}
              <div className="studio-price-bar">
                {isAdmin && isQuickEditing ? (
                  <div className="quick-price-form">
                    <span className="mono-num currency-prefix">₦</span>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={quickPriceValue}
                      onChange={(e) => setQuickPriceValue(e.target.value)}
                      aria-label={`New Naira price for ${tpl.name}`}
                    />
                    <button
                      type="button"
                      className="btn-quick-save"
                      onClick={() => saveQuickPrice(tpl)}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="btn-quick-cancel"
                      onClick={() => setQuickPriceId(null)}
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="studio-price-display">
                      <strong className="mono-num">{formatNaira(tpl.priceNgn)}</strong>
                      {!isAdmin && (
                        <span className="price-lock-tag" title="Only Admin can change prices">
                          <Icon name="lock" />
                          Admin price
                        </span>
                      )}
                    </div>

                    <div className="studio-card-actions">
                      {isAdmin && (
                        <button
                          type="button"
                          className="btn-portal-ghost accent"
                          onClick={() => startQuickPrice(tpl)}
                        >
                          Edit Price
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-portal-ghost"
                        onClick={() => openEditor(tpl)}
                      >
                        Fields ({tpl.fields.length})
                      </button>
                    </div>
                  </>
                )}
              </div>
            </article>
          )
        })}
      </div>

      {/* Full Template & Fields Editor Modal */}
      {editing && (
        <div className="studio-modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit Lab Template">
          <div className="studio-modal">
            <div className="studio-modal-head">
              <div>
                <span className="portal-kicker">
                  {isNewDraft ? 'CREATE TEMPLATE' : `EDIT TEMPLATE · ${editing.code}`}
                </span>
                <h2>{editing.name || 'New Lab Template'}</h2>
              </div>
              <button
                type="button"
                className="btn-portal-ghost"
                onClick={() => setEditing(null)}
                aria-label="Close editor"
              >
                Close
              </button>
            </div>

            <form className="studio-modal-body" onSubmit={handleSaveEditor}>
              <div className="studio-meta-grid">
                <div className="form-field">
                  <label htmlFor="tpl-name">Test Name</label>
                  <input
                    id="tpl-name"
                    type="text"
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="tpl-code">Assay Code</label>
                  <input
                    id="tpl-code"
                    type="text"
                    value={editing.code}
                    onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="tpl-cat">Department</label>
                  <select
                    id="tpl-cat"
                    value={editing.category}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="tpl-tat">Turnaround Time</label>
                  <input
                    id="tpl-tat"
                    type="text"
                    value={editing.turnaroundTime}
                    onChange={(e) => setEditing({ ...editing, turnaroundTime: e.target.value })}
                    placeholder="e.g. 1HR, 2HRS, 4HRS, 2DAYS"
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="tpl-price">
                    Walk-In Price (₦) {!isAdmin && '— Admin Only'}
                  </label>
                  <input
                    id="tpl-price"
                    type="number"
                    min={0}
                    step={100}
                    value={editing.priceNgn}
                    disabled={!isAdmin}
                    onChange={(e) =>
                      setEditing({ ...editing, priceNgn: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="tpl-formtype">Report Layout</label>
                  <select
                    id="tpl-formtype"
                    value={editing.formType}
                    onChange={(e) =>
                      setEditing({ ...editing, formType: e.target.value as TemplateFormType })
                    }
                  >
                    {FORM_TYPES.map((ft) => (
                      <option key={ft.value} value={ft.value}>
                        {ft.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="tpl-specimen">Specimen</label>
                  <input
                    id="tpl-specimen"
                    type="text"
                    value={editing.specimen}
                    onChange={(e) => setEditing({ ...editing, specimen: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="tpl-title">Printable Report Heading</label>
                  <input
                    id="tpl-title"
                    type="text"
                    value={editing.reportTitle}
                    onChange={(e) => setEditing({ ...editing, reportTitle: e.target.value })}
                  />
                </div>
              </div>

              <label className="remember-row studio-active-toggle">
                <input
                  type="checkbox"
                  checked={editing.isActive}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                />
                <span>Show this test on the public Fast2Care price list</span>
              </label>

              <div className="studio-fields-section">
                <div className="studio-fields-head">
                  <h3>Report Fields ({editing.fields.length})</h3>
                  <button type="button" className="btn-portal-ghost accent" onClick={addField}>
                    + Add Field
                  </button>
                </div>

                <div className="studio-fields-list">
                  {editing.fields.map((field, idx) => (
                    <div key={`${field.key}-${idx}`} className="studio-field-row">
                      <input
                        type="text"
                        placeholder="Field label"
                        value={field.label}
                        onChange={(e) => updateField(idx, { label: e.target.value })}
                        aria-label="Field label"
                      />
                      <select
                        value={field.type}
                        onChange={(e) =>
                          updateField(idx, { type: e.target.value as TemplateFieldType })
                        }
                        aria-label="Field type"
                      >
                        {FIELD_TYPES.map((ft) => (
                          <option key={ft} value={ft}>
                            {ft}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Unit (e.g. g/dL)"
                        value={field.unit ?? ''}
                        onChange={(e) => updateField(idx, { unit: e.target.value })}
                        aria-label="Unit"
                      />
                      <input
                        type="text"
                        placeholder="Ref range (e.g. 12 - 17)"
                        value={field.referenceRange ?? ''}
                        onChange={(e) => updateField(idx, { referenceRange: e.target.value })}
                        aria-label="Reference range"
                      />
                      {field.type === 'number' && (
                        <div className="studio-critical-range">
                          <label>
                            Critical low
                            <input type="number" step="any" placeholder="Unset" value={field.criticalLow ?? ''}
                              onChange={(e) => updateField(idx, { criticalLow: e.target.value === '' ? undefined : Number(e.target.value) })} />
                          </label>
                          <label>
                            Critical high
                            <input type="number" step="any" placeholder="Unset" value={field.criticalHigh ?? ''}
                              onChange={(e) => updateField(idx, { criticalHigh: e.target.value === '' ? undefined : Number(e.target.value) })} />
                          </label>
                          <small>Only enter lab-approved critical limits.</small>
                        </div>
                      )}
                      {field.type === 'select' && (
                        <input
                          type="text"
                          className="field-options-input"
                          placeholder="Dropdown options separated by commas (e.g. Negative, Positive)"
                          value={(field.options ?? []).join(', ')}
                          onChange={(e) =>
                            updateField(idx, {
                              options: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          aria-label="Dropdown options"
                        />
                      )}
                      <button
                        type="button"
                        className="btn-field-remove"
                        onClick={() => removeField(idx)}
                        disabled={editing.fields.length <= 1}
                        aria-label={`Remove ${field.label}`}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <section className="studio-live-preview" aria-live="polite">
                <div className="studio-fields-head">
                  <h3>Live Report Preview</h3>
                  <span>Example results update as you type</span>
                </div>
                <div className="studio-preview-paper">
                  <div className="studio-preview-title">{editing.reportTitle || 'FAST2CARE REPORT'}</div>
                  <p>{editing.name || 'New test'} · {editing.specimen || 'Specimen not set'} · {new Date().toLocaleDateString('en-NG')}</p>
                  <div className="studio-preview-fields">
                    {editing.fields.map((field) => (
                      <label key={field.key}>
                        <span>{field.label}<small>{field.unit ? ` · ${field.unit}` : ''}{field.referenceRange ? ` · Ref ${field.referenceRange}` : ''}</small></span>
                        <input value={previewValues[field.key] ?? ''} placeholder="Enter preview result"
                          onChange={(e) => setPreviewValues((prev) => ({ ...prev, [field.key]: e.target.value }))} />
                        {(() => {
                          const status = evaluateFieldValue(previewValues[field.key], field.referenceRange, { low: field.criticalLow, high: field.criticalHigh })
                          return status.label ? <em className={`flag-pill flag-${status.level}`}>{status.label}</em> : null
                        })()}
                      </label>
                    ))}
                  </div>
                  <div className="studio-preview-sign">Prepared by ____________________ <span>Scientist / Technician signature ____________________</span></div>
                </div>
              </section>

              <div className="studio-modal-foot">
                <button
                  type="button"
                  className="btn-portal-ghost"
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-login-submit inline">
                  <Icon name="check" />
                  <span>Save Template &amp; Sync</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <SweetConfirmModal config={confirmConfig} onClose={() => setConfirmConfig(null)} />
    </div>
  )
}
