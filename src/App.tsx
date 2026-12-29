import { Suspense, useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight, ArrowUp, Cpu, FlaskConical, GraduationCap,
  Lock, Mail, Menu, MessageSquare, Moon, Phone, Search, Sun, Rocket, Users, Briefcase,
  X
} from 'lucide-react'
import { IntroSplash } from './components/IntroSplash'
import { BrandLogo } from './components/BrandLogo'
import { HeroSection } from './components/HeroSection'
import { AboutInnovantaSection } from './components/AboutInnovantaSection'
import { WhatWeDoSection } from './components/WhatWeDoSection'
import { FeaturedEventsSection } from './components/FeaturedEventsSection'
import { Blueprint, InfinityArt, PageTitle } from './components/PagePrimitives'
import { checkForUpdatedDeployment, lazyWithRetry } from './lib/chunkReload'
import {
  INNOVANTA_SUPPORT_EMAIL,
  INNOVANTA_SUPPORT_MAILTO,
  INNOVANTA_SUPPORT_PHONE,
  INNOVANTA_SUPPORT_PHONE_HREF,
} from './lib/support'

const GlobalSearchModal = lazyWithRetry(() =>
  import('./components/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal })),
)
const SiteAssistant = lazyWithRetry(() =>
  import('./components/SiteAssistant').then((m) => ({ default: m.SiteAssistant })),
)
import { clearPendingEventRegistration } from './lib/registrationIntent'
import { FeatureBoundary } from './components/FeatureBoundary'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { useSiteControl, useSiteFeature } from './lib/siteControl'
import { installGlobalErrorCapture } from './lib/siteDiagnostics'
import {
  getAnalyticsConsent,
  isDoNotTrackEnabled,
  setAnalyticsConsent,
  trackEvent,
  trackPageView,
} from './lib/analytics'

const AboutPage = lazyWithRetry(() =>
  import('./components/SecondaryPages').then((m) => ({ default: m.AboutPage })),
)
const OpportunitiesPage = lazyWithRetry(() =>
  import('./components/SecondaryPages').then((m) => ({ default: m.OpportunitiesPage })),
)
const ContactFormPage = lazyWithRetry(() =>
  import('./components/SecondaryPages').then((m) => ({ default: m.ContactFormPage })),
)
const NotFoundPage = lazyWithRetry(() =>
  import('./components/SecondaryPages').then((m) => ({ default: m.NotFoundPage })),
)
const AuthModal = lazyWithRetry(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal })),
)
/** Temporarily disable decorative flowing bubble/mote animations site-wide. Flip to true to restore. */
export const DECORATIVE_BUBBLE_ANIMATIONS_ENABLED = false
const InteractiveBlueprintCanvas = lazyWithRetry(() =>
  import('./components/InteractiveBlueprintCanvas').then((m) => ({
    default: m.InteractiveBlueprintCanvas,
  })),
)

const EventsPage = lazyWithRetry(() =>
  import('./components/EventsPage').then((m) => ({ default: m.EventsPage })),
)
const ProjectsPage = lazyWithRetry(() =>
  import('./components/ProjectsPage').then((m) => ({ default: m.ProjectsPage })),
)
const CommunityPage = lazyWithRetry(() =>
  import('./components/CommunityPage').then((m) => ({ default: m.CommunityPage })),
)
const NoticeBoardPage = lazyWithRetry(() =>
  import('./components/NoticeBoardPage').then((m) => ({ default: m.NoticeBoardPage })),
)
const AdminCommandCenter = lazyWithRetry(() =>
  import('./components/admin/AdminCommandCenter').then((m) => ({ default: m.AdminCommandCenter })),
)
const AccountSection = lazyWithRetry(() =>
  import('./components/AccountSection').then((m) => ({ default: m.AccountSection })),
)
const LoginPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.LoginPage })),
)
const SignupPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.SignupPage })),
)
const ForgotPasswordPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })),
)
const ResetPasswordPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.ResetPasswordPage })),
)
const VerifyEmailPage = lazyWithRetry(() =>
  import('./auth/AuthPages').then((m) => ({ default: m.VerifyEmailPage })),
)
const CertificateVerifyPage = lazyWithRetry(() =>
  import('./components/CertificateVerifyPage').then((m) => ({ default: m.CertificateVerifyPage })),
)
import {
  addNewsletterSubscriber,
  loadClubBroadcast,
} from './lib/homeStore'
import {
  fetchNotices,
  isNoticeActive,
  loadLocalNotices,
  sortNotices,
  type NoticeItem,
} from './lib/noticeBoard'
import {
  fetchSiteSetting,
  SITE_SETTINGS_UPDATED_EVENT,
  submitNewsletterToSupabase,
  subscribeToSiteSettings,
} from './lib/siteSettings'
import { isSupabaseConfigured } from './lib/supabaseConfig'
import {
  endAuthenticatedSession,
  formatRoleLabel,
  normalizeRole,
  resolveAdminAccess,
  resolveIdentity,
  type AdminAccess,
  type AuthUser,
  type UserRole,
} from './auth/identity'
import { ScrollProgressBar, TiltCard } from './components/MotionPrimitives'
import { nav } from './data/nav'
import './App.css'

