import { useEffect } from 'react'

/**
 * Bidirectional scroll choreography + scroll-progress & subtle parallax engine:
 * - Hysteresis thresholds ([0, 0.14]) prevent edge flicker while ensuring elements
 *   animate smoothly BOTH when scrolling down (entering from below) AND when
 *   scrolling back up (entering from above).
 * - Updates `--scroll-progress` on `document.documentElement` via rAF for the
 *   minimalist reading progress hairline, and drives `[data-parallax]` offsets.
 */
export function useBidirectionalScroll() {
  useEffect(() => {
    if (typeof window === 'undefined') return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const root = document.documentElement
    const revealNodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'))
    const parallaxNodes = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax]'))

    if (reducedMotion) {
      for (const el of revealNodes) {
        el.classList.add('is-inview')
      }
      return
    }

    // Mark initial direction states before observing so elements below fold prepare cleanly
    const vh = window.innerHeight || 800
    for (const el of revealNodes) {
      const rect = el.getBoundingClientRect()
      if (rect.top < vh * 0.9 && rect.bottom > 0) {
        el.classList.add('is-inview')
        el.dataset.from = 'below'
      } else if (rect.top >= vh * 0.9) {
        el.dataset.from = 'below'
      } else {
        el.dataset.from = 'above'
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const viewportH = window.innerHeight || 800
        for (const entry of entries) {
          const target = entry.target as HTMLElement
          if (
            entry.isIntersecting &&
            (entry.intersectionRatio >= 0.06 || entry.intersectionRect.height >= 48)
          ) {
            target.classList.add('is-inview')
          } else if (!entry.isIntersecting && entry.intersectionRatio === 0) {
            // Only reset once 100% outside the viewport — zero edge jitter!
            if (entry.boundingClientRect.top >= viewportH * 0.96) {
              target.dataset.from = 'below'
              target.classList.remove('is-inview')
            } else if (entry.boundingClientRect.bottom <= 4) {
              target.dataset.from = 'above'
              target.classList.remove('is-inview')
            }
          }
        }
      },
      {
        threshold: [0, 0.05, 0.12, 0.25],
        rootMargin: '0px 0px -3% 0px',
      },
    )

    for (const el of revealNodes) {
      observer.observe(el)
    }

    let rafId = 0
    let ticking = false

    const updateOnScroll = () => {
      ticking = false
      const scrollTop = window.scrollY || window.pageYOffset
      const maxScroll = Math.max(1, root.scrollHeight - window.innerHeight)
      const progress = Math.min(1, Math.max(0, scrollTop / maxScroll))
      root.style.setProperty('--scroll-progress', progress.toFixed(4))

      // Subtle bidirectional parallax on desktop/tablet frames
      if (window.innerWidth >= 768) {
        const midViewport = window.innerHeight * 0.5
        for (const node of parallaxNodes) {
          const speed = Number(node.dataset.parallax || '0.05')
          const rect = node.getBoundingClientRect()
          if (rect.bottom < -120 || rect.top > window.innerHeight + 120) continue
          const centerDelta = rect.top + rect.height * 0.5 - midViewport
          const shift = Math.max(-22, Math.min(22, -centerDelta * speed))
          node.style.setProperty('--py', `${shift.toFixed(1)}px`)
        }
      }
    }

    const onScroll = () => {
      if (!ticking) {
        ticking = true
        rafId = window.requestAnimationFrame(updateOnScroll)
      }
    }

    updateOnScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [])
}
