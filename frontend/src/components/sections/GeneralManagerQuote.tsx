import gmPortrait from '../../assets/gm-executive-portrait.jpg'
import { useLanguage } from '../../context/useLanguage'
import { SITE_INFO } from '../../data/siteInfo'
import { getCopy } from '../../data/translations'
import { Icon, type IconName } from '../ui/Icon'

const PROMISES: readonly { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'shieldCheck',
    title: 'Results you can trust',
    text: 'Every result is checked twice before you get it.',
  },
  {
    icon: 'pill',
    title: 'Genuine medicines only',
    text: 'All our medicines are NAFDAC approved.',
  },
  {
    icon: 'check',
    title: 'Clear, honest prices',
    text: 'You see the price before you pay. No hidden fees.',
  },
] as const

export function GeneralManagerQuote() {
  const { lang } = useLanguage()
  const t = getCopy(lang).leader
  const signature = SITE_INFO.gmName ? SITE_INFO.gmName : t.fallbackName

  return (
    <section className="leader-section" id="leadership" aria-labelledby="leader-heading">
      <div className="container leader-grid">
        <figure className="leader-portrait-card" data-reveal="left">
          <div className="leader-photo">
            <img
              src={gmPortrait}
              alt={`${signature}, ${t.role}, seated in her office`}
              width={864}
              height={1152}
              loading="lazy"
              decoding="async"
            />
          </div>
          <figcaption className="leader-caption">
            <strong>{signature}</strong>
            <span>{t.role}</span>
          </figcaption>
        </figure>

        <div className="leader-copy" data-reveal="right">
          <p className="kicker-line">
            <span>{t.kicker}</span>
          </p>
          <h2 id="leader-heading" className="sr-only">
            Message from the General Manager
          </h2>

          <blockquote className="leader-quote">
            <span className="leader-quote-mark" aria-hidden="true">
              <Icon name="quote" />
            </span>
            <p className="leader-editorial-serif">&ldquo;{t.quote}&rdquo;</p>
          </blockquote>

          <div className="leader-sign">
            <span className="leader-sign-line" aria-hidden="true" />
            <div>
              <strong>{signature}</strong>
              <span>{t.role}</span>
            </div>
          </div>

          <ul className="leader-promises">
            {PROMISES.map((item) => (
              <li key={item.title}>
                <span className="leader-promise-icon" aria-hidden="true">
                  <Icon name={item.icon} />
                </span>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.text}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
