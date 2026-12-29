import { useEffect } from 'react'
import { AlertTriangle, CheckCircle2, ShieldQuestion, Sparkles } from 'lucide-react'

export type SweetConfirmTone = 'confirm' | 'success' | 'warning' | 'danger'

export type SweetConfirmDetail = {
  label: string
  value: string
  highlight?: boolean
}

export type SweetConfirmConfig = {
  tone?: SweetConfirmTone
  title: string
  message: string
  details?: readonly SweetConfirmDetail[]
  confirmLabel?: string
  cancelLabel?: string
  onConfirm: () => void | Promise<void>
}

export function SweetConfirmModal({
  config,
  busy = false,
  onClose,
}: {
  config: SweetConfirmConfig | null
  busy?: boolean
  onClose: () => void
}) {
  useEffect(() => {
    if (!config) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [config, busy, onClose])

  if (!config) return null

  const tone = config.tone ?? 'confirm'

  return (
    <div
      className="sweet-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="sweet-alert-title"
      aria-describedby="sweet-alert-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <div className={`sweet-card tone-${tone}`}>
        <div className={`sweet-icon-ring tone-${tone}`} aria-hidden="true">
          {tone === 'danger' ? (
            <AlertTriangle size={32} strokeWidth={2.2} />
          ) : tone === 'warning' ? (
            <Sparkles size={30} strokeWidth={2.2} />
          ) : tone === 'success' ? (
            <CheckCircle2 size={32} strokeWidth={2.2} />
          ) : (
            <ShieldQuestion size={32} strokeWidth={2.2} />
          )}
        </div>

        <h2 id="sweet-alert-title" className="sweet-title">
          {config.title}
        </h2>
        <p id="sweet-alert-desc" className="sweet-message">
          {config.message}
        </p>

        {config.details && config.details.length > 0 && (
          <div className="sweet-details-box">
            {config.details.map((row) => (
              <div
                key={row.label}
                className={row.highlight ? 'sweet-detail-row highlight' : 'sweet-detail-row'}
              >
                <span>{row.label}</span>
                <strong className="mono-num">{row.value}</strong>
              </div>
            ))}
          </div>
        )}

        <div className="sweet-actions">
          <button
            type="button"
            className="sweet-btn-cancel"
            disabled={busy}
            onClick={onClose}
          >
            {config.cancelLabel ?? 'No, Go Back'}
          </button>
          <button
            type="button"
            className={`sweet-btn-confirm tone-${tone}`}
            disabled={busy}
            onClick={() => void config.onConfirm()}
          >
            {busy ? 'Processing…' : (config.confirmLabel ?? 'Yes, I am sure')}
          </button>
        </div>
      </div>
    </div>
  )
}
