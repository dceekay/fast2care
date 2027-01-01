import { Link } from 'react-router-dom'
import { SITE_INFO } from '../../data/siteInfo'
import { Icon } from '../ui/Icon'
import { StatutoryWarning } from '../ui/StatutoryWarning'
import { Brand } from './Brand'

const COPYRIGHT_YEAR = new Date().getFullYear()

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-top-grid">
        <div className="footer-brand-col">
          <Brand variant="dark" footer />
          <p className="footer-mission">
            Fast lab results, genuine NAFDAC-approved medicines and caring clinic visits—serving
            Rijiyar Zaki, Gwarzo Road and Kano.
          </p>
          <div className="footer-location-pill">
            <Icon name="pin" />
            <span>
              {SITE_INFO.streetArea} · {SITE_INFO.landmarks}, {SITE_INFO.cityCountry}
            </span>
          </div>
        </div>

        <div className="footer-nav-col">
          <h3>Quick Links</h3>
          <nav aria-label="Footer navigation">
            <a href="#services">Services</a>
            <a href="#facility">Inside Our Center</a>
            <a href="#price-list">Lab Test Prices</a>
            <a href="#qr-results">Home QR &amp; Link Results</a>
            <a href="#discounts">Special Discounts</a>
            <a href="#leadership">Message from Our GM</a>
            <a href="#contact">Find Us in Kano</a>
            <Link to="/login">Staff Portal Login</Link>
          </nav>
        </div>

        <div className="footer-contact-col">
          <h3>Visit or Call Us</h3>
          <p className="footer-landmark-note">
            <strong>Opposite Season 7, next to Zeen Noor Hotel</strong>
            <br />
            Rafin Dan Nana, Gwarzo Road (Rijiyar Zaki), Kano
          </p>
          <div className="footer-phones">
            <a href={SITE_INFO.primaryPhoneHref} className="mono-num">
              <Icon name="phone" />
              {SITE_INFO.primaryPhoneDisplay}
            </a>
            <a href={SITE_INFO.secondaryPhoneHref} className="mono-num">
              <Icon name="phone" />
              {SITE_INFO.secondaryPhoneDisplay}
            </a>
          </div>
          <div className="footer-links-row">
            <a
              href={SITE_INFO.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="footer-map-link"
            >
              <Icon name="whatsapp" />
              <span>Chat on WhatsApp</span>
            </a>
            <a
              href={SITE_INFO.googleMapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="footer-map-link"
            >
              <span>Google Maps</span>
              <Icon name="arrowUpRight" />
            </a>
            <Link to="/login" className="footer-staff-btn">
              <Icon name="lock" />
              <span>Staff Login</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="container footer-statutory-wrap">
        <StatutoryWarning variant="dark" compact />
      </div>

      <div className="container footer-bottom-bar">
        <span>&copy; {COPYRIGHT_YEAR} Fast2Care Pharmacy, Laboratory &amp; Diagnostics Center, Kano.</span>
        <span className="footer-powered">
          Powered by{' '}
          <a
            href="https://ceekayx.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-ceekayx-link"
          >
            CeekayX
          </a>
        </span>
      </div>
    </footer>
  )
}
