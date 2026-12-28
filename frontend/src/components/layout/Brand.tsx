import fast2careLogo from '../../assets/fast2care-logo.png'
import { SITE_INFO } from '../../data/siteInfo'

type BrandProps = {
  variant?: 'light' | 'dark'
  footer?: boolean
}

export function Brand({ variant = 'light', footer = false }: BrandProps) {
  const classes = [
    'brand',
    variant === 'dark' ? 'brand-on-dark' : 'brand-on-light',
    footer ? 'footer-brand' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <a className={classes} href="#main" aria-label="Fast2Care home">
      <span className="brand-emblem-shell">
        <img
          src={fast2careLogo}
          alt="Fast2Care stallion emblem"
          className="brand-emblem-img"
          width={44}
          height={34}
        />
      </span>
      <span className="brand-wordmark-group">
        <span className="brand-wordmark">
          Fast<span className="brand-two">2</span>Care
        </span>
        <span className="brand-sublabel">{SITE_INFO.brandTagline}</span>
      </span>
    </a>
  )
}
