import { useState } from 'react'
import { ChevronDown, ShieldAlert } from 'lucide-react'

type StatutoryWarningProps = {
  variant?: 'light' | 'dark'
  compact?: boolean
}

export function StatutoryWarning({ variant = 'light', compact = false }: StatutoryWarningProps) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div
      className={`statutory-warning ${variant === 'dark' ? 'is-dark' : 'is-light'}${compact ? ' is-compact' : ''}${expanded ? ' is-open' : ''}`}
      role="region"
      aria-label="Statutory security warning"
    >
      <button
        type="button"
        className="statutory-warning-trigger"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span className="statutory-warning-head">
          <ShieldAlert size={15} className="statutory-warning-icon" aria-hidden="true" />
          <strong>Statutory Warning</strong>
          <span className="statutory-warning-tag">Authorized Use Only</span>
        </span>
        <span className="statutory-warning-action">
          <span>{expanded ? 'Hide' : 'Read notice'}</span>
          <ChevronDown
            size={15}
            className={expanded ? 'statutory-chevron open' : 'statutory-chevron'}
            aria-hidden="true"
          />
        </span>
      </button>

      {expanded && (
        <div className="statutory-warning-body">
          <p>
            <strong>Restricted Healthcare Information System:</strong> This portal belongs exclusively
            to <strong>Fast2Care Pharmacy, Laboratory &amp; Diagnostics Center, Kano</strong> and is
            protected by active anti-bot and intrusion-detection controls.
          </p>
          <p>
            Any unauthorized access, attempted sign-in, automated bot attack, credential misuse,
            data scraping, or tampering with patient medical records is a{' '}
            <strong>punishable criminal offence by law</strong> under the{' '}
            <em>Nigerian Cybercrimes (Prohibition, Prevention, etc.) Act</em> and the{' '}
            <em>Nigeria Data Protection Act (NDPA)</em>.
          </p>
          <p className="statutory-warning-foot">
            All access attempts, IP addresses, and actions are logged and audited for compliance
            and legal prosecution.
          </p>
        </div>
      )}
    </div>
  )
}
