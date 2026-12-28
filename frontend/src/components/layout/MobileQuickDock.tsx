import { useLanguage } from '../../context/useLanguage'
import { SITE_INFO } from '../../data/siteInfo'
import { getCopy } from '../../data/translations'
import { Icon } from '../ui/Icon'

type MobileQuickDockProps = {
  hidden?: boolean
}

export function MobileQuickDock({ hidden = false }: MobileQuickDockProps) {
  const { lang } = useLanguage()
  const t = getCopy(lang).mobileDock

  return (
    <nav
      className={hidden ? 'mobile-dock is-hidden' : 'mobile-dock'}
      aria-label="Quick actions"
      aria-hidden={hidden}
    >
      <a href={SITE_INFO.primaryPhoneHref} className="mobile-dock-item primary" tabIndex={hidden ? -1 : 0}>
        <Icon name="phone" />
        <span>{t.call}</span>
      </a>
      <a
        href={SITE_INFO.whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className="mobile-dock-item whatsapp"
        tabIndex={hidden ? -1 : 0}
      >
        <Icon name="whatsapp" />
        <span>{t.whatsapp}</span>
      </a>
      <a href="#price-list" className="mobile-dock-item" tabIndex={hidden ? -1 : 0}>
        <Icon name="test" />
        <span>{t.prices}</span>
      </a>
      <a href="#contact" className="mobile-dock-item" tabIndex={hidden ? -1 : 0}>
        <Icon name="pin" />
        <span>{t.directions}</span>
      </a>
    </nav>
  )
}
