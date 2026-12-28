import fast2careLogo from '../../assets/fast2care-logo.png'
import { SITE_INFO } from '../../data/siteInfo'

type ScreenLoaderProps = {
  label?: string
}

/**
 * Reusable branded Fast2Care glassmorphic screen loader for route transitions
 * and future QR verification / pharmacy inventory / RBAC portal screens.
 */
export function ScreenLoader({ label = 'Loading Fast2Care…' }: ScreenLoaderProps) {
  return (
    <div className="f2c-screen-loader" role="status" aria-live="polite" aria-label={label}>
      <div className="f2c-loader-card">
        <div className="f2c-loader-orb">
          <span className="f2c-loader-ring" aria-hidden="true" />
          <span className="f2c-loader-emblem">
            <img
              src={fast2careLogo}
              alt=""
              width={76}
              height={59}
              decoding="async"
            />
          </span>
        </div>

        <div className="f2c-loader-brand">
          <span className="f2c-loader-title">
            Fast<span>2</span>Care
          </span>
          <span className="f2c-loader-sub">{SITE_INFO.brandTagline}</span>
        </div>

        <div className="f2c-loader-bar" aria-hidden="true">
          <span className="f2c-loader-bar-fill" />
        </div>
      </div>
    </div>
  )
}