function Logo() {
  return (
    <Link className="logo" to="/" aria-label="INNOVANTA home">
      <span className="logo-motion">
        <BrandLogo variant="symbol" className="logo-brand" decorative />
      </span>
    </Link>
  )
}

function Navbar({
  user,
  isAdmin,
  onOpenAuthModal,
  onLogout,
  onOpenSearch,
}: {
  user: AuthUser | null
  isAdmin: boolean
  onOpenAuthModal: (mode: 'login' | 'signup') => void
  onLogout: () => void
  onOpenSearch: () => void
}) {
  const visibleNavItems = nav.filter((item) => item.to !== '/admin' || isAdmin)
  const location = useLocation()
  const [dark, setDark] = useState(() => localStorage.getItem('innovanta-theme') === 'dark')
  const { enabled: globalSearchEnabled } = useSiteFeature('globalSearch')
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null)
  const mobileMenuOpen = mobileMenuPath === location.pathname

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuPath(null)
    }
    const onResize = () => {
      if (window.innerWidth > 900) setMobileMenuPath(null)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
    }
  }, [mobileMenuOpen])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('innovanta-theme', dark ? 'dark' : 'light')
  }, [dark])

  const toggleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const nextDark = !dark
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> }
    }

    if (!doc.startViewTransition || reduced) {
      document.documentElement.classList.add('theme-transitioning')
      setDark(nextDark)
      window.setTimeout(() => {
        document.documentElement.classList.remove('theme-transitioning')
      }, 450)
      return
    }

    const rect = e.currentTarget.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    )

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        setDark(nextDark)
      })
      document.documentElement.dataset.theme = nextDark ? 'dark' : 'light'
    })

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 550,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      )
    })
  }

  return (
    <>
      <header className="navbar">
        <Logo />
        <nav className="nav-links" aria-label="Primary navigation">
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="nav-actions">
          {globalSearchEnabled && (
            <button
              type="button"
              className="icon-button"
              onClick={onOpenSearch}
              aria-label="Search website (Ctrl+K)"
              title="Search website (Ctrl+K)"
            >
              <Search size={16} strokeWidth={1.6} />
            </button>
          )}
          <button
            className="icon-button theme-toggle"
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            <span style={{ display: 'inline-flex' }}>
              {dark ? <Sun size={17} strokeWidth={1.5} /> : <Moon size={17} strokeWidth={1.5} />}
            </span>
          </button>
          {user ? (
            <>
              <Link
                to="/account"
                className="user-pill"
                style={{ textDecoration: 'none' }}
                title={`${user.email} · Manage account`}
              >
                <span>{user.name}</span>
                <em className={`role-tag role-${normalizeRole(user.role)}`}>
                  {formatRoleLabel(normalizeRole(user.role))}
                </em>
              </Link>
              <button type="button" className="outline-button" onClick={onLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <button type="button" className="text-button" onClick={() => onOpenAuthModal('login')}>
                Log in
              </button>
              <button type="button" className="outline-button" onClick={() => onOpenAuthModal('signup')}>
                Sign up
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-button nav-menu-toggle"
            onClick={() => setMobileMenuPath((prev) => (prev === location.pathname ? null : location.pathname))}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X size={18} strokeWidth={1.7} /> : <Menu size={18} strokeWidth={1.7} />}
          </button>
        </div>
      </header>
      {mobileMenuOpen && (
        <>
          <div
            className="nav-drawer-backdrop"
            onClick={() => setMobileMenuPath(null)}
            aria-hidden="true"
          />
          <nav
            id="mobile-nav-drawer"
            className="nav-drawer"
            aria-label="Mobile navigation"
          >
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-drawer-link${isActive ? ' active' : ''}`}
                onClick={() => setMobileMenuPath(null)}
              >
                <span>{item.label}</span>
                <ArrowRight size={14} strokeWidth={1.6} aria-hidden="true" />
              </NavLink>
            ))}
            {user && (
              <NavLink
                to="/account"
                className={({ isActive }) => `nav-drawer-link${isActive ? ' active' : ''}`}
                onClick={() => setMobileMenuPath(null)}
              >
                <span>Account &amp; Verification</span>
                <ArrowRight size={14} strokeWidth={1.6} aria-hidden="true" />
              </NavLink>
            )}
          </nav>
        </>
      )}
    </>
  )
}

const pillars = [
  [Cpu, 'Technology & AI', '/projects'],
  [Rocket, 'Innovation & Projects', '/projects'],
  [FlaskConical, 'Research & Knowledge', '/about'],
  [Briefcase, 'Entrepreneurship', '/opportunities'],
  [Users, 'Events & Community', '/events'],
  [GraduationCap, 'Partnerships & Outreach', '/collaborate'],
] as const

function SectionHeading({ eyebrow, title, script }: { eyebrow: string; title: string; script?: string }) {
  return (
    <div className="section-heading">
      {script && <span className="script">{script}</span>}
      <span className="eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
    </div>
  )
}

function HomePinnedNotice() {
  const [pinnedNotice, setPinnedNotice] = useState<NoticeItem | null>(() => {
    const active = sortNotices(loadLocalNotices()).filter((n) => n.pinned && isNoticeActive(n))
    return active[0] ?? null
  })

  useEffect(() => {
    let active = true
    const refresh = () => {
      void fetchNotices()
        .then((items) => {
          if (!active) return
          const top = sortNotices(items).find((n) => n.pinned && isNoticeActive(n)) ?? null
          setPinnedNotice(top)
        })
        .catch(() => {})
    }
    refresh()
    const unsubscribe = subscribeToSiteSettings(refresh)
    window.addEventListener(SITE_SETTINGS_UPDATED_EVENT, refresh)
    return () => {
      active = false
      unsubscribe()
      window.removeEventListener(SITE_SETTINGS_UPDATED_EVENT, refresh)
    }
  }, [])

  if (!pinnedNotice) return null

  return (
    <div className="home-pinned-notice-wrap">
      <div className="home-pinned-notice" role="region" aria-label="Pinned club notice">
        <div className="home-pinned-notice-copy">
          <span className="ticket-pill">{pinnedNotice.category}</span>
          <strong>{pinnedNotice.title}</strong>
          <span>{pinnedNotice.body}</span>
        </div>
        <div className="home-pinned-notice-actions">
          <Link className="text-link" to="/notices">
            Notice Board <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  )
}

function Home() {
  return <>
    <HeroSection />
    <HomePinnedNotice />

    <main id="main-content" tabIndex={-1} className="home-main">
      <AboutInnovantaSection />

      <section className="section">
        <SectionHeading eyebrow="The six pillars" title="Built around every way ideas grow" />
        <div className="pillar-grid">
          {pillars.map(([Icon, title, to], i) => {
            const IconComponent = Icon
            return (
              <Link className="pillar-card is-clickable" key={title} to={to}>
                <TiltCard delay={i * 0.05}>
                  <span className="card-index">0{i + 1}</span>
                  <div className="pillar-icon-wrap">
                    <IconComponent size={24} strokeWidth={1.5} />
                  </div>
                  <h3>{title}</h3>
                  <ArrowRight className="card-arrow" size={18} />
                </TiltCard>
              </Link>
            )
          })}
        </div>
      </section>

      <WhatWeDoSection />

      <FeaturedEventsSection />

      <section className="join-banner">
        <div className="home-join-frame">
          <InfinityArt compact />
          <div>
            <span className="eyebrow">Join the movement</span>
            <h2>Your ideas deserve<br />a platform</h2>
            <div style={{ display: 'inline-block' }}>
              <Link className="solid-button" to="/community">Join INNOVANTA <ArrowRight size={16} strokeWidth={1.5} /></Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  </>
}

function Events({
  isAuthenticated,
  onRequireLogin,
}: {
  isAuthenticated?: boolean
  onRequireLogin?: (event?: { id: string; name: string }) => void
}) {
  return (
    <PageTitle
      eyebrow="Events"
      script="Moments and memories"
      title="Gatherings that move ideas forward"
      intro="Centralized event details, official registrations, and highlights from across the INNOVANTA ecosystem."
      className="page-title--events"
    >
      <Suspense fallback={<div className="route-loading" role="status">Loading…</div>}>
        <EventsPage
          omitHero
          isAuthenticated={isAuthenticated}
          onRequireLogin={onRequireLogin}
        />
      </Suspense>
    </PageTitle>
  )
}

function Projects() {
  return <ProjectsPage Blueprint={Blueprint} InfinityArt={InfinityArt} />
}

function Community({ isAdmin }: { isAdmin: boolean }) {
  return <CommunityPage PageTitle={PageTitle} isAdmin={isAdmin} />
}

function AdminHub() {
  return <AdminCommandCenter />
}

function Footer({ onOpenSearch }: { onOpenSearch?: () => void }) {
  const [email, setEmail] = useState('')
  const [subscribed, setSubscribed] = useState(false)
  const [analyticsOn, setAnalyticsOn] = useState(() => getAnalyticsConsent())
  const dntActive = isDoNotTrackEnabled()
  const { enabled: globalSearchEnabled } = useSiteFeature('globalSearch')

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return
    addNewsletterSubscriber(email, 'Website Footer')
    void submitNewsletterToSupabase(email, 'Website Footer').catch(() => {})
    trackEvent('newsletter_subscribed')
    setEmail('')
    setSubscribed(true)
  }

  const toggleAnalytics = () => {
    if (dntActive) return
    const next = !analyticsOn
    setAnalyticsConsent(next)
    setAnalyticsOn(next)
  }

  return (
    <footer>
      <div className="footer-inner">
        <div className="footer-brand">
          <Link to="/" aria-label="INNOVANTA home">
            <picture>
              <source srcSet="/assets/innovanta-logo.webp" type="image/webp" />
              <img
                src="/assets/innovanta-logo.png"
                alt="INNOVANTA — Manifest. Build. Impact."
                width={450}
                height={385}
                loading="lazy"
                decoding="async"
              />
            </picture>
          </Link>
          <p className="footer-tagline">
            A student-led ecosystem turning curiosity into real-world engineering, design, and ventures.
          </p>
          <span className="footer-news-label">Community Dispatch</span>
          <FeatureBoundary
            feature="newsletter"
            fallback={<p className="footer-tagline">Newsletter signups are temporarily paused.</p>}
          >
            {subscribed ? (
              <p className="footer-news-ok">Subscribed to INNOVANTA community updates.</p>
            ) : (
              <form className="footer-newsletter" onSubmit={handleSubscribe}>
                <input
                  type="email"
                  required
                  aria-label="Subscribe to INNOVANTA newsletter"
                  placeholder="you@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button type="submit" className="outline-button">
                  Subscribe <ArrowRight size={13} />
                </button>
              </form>
            )}
          </FeatureBoundary>
        </div>

        <div className="footer-links">
          <div>
            <span>Explore</span>
            <Link to="/about">About</Link>
            <Link to="/events">Events</Link>
            <Link to="/projects">Projects</Link>
          </div>
          <div>
            <span>Ecosystem</span>
            <Link to="/community">Community</Link>
            <Link to="/collaborate">Collaborate</Link>
            <Link to="/contact">Contact</Link>
          </div>
          <div>
            <span>Quick Actions</span>
            {onOpenSearch && globalSearchEnabled && (
              <button type="button" className="footer-link-btn" onClick={onOpenSearch}>
                <Search size={13} /> Search site
              </button>
            )}
            <Link to="/community">Join a Team</Link>
            <Link to="/collaborate">Partner with Us</Link>
          </div>
        </div>

        <div className="footer-connect">
          <span>Connect</span>
          <div className="socials">
            <a
              className="footer-social-link"
              href="https://www.instagram.com/"
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
              title="Instagram"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
              </svg>
            </a>
            <a
              className="footer-social-link"
              href="https://www.linkedin.com/"
              target="_blank"
              rel="noreferrer"
              aria-label="LinkedIn"
              title="LinkedIn"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                <rect x="2" y="9" width="4" height="12" />
                <circle cx="4" cy="4" r="2" />
              </svg>
            </a>
            <a
              className="footer-social-link"
              href={INNOVANTA_SUPPORT_MAILTO}
              aria-label="Email INNOVANTA Support"
              title={`Email ${INNOVANTA_SUPPORT_EMAIL}`}
            >
              <Mail size={16} strokeWidth={1.7} />
            </a>
          </div>
          <div className="footer-support-links" aria-label="INNOVANTA support contact">
            <a href={INNOVANTA_SUPPORT_PHONE_HREF}>
              <Phone size={13} strokeWidth={1.7} aria-hidden="true" /> {INNOVANTA_SUPPORT_PHONE}
            </a>
            <a href={INNOVANTA_SUPPORT_MAILTO}>
              <Mail size={13} strokeWidth={1.7} aria-hidden="true" /> {INNOVANTA_SUPPORT_EMAIL}
            </a>
          </div>
          <button
            type="button"
            className="footer-top-btn"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            Back to top <ArrowUp size={13} />
          </button>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} INNOVANTA · MANIFEST. BUILD. IMPACT.</span>
        <span className="footer-bottom-meta">
          <button
            type="button"
            className="footer-privacy-btn"
            onClick={toggleAnalytics}
            disabled={dntActive}
            title={
              dntActive
                ? 'Browser Do Not Track is active — analytics disabled'
                : 'Toggle privacy-safe anonymous page-view analytics (no cookies or PII)'
            }
          >
            {dntActive ? 'Privacy: DNT Respected' : `Analytics: ${analyticsOn ? 'Anonymous On' : 'Opted Out'}`}
          </button>
          <i className="footer-live-dot" aria-hidden="true" />
          Student-led innovation collective
        </span>
      </div>
    </footer>
  )
}

const ROUTE_META: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'INNOVANTA — Manifest. Build. Impact.',
    description:
      'INNOVANTA is a student-led innovation ecosystem where builders, researchers, designers, and founders turn bold ideas into real-world impact.',
  },
  '/about': {
    title: 'About — INNOVANTA',
    description:
      'Learn about INNOVANTA’s student-led mission, multidisciplinary pillars, and builders-first culture.',
  },
  '/events': {
    title: 'Events — INNOVANTA',
    description:
      'Explore upcoming workshops, hackathons, speaker sessions, and event archives across INNOVANTA.',
  },
  '/projects': {
    title: 'Projects — INNOVANTA',
    description:
      'Discover student-built engineering, AI, research, and product prototypes inside INNOVANTA.',
  },
  '/opportunities': {
    title: 'Opportunities — INNOVANTA',
    description:
      'Browse fellowships, grants, competitions, and partner opportunities for student builders.',
  },
  '/community': {
    title: 'Join INNOVANTA — Teams & Community',
    description:
      'Explore INNOVANTA departments, leadership profiles, and community initiatives.',
  },
  '/notices': {
    title: 'Notices — INNOVANTA',
    description:
      'Official announcements, event schedules, and community updates from the INNOVANTA team.',
  },
  '/collaborate': {
    title: 'Collaborate — INNOVANTA',
    description:
      'Partner with INNOVANTA through institutional collaborations, sponsorships, mentorship, and joint projects.',
  },
  '/contact': {
    title: 'Contact — INNOVANTA',
    description:
      'Get in touch with INNOVANTA for enquiries, partnerships, and student community questions.',
  },
  '/admin': {
    title: 'Admin Command Center — INNOVANTA',
    description: 'Manage INNOVANTA events, projects, applications, and community broadcasts.',
  },
  '/account': {
    title: 'Account & Verification — INNOVANTA',
    description: 'Update your email ID freely or change your verified mobile number via OTP.',
  },
  '/login': {
    title: 'Log In — INNOVANTA',
    description: 'Sign in to your INNOVANTA member or builder account.',
  },
  '/signup': {
    title: 'Sign Up — INNOVANTA',
    description: 'Create your INNOVANTA account to RSVP to events and collaborate.',
  },
  '/forgot-password': {
    title: 'Reset Password — INNOVANTA',
    description: 'Request a password reset link for your INNOVANTA account.',
  },
  '/reset-password': {
    title: 'Set New Password — INNOVANTA',
    description: 'Choose a new password for your INNOVANTA account.',
  },
  '/verify-email': {
    title: 'Verify Email — INNOVANTA',
    description: 'Confirm your email address to activate your INNOVANTA account.',
  },
  '/verify-certificate': {
    title: 'Certificate Verification — INNOVANTA',
    description: 'Verify the authenticity of an official INNOVANTA participation certificate.',
  },
  '/verify': {
    title: 'Certificate Verification — INNOVANTA',
    description: 'Verify the authenticity of an official INNOVANTA participation certificate.',
  },
}

const NOT_FOUND_META = {
  title: 'Page Not Found (404) — INNOVANTA',
  description: 'The requested page could not be found on INNOVANTA.',
}

export function resolveRouteMeta(pathname: string): { title: string; description: string } {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (ROUTE_META[normalized]) return ROUTE_META[normalized]
  if (normalized.startsWith('/verify-certificate/')) return ROUTE_META['/verify-certificate']
  return NOT_FOUND_META
}

function RouteMetaAndAnalytics() {
  const { pathname } = useLocation()
  useEffect(() => {
    const meta = resolveRouteMeta(pathname)
    document.title = meta.title
    const descEl = document.querySelector('meta[name="description"]')
    if (descEl) {
      descEl.setAttribute('content', meta.description)
    }
    trackPageView(pathname)
    void checkForUpdatedDeployment()
  }, [pathname])

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void checkForUpdatedDeployment({ force: true })
      }
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdatedDeployment()
      }
    }
    window.addEventListener('pageshow', handlePageShow)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      window.removeEventListener('pageshow', handlePageShow)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])
  return null
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function ProtectedRoute({
  user,
  allowedRoles,
  access,
  loading,
  onOpenLogin,
  children,
}: {
  user: AuthUser | null
  allowedRoles?: UserRole[]
  /** Trusted authorization verdict computed from the Supabase session and profile. */
  access?: AdminAccess
  loading: boolean
  onOpenLogin: () => void
  children: React.ReactNode
}) {
  if (loading) {
    return <div className="route-loading" role="status">Checking your session…</div>
  }

  if (access && !access.allowed) {
    return (
      <PageTitle
        eyebrow="Role-based access"
        title="Access restricted"
        intro={access.message}
      >
        <div className="empty-state">
          <Lock size={32} strokeWidth={1.5} />
          <h2>Admin workspace unavailable</h2>
          <p>{access.message}</p>
          <button type="button" className="solid-button" onClick={() => onOpenLogin()}>
            Log in or sign up <ArrowRight size={15} strokeWidth={1.5} />
          </button>
        </div>
      </PageTitle>
    )
  }

  if (!user) {
    return (
      <PageTitle
        eyebrow="Protected route"
        title="Sign in to continue"
        intro="This section is available to signed-in INNOVANTA members, builders, and admins."
      >
        <div className="empty-state">
          <Lock size={32} strokeWidth={1.5} />
          <h2>Authentication required</h2>
          <p>Log in with Google or create an account to access this workspace.</p>
          <button type="button" className="solid-button" onClick={() => onOpenLogin()}>
            Log in or sign up <ArrowRight size={15} strokeWidth={1.5} />
          </button>
        </div>
      </PageTitle>
    )
  }

  const currentRole = normalizeRole(user.role)
  if (allowedRoles && !allowedRoles.includes(currentRole)) {
    return (
      <PageTitle
        eyebrow="Role-based access"
        title="Access restricted"
        intro={`Your current role (${formatRoleLabel(currentRole)}) does not have permission to view this page.`}
      >
        <div className="empty-state">
          <Lock size={32} strokeWidth={1.5} />
          <h2>Insufficient role permissions</h2>
          <p>Required role: {allowedRoles.map(formatRoleLabel).join(' or ')}.</p>
        </div>
      </PageTitle>
    )
  }

  return <>{children}</>
}

function AnimatedRoutes({
  user,
  adminAccess,
  authLoading,
  onOpenLogin,
}: {
  user: AuthUser | null
  adminAccess: AdminAccess
  authLoading: boolean
  onOpenLogin: (targetEvent?: { id: string; name: string }) => void
}) {
  const location = useLocation()
  const isAdmin = adminAccess.allowed
  return (
    <div key={location.pathname} className="route-stage">
      <Suspense fallback={<div className="route-loading" role="status">Loading…</div>}>
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<AboutPage />} />
            <Route
              path="/events"
              element={
                <FeatureBoundary
                  feature="events"
                  title="Events & RSVP paused"
                  message="Event registration, schedules, and passes are temporarily paused."
                >
                  <Events
                    isAuthenticated={Boolean(user)}
                    onRequireLogin={onOpenLogin}
                  />
                </FeatureBoundary>
              }
            />
            <Route
              path="/projects"
              element={
                <FeatureBoundary
                  feature="projects"
                  title="Projects catalog paused"
                  message="The student Projects catalog and idea submissions are temporarily paused."
                >
                  <Projects />
                </FeatureBoundary>
              }
            />
            <Route
              path="/opportunities"
              element={
                <FeatureBoundary
                  feature="opportunities"
                  title="Opportunities board paused"
                  message="The Opportunities board is temporarily paused. Check back soon."
                >
                  <OpportunitiesPage />
                </FeatureBoundary>
              }
            />
            <Route
              path="/community"
              element={
                <FeatureBoundary
                  feature="communityDirectory"
                  title="Community directory paused"
                  message="The live Community directory and recruitment board are temporarily paused."
                >
                  <Community isAdmin={isAdmin} />
                </FeatureBoundary>
              }
            />
            <Route
              path="/notices"
              element={<NoticeBoardPage isAdmin={isAdmin} />}
            />
            <Route
              path="/collaborate"
              element={
                <FeatureBoundary
                  feature="contactForms"
                  title="Collaboration form paused"
                  message={`Online collaboration enquiries are temporarily paused. Email ${INNOVANTA_SUPPORT_EMAIL} or call ${INNOVANTA_SUPPORT_PHONE} instead.`}
                >
                  <ContactFormPage type="collaboration" />
                </FeatureBoundary>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute
                  user={user}
                  allowedRoles={['admin']}
                  access={adminAccess}
                  loading={authLoading}
                  onOpenLogin={onOpenLogin}
                >
                  <AdminHub />
                </ProtectedRoute>
              }
            />
            <Route
              path="/account"
              element={
                <ProtectedRoute user={user} allowedRoles={['member', 'builder', 'admin']} loading={authLoading} onOpenLogin={onOpenLogin}>
                  {user ? <AccountSection user={user} /> : null}
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/verify-certificate" element={<CertificateVerifyPage />} />
            <Route path="/verify-certificate/:token" element={<CertificateVerifyPage />} />
            <Route path="/verify" element={<CertificateVerifyPage />} />
            <Route
              path="/contact"
              element={
                <FeatureBoundary
                  feature="contactForms"
                  title="Contact form paused"
                  message={`Online contact enquiries are temporarily paused. Email ${INNOVANTA_SUPPORT_EMAIL} or call ${INNOVANTA_SUPPORT_PHONE} instead.`}
                >
                  <ContactFormPage type="contact" />
                </FeatureBoundary>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </div>
  )
}

function AppShellContent() {
  const location = useLocation()
  const navigate = useNavigate()
  const [idleEnhancementsReady, setIdleEnhancementsReady] = useState(false)
  const [assistantLoaded, setAssistantLoaded] = useState(false)
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | null>(null)
  const [authModalSubtitle, setAuthModalSubtitle] = useState<string | undefined>(undefined)
  const [searchOpen, setSearchOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const logoutNotice = logoutError
  const supaAuth = useAuth()
  const siteFlags = useSiteControl()
  const globalSearchEnabled = siteFlags.globalSearch.enabled
  const maintenanceActive = siteFlags.maintenanceMode.enabled
  const isControlOrAuthRoute =
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/verify-certificate') ||
    location.pathname === '/verify' ||
    ['/login', '/signup', '/forgot-password', '/reset-password', '/verify-email'].includes(
      location.pathname,
    )
  const showMaintenanceScreen = maintenanceActive && !isControlOrAuthRoute

  useEffect(() => {
    return installGlobalErrorCapture()
  }, [])

  // Show a routed logout warning once, then strip only that key from history
  // state. Replacing the entry (keeping path, search, hash and other state)
  // means the effect cannot retrigger for the same warning.
  useEffect(() => {
    const state: unknown = location.state
    if (!state || typeof state !== 'object' || Array.isArray(state)) return
    const { logoutWarning, ...rest } = state as Record<string, unknown>
    if (typeof logoutWarning !== 'string') return

    setLogoutError(logoutWarning)
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: Object.keys(rest).length > 0 ? rest : null,
    })
  }, [location.hash, location.pathname, location.search, location.state, navigate])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => setIdleEnhancementsReady(true), { timeout: 1800 })
      return () => win.cancelIdleCallback?.(id)
    }
    const timer = window.setTimeout(() => setIdleEnhancementsReady(true), 1200)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!globalSearchEnabled) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [globalSearchEnabled])

  // Admin authorization is resolved from the Supabase session and the profile row
  // loaded under RLS, and fails closed if identity verification is incomplete.
  const adminAccess = resolveAdminAccess({
    configured: supaAuth.configured,
    error: supaAuth.error,
    user: supaAuth.user,
    profile: supaAuth.profile,
  })

  const user: AuthUser | null = resolveIdentity(supaAuth.user, supaAuth.profile)
  const isAdmin = adminAccess.allowed
  const activeAuthModalMode = user ? null : authModalMode

  const openAuthModal = useCallback(
    (mode: 'login' | 'signup' = 'login', subtitle?: string) => {
      setAuthModalSubtitle(subtitle)
      setAuthModalMode(mode)
    },
    [],
  )

  const [broadcast, setBroadcast] = useState(() => loadClubBroadcast())

  useEffect(() => {
    let active = true
    const refreshBroadcast = () => {
      if (!isSupabaseConfigured()) {
        if (active) setBroadcast(loadClubBroadcast())
        return
      }
      void fetchSiteSetting('club_broadcast', loadClubBroadcast()).then((next) => {
        if (active) setBroadcast(next)
      })
    }
    refreshBroadcast()
    const unsubscribe = subscribeToSiteSettings(refreshBroadcast)
    const onLocalUpdate = () => refreshBroadcast()
    window.addEventListener(SITE_SETTINGS_UPDATED_EVENT, onLocalUpdate)
    return () => {
      active = false
      unsubscribe()
      window.removeEventListener(SITE_SETTINGS_UPDATED_EVENT, onLocalUpdate)
    }
  }, [])

  const handleAuthSuccess = () => {
    setAuthModalMode(null)
    setAuthModalSubtitle(undefined)
  }

  const handleLogout = async () => {
    setLogoutError('')
    try {
      const outcome = await endAuthenticatedSession(
        supaAuth.signOut,
        supaAuth.clearLocalAuthState,
      )
      if (!outcome.serverSignedOut) {
        setLogoutError(
          'You have been signed out on this device, but the server could not confirm the session ended. Check your connection before signing in again.',
        )
      }
    } catch (caught) {
      setLogoutError(caught instanceof Error ? caught.message : 'Could not sign out. Please try again.')
    }
  }

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <RouteMetaAndAnalytics />
      {maintenanceActive && (
        <div className="maintenance-banner" role="status">
          <span className="ticket-pill">MAINTENANCE MODE</span>
          <span>Public routes are currently in scheduled maintenance mode.</span>
          {isControlOrAuthRoute && <Link to="/admin">Manage in Admin</Link>}
        </div>
      )}
      <FeatureBoundary feature="introSplash" silent>
        <IntroSplash />
      </FeatureBoundary>
      {activeAuthModalMode !== null && !showMaintenanceScreen && (
        <Suspense
          fallback={
            <div
              className="modal-backdrop"
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 120,
                background: 'rgba(12, 10, 14, 0.76)',
                display: 'grid',
                placeItems: 'center',
                padding: 16,
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Opening Google sign-in"
            >
              <div
                className="event-modal auth-modal"
                style={{
                  width: 'min(480px, 100%)',
                  background: 'var(--card, #f7f1e6)',
                  color: 'var(--text, #1d1816)',
                  border: '1px solid var(--border, #d8cab6)',
                  borderRadius: 16,
                  padding: 32,
                }}
              >
                <p style={{ margin: 0 }}>Opening Google sign-in…</p>
              </div>
            </div>
          }
        >
          <AuthModal
            mode={activeAuthModalMode}
            subtitle={authModalSubtitle}
            onClose={() => {
              setAuthModalMode(null)
              setAuthModalSubtitle(undefined)
            }}
            onDismiss={() => {
              clearPendingEventRegistration()
            }}
            onSwitchMode={(nextMode) => setAuthModalMode(nextMode)}
            onSuccess={handleAuthSuccess}
          />
        </Suspense>
      )}
      <ScrollProgressBar />
      <ScrollToTop />
      <Navbar
        user={user}
        isAdmin={isAdmin}
        onOpenAuthModal={(mode) => openAuthModal(mode)}
        onLogout={() => { void handleLogout() }}
        onOpenSearch={() => setSearchOpen(true)}
      />
      {logoutNotice && <p className="auth-error" role="alert">{logoutNotice}</p>}
      {searchOpen && globalSearchEnabled && (
        <FeatureBoundary feature="globalSearch" silent>
          <Suspense fallback={null}>
            <GlobalSearchModal
              open
              onClose={() => setSearchOpen(false)}
              isAdmin={isAdmin}
            />
          </Suspense>
        </FeatureBoundary>
      )}
      {broadcast.active && (
        <div className="club-broadcast-bar" role="region" aria-label="Club announcement">
          <span className="ticket-pill">{broadcast.tag}</span>
          <strong>{broadcast.headline}</strong>
          <span>{broadcast.message}</span>
          <Link to={broadcast.ctaPath}>
            {broadcast.ctaLabel} <ArrowRight size={13} />
          </Link>
        </div>
      )}
      {!showMaintenanceScreen && (
        <div className="home-motion-bg blueprint" aria-hidden="true">
          <div className="grain" />
          {DECORATIVE_BUBBLE_ANIMATIONS_ENABLED && idleEnhancementsReady && (
            <FeatureBoundary feature="blueprintCanvas" silent>
              <Suspense fallback={null}>
                <InteractiveBlueprintCanvas />
              </Suspense>
            </FeatureBoundary>
          )}
        </div>
      )}
      {!showMaintenanceScreen && siteFlags.siteAssistant.enabled && (
        assistantLoaded ? (
          <FeatureBoundary feature="siteAssistant" silent>
            <Suspense fallback={null}>
              <SiteAssistant isAdmin={isAdmin} defaultOpen />
            </Suspense>
          </FeatureBoundary>
        ) : (
          <div className="site-assistant">
            <button
              type="button"
              className="assistant-trigger"
              aria-label="Ask Guide — Open INNOVANTA Guide"
              aria-expanded={false}
              onClick={() => setAssistantLoaded(true)}
            >
              <MessageSquare size={18} strokeWidth={1.6} />
              <span>Ask Guide</span>
            </button>
          </div>
        )
      )}
      {showMaintenanceScreen ? (
        <main id="main-content" tabIndex={-1} className="maintenance-screen" role="status">
          <span className="eyebrow">SCHEDULED MAINTENANCE</span>
          <h1>INNOVANTA is updating its workspace.</h1>
          <p>
            Public sections are temporarily paused while our team performs maintenance. Check back shortly, or
            sign in if you are an administrator.
          </p>
          <div className="feature-boundary-actions">
            <Link className="outline-button" to="/login">
              Admin sign in
            </Link>
          </div>
        </main>
      ) : (
        <AnimatedRoutes
          user={user}
          adminAccess={adminAccess}
          authLoading={supaAuth.loading}
          onOpenLogin={(targetEvent) => {
            openAuthModal(
              'login',
              targetEvent?.name
                ? `Sign in with Google to continue registering for ${targetEvent.name}.`
                : undefined,
            )
          }}
        />
      )}
      <Footer onOpenSearch={() => setSearchOpen(true)} />
    </>
  )
}

function AppShell() {
  return (
    <BrowserRouter>
      <AppShellContent />
    </BrowserRouter>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}

export default App
