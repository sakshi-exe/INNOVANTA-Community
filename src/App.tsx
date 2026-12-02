import { useEffect, useState } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { ValidationError, useForm } from '@formspree/react'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignupPage,
  VerifyEmailPage,
} from './auth/AuthPages'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { AdminDashboard } from './components/admin/AdminDashboard'
import {
  createCollaborationEnquiry,
  createContactEnquiry,
  fetchPublicOpportunities,
  fetchPublicProjects,
} from './lib/publicData'
import { isSupabaseConfigured } from './lib/supabase'
import type { Tables, TablesInsert } from './lib/database.types'
import {
  ArrowRight, Award, BookOpen, CalendarDays, Camera, Code2, Compass, Cpu,
  FlaskConical, GraduationCap, Lightbulb, Moon, Sun, Menu, X, Rocket, Trophy, Users, Briefcase,
  CheckCircle2, Phone, Mail
} from 'lucide-react'
import heroArt from './assets/hero.png'
import { communityDepartments as pillars } from './data/communityDepartments'
import { featuredOpportunities, opportunityCategories, type OpportunityStatus, whyExplore } from './data/opportunities'
import { communityBuilds, featuredProjectPlaceholder, projectCategories } from './data/projects'
import { recruitmentStatus } from './data/recruitmentStatus'
import { EventsPage } from './components/EventsPage'
import './App.css'

const nav = [
  ['Home', '/'], ['About', '/about'], ['Events', '/events'], ['Projects', '/projects'],
  ['Opportunities', '/opportunities'], ['Community', '/community'],
]

const communitySignupUrl = 'https://docs.google.com/forms/d/e/1FAIpQLSczCWey4lBtcnEA6KGtdr54m03EU6zxE84C6eJOOj3pQwy7nQ/viewform?usp=header'

function Logo() {
  return <Link className="logo" to="/" aria-label="INNOVANTA home">
    <img src="/assets/innovanta-logo.png" alt="INNOVANTA — Manifest. Build. Impact." />
  </Link>
}

function SignupLink({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <a className={className} href={communitySignupUrl} target="_blank" rel="noopener noreferrer">{children}</a>
}

function Blueprint({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={`blueprint ${className}`}><div className="grain" />{children}</div>
}

function InfinityArt({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`infinity-art ${compact ? 'compact' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 700 390" fill="none">
        <defs>
          <filter id="soft"><feGaussianBlur stdDeviation="10" /></filter>
        </defs>
        <ellipse cx="350" cy="195" rx="292" ry="292" stroke="currentColor" strokeOpacity=".11" />
        <ellipse cx="350" cy="195" rx="220" ry="220" stroke="currentColor" strokeOpacity=".09" strokeDasharray="3 8" />
        <path d="M350 195C292 85 186 67 109 122C31 178 43 296 146 314C252 333 300 263 350 195C400 127 448 57 554 76C660 95 668 214 590 268C512 322 408 305 350 195Z"
          stroke="#b99be8" strokeWidth="42" strokeLinecap="round" opacity=".7" />
        <path d="M350 195C292 85 186 67 109 122C31 178 43 296 146 314C252 333 300 263 350 195C400 127 448 57 554 76C660 95 668 214 590 268C512 322 408 305 350 195Z"
          stroke="#d9a34e" strokeWidth="38" strokeLinecap="round" opacity=".38" transform="translate(34 18)" />
        <path d="M350 195C292 85 186 67 109 122C31 178 43 296 146 314C252 333 300 263 350 195C400 127 448 57 554 76C660 95 668 214 590 268C512 322 408 305 350 195Z"
          stroke="currentColor" strokeOpacity=".18" strokeWidth="2" strokeDasharray="7 9" />
        <path d="M350 195L350 24M350 195L350 366M350 195L105 195M350 195L595 195" stroke="currentColor" strokeOpacity=".16" />
        <circle cx="350" cy="195" r="8" fill="#b99be8" /><circle cx="350" cy="195" r="3" fill="#302019" />
      </svg>
    </div>
  )
}

function Navbar() {
  const [open, setOpen] = useState(false)
  const [dark, setDark] = useState(() => localStorage.getItem('innovanta-theme') === 'dark')
  const [logoutError, setLogoutError] = useState('')
  const { user, profile, signOut } = useAuth()
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('innovanta-theme', dark ? 'dark' : 'light')
  }, [dark])
  async function logout() {
    setLogoutError('')
    try {
      await signOut()
      setOpen(false)
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Could not sign out. Please try again.')
    }
  }
  return (
    <header className="navbar">
      <Logo />
      <nav className={open ? 'nav-links open' : 'nav-links'} aria-label="Main navigation">
        {nav.map(([label, to]) => <NavLink key={to} to={to} onClick={() => setOpen(false)}>{label}</NavLink>)}
        {user
          ? <NavLink className="mobile-auth-link" to={profile?.role === 'admin' ? '/admin' : '/community'} onClick={() => setOpen(false)}>{profile?.role === 'admin' ? 'Admin dashboard' : 'Member account'}</NavLink>
          : <><NavLink className="mobile-auth-link" to="/login" onClick={() => setOpen(false)}>Log in</NavLink><NavLink className="mobile-auth-link" to="/signup" onClick={() => setOpen(false)}>Sign up</NavLink></>}
        {user && <button className="mobile-auth-link mobile-logout" type="button" onClick={() => void logout()}>Log out</button>}
      </nav>
      <div className="nav-actions">
        <button className="icon-button theme-toggle" onClick={() => setDark(v => !v)} aria-label="Toggle theme">
          {dark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        {user
          ? <><Link className="text-button" to={profile?.role === 'admin' ? '/admin' : '/community'}>{profile?.role === 'admin' ? 'Dashboard' : 'Account'}</Link><button className="text-button nav-logout" type="button" onClick={() => void logout()}>Log out</button></>
          : <><Link className="text-button" to="/login">Log in</Link><Link className="outline-button" to="/signup">Sign up</Link></>}
        <button className="icon-button menu-button" onClick={() => setOpen(v => !v)} aria-label="Toggle menu">
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {logoutError && <span className="nav-auth-error" role="alert">{logoutError}</span>}
    </header>
  )
}

function SectionHeading({ eyebrow, title, script }: { eyebrow: string; title: string; script?: string }) {
  return <div className="section-heading">
    {script && <span className="script">{script}</span>}
    <span className="eyebrow">{eyebrow}</span>
    <h2>{title}</h2>
  </div>
}

function AnimatedSection({ children, className = '', id }: { children: React.ReactNode; className?: string; id?: string }) {
  return <motion.section
    className={className}
    id={id}
    initial={{ opacity: 0, y: 22 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: .12 }}
    transition={{ duration: .6, ease: 'easeOut' }}
  >{children}</motion.section>
}

function CollaborateSection({ children, className = '', id }: { children: React.ReactNode; className?: string; id?: string }) {
  const reduceMotion = useReducedMotion()
  return <motion.section
    className={className}
    id={id}
    initial={reduceMotion ? false : { opacity: 0, y: 22 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: .12 }}
    transition={{ duration: reduceMotion ? 0 : .6, ease: 'easeOut' }}
  >{children}</motion.section>
}

function Home() {
  const activities = [
    { title: 'LEARN', description: 'Explore technology, research and new ways of thinking.' },
    { title: 'BUILD', description: 'Move ideas into projects through practice and experimentation.' },
    { title: 'CONNECT', description: 'Exchange perspectives and collaborate with curious minds.' },
    { title: 'GROW', description: 'Develop skills, confidence and a sense of what is possible.' },
  ]
  const milestones = [
    {
      date: '14 September 2026',
      dateTime: '2026-09-14',
      title: 'INNOVANTA founded',
      description: 'Founded by Sakshi Rakhade with a vision for a student-led innovation ecosystem.',
    },
    {
      date: '30 September 2026',
      dateTime: '2026-09-30',
      title: 'BUILD YOUR FEST STALL',
      description: 'A dated milestone in INNOVANTA’s journey, recorded as the BUILD YOUR FEST STALL initiative.',
    },
    {
      date: '18 October 2026',
      dateTime: '2026-10-18',
      title: 'BREW & BUILD',
      description: 'BREW & BUILD is recorded as a dated INNOVANTA gathering.',
    },
  ]
  const opportunities = [
    { icon: CalendarDays, title: 'Events', description: 'Explore INNOVANTA gatherings and event updates.', to: '/events', link: 'Explore events' },
    { icon: Rocket, title: 'Projects', description: 'Discover the project space and ideas in development.', to: '/projects', link: 'Explore projects' },
    { icon: Users, title: 'Recruitment', description: 'Find team information and recruitment updates when available.', to: '/community', link: 'Meet the community' },
    { icon: Briefcase, title: 'Collaborations', description: 'Start a conversation about working together.', to: '/collaborate', link: 'Collaborate with us' },
  ]

  return <>
    <Blueprint className="hero">
      <InfinityArt />
      <motion.div className="hero-copy" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .65, ease: 'easeOut' }}>
        <img className="hero-official-logo" src="/assets/innovanta-logo.png" alt="INNOVANTA — Manifest. Build. Impact." />
        <span className="eyebrow">AN OPEN INNOVATION ECOSYSTEM.</span>
        <h1>
          <span>IDEAS INTO ACTION.</span>
          <span><em>INNOVATION</em> INTO IMPACT.</span>
        </h1>
        <p>INNOVANTA is a student-led innovation ecosystem bringing together curious minds, creators, developers, researchers and aspiring entrepreneurs to explore possibilities, collaborate on ideas and build solutions that matter.</p>
        <div className="hero-actions">
          <Link className="solid-button" to="/community">Join the Community <ArrowRight size={16} /></Link>
          <Link className="text-link" to="/about">Explore INNOVANTA <ArrowRight size={15} /></Link>
        </div>
        <div className="manifest">MANIFEST. BUILD. IMPACT.</div>
      </motion.div>
    </Blueprint>

    <main className="home-page">
      <AnimatedSection className="section home-intro">
        <SectionHeading eyebrow="THE INNOVANTA ECOSYSTEM" title="MORE THAN A COMMUNITY. AN ECOSYSTEM." />
        <p className="intro-text">INNOVANTA brings together people, ideas, knowledge and opportunities in one student-led ecosystem. It is a place to explore interests, collaborate across disciplines, develop practical skills and build ideas with purpose.</p>
      </AnimatedSection>

      <AnimatedSection className="section home-pillars">
        <div className="home-section-heading">
          <SectionHeading eyebrow="SIX PILLARS" title="A space for every kind of curiosity." />
          <Link className="text-link" to="/about#ecosystem">Explore the ecosystem <ArrowRight size={15} /></Link>
        </div>
        <div className="home-pillar-grid">
          {pillars.map(({ icon: Icon, title, description }, i) => (
            <motion.article className="home-pillar-card" key={title} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * .06 }}>
              <span className="card-index">0{i + 1}</span>
              <Icon size={25} strokeWidth={1.5} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
            </motion.article>
          ))}
        </div>
      </AnimatedSection>

      <AnimatedSection className="section home-happen">
        <div className="home-happen-copy">
          <SectionHeading eyebrow="WHAT HAPPENS HERE" title="LEARN / BUILD / CONNECT / GROW." />
          <p>Different interests, shared momentum. Find a starting point, explore it with others and take the next step at your own pace.</p>
          <div className="home-activity-list">
            {activities.map(({ title, description }, i) => (
              <article key={title}>
                <span>0{i + 1}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
                <ArrowRight size={17} aria-hidden="true" />
              </article>
            ))}
          </div>
        </div>
        <div className="home-happen-visual" aria-hidden="true">
          <InfinityArt compact />
          <img src={heroArt} alt="" />
          <span>IDEAS / IN MOTION</span>
        </div>
      </AnimatedSection>

      <AnimatedSection className="section home-journey">
        <div className="home-section-heading">
          <SectionHeading eyebrow="OUR JOURNEY" script="A beginning, in milestones." title="The story so far." />
          <p>Key dates marking the start of INNOVANTA and its early initiatives.</p>
        </div>
        <div className="journey-grid">
          {milestones.map(({ date, dateTime, title, description }, i) => (
            <motion.article className="journey-card" key={dateTime} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * .07 }}>
              <div className={`journey-visual journey-visual-${i + 1}`} aria-hidden="true">
                <span className="journey-visual-index">0{i + 1}</span>
                <span className="journey-symbol"><img src="/assets/innovanta-symbol.png" alt="" /></span>
                <span className="journey-visual-caption">INNOVANTA / 2026</span>
              </div>
              <div className="journey-copy">
                <time dateTime={dateTime}>{date}</time>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </motion.article>
          ))}
        </div>
      </AnimatedSection>

      <AnimatedSection className="section home-opportunities">
        <div className="home-section-heading">
          <SectionHeading eyebrow="FEATURED OPPORTUNITIES" title="Find a way to take part." />
          <Link className="text-link" to="/opportunities">See opportunities <ArrowRight size={15} /></Link>
        </div>
        <div className="opportunity-grid">
          {opportunities.map(({ icon: Icon, title, description, to, link }) => (
            <article className="opportunity-card" key={title}>
              <Icon size={23} strokeWidth={1.5} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
              <Link to={to}>{link}<ArrowRight size={15} /></Link>
            </article>
          ))}
        </div>
      </AnimatedSection>

      <section className="home-final-cta">
        <Blueprint className="home-final-blueprint">
          <InfinityArt compact />
          <div className="home-final-copy">
            <span className="eyebrow">MANIFEST. BUILD. IMPACT.</span>
            <h2>YOUR IDEAS DESERVE<br />A PLATFORM.</h2>
            <Link className="solid-button" to="/community">Join the community <ArrowRight size={16} /></Link>
          </div>
        </Blueprint>
      </section>
    </main>
  </>
}

function Events() {
  return <EventsPage PageTitle={PageTitle} />
}

function PageTitle({ eyebrow, script, title, intro, children }: { eyebrow: string; script?: string; title: string; intro: string; children?: React.ReactNode }) {
  return <Blueprint className="page-title"><div className="page-title-inner">
    <span className="eyebrow">{eyebrow}</span>{script && <span className="script">{script}</span>}
    <h1>{title}</h1><p>{intro}</p>
  </div>{children && <div className="page-content">{children}</div>}</Blueprint>
}

function About() {
  const leadership = [
    { name: 'THE COUNCIL', title: 'Executive Leadership', description: 'Executive leadership for the INNOVANTA ecosystem.' },
    { name: 'THE CORE', title: 'Core Execution Team', description: 'The core team for execution across INNOVANTA.' },
    { name: 'THE COMMUNITY', title: 'General Members', description: 'General members of the INNOVANTA community.' },
  ]

  return <main className="about-page">
    <Blueprint className="about-hero">
      <InfinityArt compact />
      <motion.div className="about-hero-copy" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .65, ease: 'easeOut' }}>
        <span className="eyebrow">THE STORY BEHIND INNOVANTA</span>
        <h1><span>BUILT ON IDEAS.</span><span><em>DRIVEN BY POSSIBILITY.</em></span></h1>
        <p>INNOVANTA is a student-led open innovation ecosystem where students can explore interests, learn by doing and build ideas together.</p>
        <Link className="text-link" to="#our-story">Discover our story <ArrowRight size={15} /></Link>
      </motion.div>
    </Blueprint>

    <AnimatedSection className="section about-story" id="our-story">
      <div className="about-story-heading">
        <SectionHeading eyebrow="OUR STORY" script="A vision with room to grow." title="It began with possibility." />
        <span className="about-story-date">14 SEPTEMBER<br />2026</span>
      </div>
      <div className="about-story-copy">
        <p>INNOVANTA is a student-led open innovation ecosystem founded on 14 September 2026 by Sakshi Rakhade. It was created to give students room to explore interests, learn through practice, find collaborators and build ideas into meaningful projects. The goal is to bring curiosity, knowledge and opportunity together in a space where students can grow by making things happen.</p>
        <Link className="text-link" to="/community">Find your place in the community <ArrowRight size={15} /></Link>
      </div>
    </AnimatedSection>

    <AnimatedSection className="section about-mission-vision">
      <article className="about-purpose-card">
        <span className="about-section-index">01 / OUR MISSION</span>
        <h2>Make room to learn, innovate and build.</h2>
        <p>Empower students with opportunities, resources and collaboration to turn ideas into meaningful solutions.</p>
      </article>
      <article className="about-purpose-card about-vision-card">
        <span className="about-section-index">02 / OUR VISION</span>
        <h2>Connect talent with possibility.</h2>
        <p>Build a connected ecosystem where students become creators, problem-solvers and future leaders.</p>
      </article>
    </AnimatedSection>

    <AnimatedSection className="about-philosophy">
      <div className="section philosophy-inner">
        <SectionHeading eyebrow="OUR PHILOSOPHY" title="Three words. One way forward." />
        <div className="philosophy-grid">
          <article><span>01</span><h3>MANIFEST</h3><p>Imagine possibilities.</p></article>
          <article><span>02</span><h3>BUILD</h3><p>Turn ideas into action.</p></article>
          <article><span>03</span><h3>IMPACT</h3><p>Create meaningful value.</p></article>
        </div>
      </div>
    </AnimatedSection>

    <AnimatedSection className="section about-ecosystem" id="ecosystem">
      <div className="home-section-heading">
        <SectionHeading eyebrow="THE ECOSYSTEM" script="Six connected ways to explore." title="A place for ideas to take shape." />
        <p>Each pillar offers a different way to learn, contribute and connect ideas to action.</p>
      </div>
      <div className="about-pillar-grid">
        {pillars.map(({ icon: Icon, title, description }, i) => (
          <article className="about-pillar-card" key={title}>
            <span className="card-index">0{i + 1}</span>
            <Icon size={25} strokeWidth={1.5} aria-hidden="true" />
            <h3>{title}</h3>
            <p>{description}</p>
          </article>
        ))}
      </div>
    </AnimatedSection>

    <AnimatedSection className="section about-founder">
      <div className="founder-profile">
        <div className="founder-portrait" role="img" aria-label="Founder portrait placeholder; approved photograph not yet provided">
          <div className="founder-portrait-art"><InfinityArt compact /><span>SR</span></div>
          <p>FOUNDER PORTRAIT / APPROVED PHOTO TO BE ADDED</p>
        </div>
        <div className="founder-bio">
          <span className="eyebrow">THE FOUNDER</span>
          <h2>Sakshi Rakhade</h2>
          <p className="founder-role">Founder, INNOVANTA</p>
          <p>INNOVANTA began with Sakshi’s vision for a student-led space where curiosity could lead to learning, collaboration and meaningful projects.</p>
          <a className="founder-link" href="https://www.linkedin.com/in/sakshi-rakhade-9081a332a/" target="_blank" rel="noopener noreferrer" aria-label="Sakshi Rakhade on LinkedIn">
            <span className="linkedin-mark" aria-hidden="true">in</span> Connect on LinkedIn <ArrowRight size={14} aria-hidden="true" />
          </a>
        </div>
      </div>
    </AnimatedSection>

    <AnimatedSection className="section about-leadership">
      <div className="home-section-heading">
        <SectionHeading eyebrow="HOW WE COME TOGETHER" title="Leadership with community at its centre." />
        <p>Three connected layers support how INNOVANTA is guided, organised and experienced.</p>
      </div>
      <div className="leadership-grid">
        {leadership.map(({ name, title, description }, i) => (
          <article key={name}>
            <span className="about-section-index">0{i + 1} / {name}</span>
            <h3>{title}</h3>
            <p>{description}</p>
          </article>
        ))}
      </div>
    </AnimatedSection>

    <AnimatedSection className="section about-looking-ahead">
      <div>
        <span className="eyebrow">LOOKING AHEAD</span>
        <h2>Keep curiosity moving forward.</h2>
      </div>
      <div>
        <p>INNOVANTA aims to expand through research, technology, entrepreneurship, industry engagement and community initiatives—creating more ways for students to explore, collaborate and build with purpose.</p>
        <Link className="solid-button" to="/collaborate">Start a conversation <ArrowRight size={16} /></Link>
      </div>
    </AnimatedSection>

    <AnimatedSection className="section about-closing">
      <Blueprint className="about-closing-blueprint">
        <InfinityArt compact />
        <div className="about-closing-copy">
          <span className="eyebrow">INNOVANTA / COMMUNITY</span>
          <h2>BE PART OF WHAT'S NEXT.</h2>
          <Link className="solid-button" to="/community">Join the Community <ArrowRight size={16} /></Link>
        </div>
      </Blueprint>
    </AnimatedSection>
  </main>
}

const projectCategoryIcons = {
  ai: Cpu,
  development: Code2,
  research: FlaskConical,
  social: Users,
  entrepreneurship: Briefcase,
}

const communityBuildIcons = {
  collaboration: Users,
  experiment: FlaskConical,
  prototype: Rocket,
  initiative: Lightbulb,
}

function Projects() {
  const [projects, setProjects] = useState<Tables<'projects'>[] | null>(null)
  const [dataError, setDataError] = useState('')
  const [projectCategory, setProjectCategory] = useState<string | null>(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    let active = true
    void fetchPublicProjects()
      .then((result) => { if (active && result) setProjects(result) })
      .catch((caught: unknown) => { if (active) setDataError(caught instanceof Error ? `Live projects could not be loaded. Showing the built-in project information instead. ${caught.message}` : 'Live projects could not be loaded. Showing the built-in project information instead.') })
    return () => { active = false }
  }, [])

  const featuredProject = projects?.find((project) => project.featured) ?? projects?.[0]
  const isPlaceholderProject = !featuredProject || featuredProject.title === featuredProjectPlaceholder.title
  const otherProjects = projects?.filter((project) => project.id !== featuredProject?.id) ?? []
  const projectFilters = [...new Set(otherProjects.map((project) => project.category))].sort()
  const visibleProjects = projectCategory === null
    ? otherProjects
    : otherProjects.filter((project) => project.category === projectCategory)

  return <PageTitle eyebrow="IDEAS IN PROGRESS. IMPACT IN MOTION." title="FROM CURIOSITY TO CREATION." intro="Explore ideas, experiments and solutions built by the INNOVANTA community.">
    <div className="projects-page-content">
      {dataError && <p className="public-data-warning" role="status">{dataError}</p>}
      <AnimatedSection className="projects-section projects-featured">
        <div className="home-section-heading projects-section-heading">
          <SectionHeading eyebrow="FEATURED PROJECTS" title="A place for ideas to take shape." />
          <p>Project details will be featured here when verified community submissions are ready to share.</p>
        </div>
        {projects && projects.length === 0 ? (
          <div className="empty-state"><h2>No published projects yet.</h2><p>Verified community projects will appear here when they are ready to share.</p></div>
        ) : (
          <article className="project-featured-card">
            <div className="project-featured-visual" role="img" aria-label={featuredProject?.title ?? 'Branded placeholder visual for the featured project showcase'}>
              <span className="project-visual-kicker">INNOVANTA / PROJECT ARCHIVE</span>
              {featuredProject?.visual_url
                ? <img className="project-database-visual" src={featuredProject.visual_url} alt="" />
                : <div className="project-visual-center" aria-hidden="true"><InfinityArt compact /><span>∞</span></div>}
              <span className="project-visual-placeholder">{isPlaceholderProject ? featuredProjectPlaceholder.visualLabel : featuredProject?.category ?? 'PROJECT / FEATURE'}</span>
              <span className="project-visual-index">01 / FEATURE</span>
            </div>
            <div className="project-featured-copy">
              <div className="project-featured-status"><span className="project-status-dot" aria-hidden="true" />{isPlaceholderProject ? featuredProjectPlaceholder.status : featuredProject?.status === 'published' ? 'Published' : featuredProject?.status}</div>
              <span className="project-card-kicker">{isPlaceholderProject ? 'FEATURED / PLACEHOLDER' : featuredProject?.featured ? 'FEATURED / COMMUNITY BUILD' : 'COMMUNITY PROJECT'}</span>
              <h3>{featuredProject?.title ?? featuredProjectPlaceholder.title}</h3>
              <p>{featuredProject?.description ?? featuredProjectPlaceholder.description}</p>
              <dl className="project-metadata">
                <div><dt>Category</dt><dd>{featuredProject?.category ?? featuredProjectPlaceholder.category}</dd></div>
                <div><dt>Technologies</dt><dd>{featuredProject?.technologies || featuredProjectPlaceholder.technologies}</dd></div>
              </dl>
              <div className="project-featured-actions">
                {featuredProject?.project_url
                  ? <a className="solid-button project-view-button" href={featuredProject.project_url} target="_blank" rel="noopener noreferrer">View Project <ArrowRight size={15} aria-hidden="true" /></a>
                  : <button className="solid-button project-view-button" type="button" disabled aria-describedby="project-view-note">View Project <ArrowRight size={15} aria-hidden="true" /></button>}
                <span id="project-view-note">{featuredProject?.project_url ? 'Opens the project link in a new tab.' : 'Available when a verified project is added.'}</span>
              </div>
            </div>
          </article>
        )}
        {otherProjects.length > 0 && <div className="project-record-catalog">
          <div className="project-record-toolbar">
            <div>
              <span className="eyebrow">COMMUNITY PROJECTS</span>
              <h2>More ideas in motion.</h2>
            </div>
            <span>{visibleProjects.length} {visibleProjects.length === 1 ? 'project' : 'projects'}</span>
          </div>
          {projectFilters.length > 1 && <div className="filter-row project-category-filters" role="group" aria-label="Filter community projects by category">
            {[null, ...projectFilters].map((category) => (
              <button
                key={category ?? 'all'}
                type="button"
                className={projectCategory === category ? 'active' : ''}
                aria-pressed={projectCategory === category}
                onClick={() => setProjectCategory(category)}
              >
                {projectCategory === category && (
                  <motion.span
                    layoutId="project-category-filter-pill"
                    className="filter-pill-bg"
                    transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
                <span className="filter-label">{category === null ? 'All projects' : category}</span>
              </button>
            ))}
          </div>}
          <motion.div
            className="project-record-grid"
            layout
            transition={{ layout: { duration: reduceMotion ? 0 : 0.28 } }}
          >
            {visibleProjects.map((project, i) => (
              <motion.article
                className="project-record-card"
                key={project.id}
                layout
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.28, delay: reduceMotion ? 0 : i * 0.04 }}
              >
                <span className="project-card-kicker">{project.category}</span>
                <h3>{project.title}</h3>
                <p>{project.description}</p>
                {project.technologies && <span className="project-record-tech">{project.technologies}</span>}
                {project.project_url && <a href={project.project_url} target="_blank" rel="noopener noreferrer">View project <ArrowRight size={14} /></a>}
              </motion.article>
            ))}
          </motion.div>
        </div>}
      </AnimatedSection>

      <AnimatedSection className="projects-section projects-categories">
        <div className="home-section-heading projects-section-heading">
          <SectionHeading eyebrow="PROJECT CATEGORIES" title="Many ways to explore an idea." />
          <p>Browse the areas where community ideas can take shape.</p>
        </div>
        <div className="project-category-grid">
          {projectCategories.map(({ title, description, icon }, i) => {
            const Icon = projectCategoryIcons[icon]
            return <motion.article className="project-category-card" key={title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ delay: i * .06, duration: .4 }}>
              <span className="project-card-index">{String(i + 1).padStart(2, '0')}</span>
              <Icon size={24} strokeWidth={1.5} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
            </motion.article>
          })}
        </div>
      </AnimatedSection>

      <AnimatedSection className="projects-community">
        <div className="projects-community-inner">
          <div className="home-section-heading projects-section-heading">
            <SectionHeading eyebrow="COMMUNITY BUILDS" script="ideas grow together." title="From first thought to first version." />
            <p>This space is ready to highlight collaborative projects, experiments, prototypes and student-led initiatives as they are shared.</p>
          </div>
          <div className="project-build-grid">
            {communityBuilds.map(({ title, description, icon }, i) => {
              const Icon = communityBuildIcons[icon]
              return <motion.article className="project-build-card" key={title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ delay: i * .06, duration: .4 }}>
                <span>{String(i + 1).padStart(2, '0')} / BUILD</span>
                <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{description}</p>
              </motion.article>
            })}
          </div>
        </div>
      </AnimatedSection>

      <AnimatedSection className="projects-submit-section" id="submit-a-project">
        <Blueprint className="projects-submit-blueprint">
          <InfinityArt compact />
          <div className="projects-submit-copy">
            <span className="eyebrow">SUBMIT YOUR PROJECT</span>
            <h2>HAVE SOMETHING IN THE WORKS?</h2>
            <p>Bring your ideas, prototypes and experiments to the INNOVANTA ecosystem.</p>
            <Link className="solid-button" to="/contact">Submit Your Project <ArrowRight size={16} aria-hidden="true" /></Link>
            <span className="project-submit-note">Share your project details through the Contact page.</span>
          </div>
        </Blueprint>
      </AnimatedSection>
    </div>
  </PageTitle>
}

const opportunityCategoryIcons = {
  internships: Briefcase,
  competitions: Trophy,
  workshops: GraduationCap,
  research: FlaskConical,
  entrepreneurship: Rocket,
  scholarships: Award,
}

const whyExploreIcons = {
  discover: Compass,
  skills: BookOpen,
  portfolio: Code2,
  connect: Users,
}

function opportunityStatusLabel(status: OpportunityStatus) {
  if (status === 'open') return 'Open'
  if (status === 'closed') return 'Closed'
  return 'Awaiting details'
}

function Opportunities() {
  const [opportunities, setOpportunities] = useState<Tables<'opportunities'>[] | null>(null)
  const [dataError, setDataError] = useState('')

  useEffect(() => {
    let active = true
    void fetchPublicOpportunities()
      .then((result) => { if (active && result) setOpportunities(result) })
      .catch((caught: unknown) => { if (active) setDataError(caught instanceof Error ? `Live opportunities could not be loaded. Showing the built-in listings instead. ${caught.message}` : 'Live opportunities could not be loaded. Showing the built-in listings instead.') })
    return () => { active = false }
  }, [])

  const opportunityListings = opportunities?.map((opportunity) => ({
    id: opportunity.id,
    title: opportunity.title,
    organization: opportunity.organization,
    category: opportunity.category,
    description: opportunity.description,
    eligibility: opportunity.eligibility,
    deadline: opportunity.deadline,
    applicationUrl: opportunity.application_url,
    status: opportunity.status,
  })) ?? featuredOpportunities

  return <PageTitle eyebrow="YOUR NEXT MOVE STARTS HERE." title="FIND YOUR SPACE TO GROW." intro="Discover opportunities to learn, collaborate, gain experience and turn your ambitions into action.">
    <div className="opportunities-page-content">
      {dataError && <p className="public-data-warning" role="status">{dataError}</p>}
      <AnimatedSection className="opportunities-section opportunities-category-section">
        <div className="home-section-heading opportunities-section-heading">
          <SectionHeading eyebrow="OPPORTUNITY CATEGORIES" title="Explore what’s possible." />
          <p>Find a direction that matches your curiosity, goals and next steps.</p>
        </div>
        <div className="opportunity-category-grid">
          {opportunityCategories.map(({ title, description, icon }, i) => {
            const Icon = opportunityCategoryIcons[icon]
            return <motion.article className="opportunity-category-card" key={title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ delay: i * .05, duration: .4 }}>
              <span className="opportunity-card-index">{String(i + 1).padStart(2, '0')}</span>
              <Icon size={24} strokeWidth={1.5} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
            </motion.article>
          })}
        </div>
      </AnimatedSection>

      <AnimatedSection className="opportunities-section opportunities-featured-section">
        <div className="home-section-heading opportunities-section-heading">
          <SectionHeading eyebrow="FEATURED OPPORTUNITIES" title="Your next step, when it’s ready." />
          <p>Listings are shared only when their details can be verified.</p>
        </div>
        {opportunities && opportunities.length === 0 ? (
          <div className="empty-state"><h2>No published opportunities yet.</h2><p>Verified opportunities will appear here when the details are ready.</p></div>
        ) : <div className="featured-opportunity-list">
          {opportunityListings.map((opportunity, i) => {
            const isOpen = opportunity.status === 'open'
            return <motion.article className="featured-opportunity-card" key={opportunity.id} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ delay: i * .06, duration: .4 }}>
              <div className="featured-opportunity-main">
                <span className={`opportunity-status opportunity-status-${opportunity.status}`}>
                  <span className="opportunity-status-dot" aria-hidden="true" />
                  {opportunityStatusLabel(opportunity.status)}
                </span>
                <span className="opportunity-card-kicker">{opportunity.category}</span>
                <h3>{opportunity.title}</h3>
                <p>{opportunity.description}</p>
                <dl className="opportunity-metadata">
                  <div><dt>Organization</dt><dd>{opportunity.organization}</dd></div>
                  <div><dt>Eligibility</dt><dd>{opportunity.eligibility}</dd></div>
                  <div><dt>Application deadline</dt><dd>{opportunity.deadline}</dd></div>
                </dl>
              </div>
              <div className="featured-opportunity-action">
                {isOpen && opportunity.applicationUrl
                  ? <a className="solid-button" href={opportunity.applicationUrl} target="_blank" rel="noopener noreferrer">Apply Now <ArrowRight size={15} aria-hidden="true" /></a>
                  : <button className="solid-button opportunity-apply-button" type="button" disabled>
                    {opportunity.status === 'closed' ? 'Applications Closed' : 'Apply Now'}
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>}
                <span>{opportunity.status === 'closed' ? 'This opportunity is no longer accepting applications.' : 'Application details will be added when verified.'}</span>
              </div>
            </motion.article>
          })}
        </div>}
      </AnimatedSection>

      <AnimatedSection className="opportunities-why-section">
        <div className="opportunities-why-inner">
          <div className="home-section-heading opportunities-section-heading">
            <SectionHeading eyebrow="WHY EXPLORE INNOVANTA?" title="Make room for what’s next." />
            <p>Opportunities can help you learn, create, and find people to move forward with.</p>
          </div>
          <div className="opportunity-benefit-grid">
            {whyExplore.map(({ title, description, icon }, i) => {
              const Icon = whyExploreIcons[icon]
              return <motion.article className="opportunity-benefit-card" key={title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ delay: i * .06, duration: .4 }}>
                <span>{String(i + 1).padStart(2, '0')}</span>
                <Icon size={23} strokeWidth={1.5} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{description}</p>
              </motion.article>
            })}
          </div>
        </div>
      </AnimatedSection>

      <AnimatedSection className="opportunities-submit-section">
        <Blueprint className="opportunities-submit-blueprint">
          <InfinityArt compact />
          <div className="opportunities-submit-copy">
            <span className="eyebrow">COMMUNITY CONTRIBUTION</span>
            <h2>KNOW AN OPPORTUNITY WORTH SHARING?</h2>
            <p>Help the community discover valuable opportunities.</p>
            <Link className="solid-button" to="/contact">Share an Opportunity <ArrowRight size={16} aria-hidden="true" /></Link>
            <span className="opportunity-submit-note">Share the details through the Contact page.</span>
          </div>
        </Blueprint>
      </AnimatedSection>

      <AnimatedSection className="opportunities-final-section">
        <Blueprint className="opportunities-final-blueprint">
          <InfinityArt compact />
          <div className="opportunities-final-copy">
            <span className="eyebrow">INNOVANTA / COMMUNITY</span>
            <h2>YOUR NEXT OPPORTUNITY COULD CHANGE EVERYTHING.</h2>
            <Link className="solid-button" to="/community">Join INNOVANTA <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </Blueprint>
      </AnimatedSection>
    </div>
  </PageTitle>
}

function Community() {
  const benefits = [
    { title: 'Real-world projects', description: 'Work on real-world projects.', icon: Rocket },
    { title: 'Passionate people', description: 'Collaborate with passionate people.', icon: Users },
    { title: 'Leadership', description: 'Explore leadership opportunities.', icon: Compass },
    { title: 'Events & workshops', description: 'Participate in events and workshops.', icon: CalendarDays },
    { title: 'Skills', description: 'Develop technical and professional skills.', icon: Code2 },
    { title: 'Connections', description: 'Build meaningful connections.', icon: Lightbulb },
  ]

  return <main className="community-page">
    <Blueprint className="community-hero">
      <InfinityArt compact />
      <motion.div className="community-hero-copy" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6, ease: 'easeOut' }}>
        <span className="eyebrow">MORE THAN A COMMUNITY.</span>
        <h1>FIND YOUR PEOPLE.<br /><em>BUILD YOUR FUTURE.</em></h1>
        <p>Join a growing ecosystem of curious minds, creators, researchers and innovators who believe in building something meaningful together.</p>
        <Link className="solid-button" to="#recruitment">Become a Member <ArrowRight size={16} aria-hidden="true" /></Link>
      </motion.div>
    </Blueprint>

    <AnimatedSection className="community-banner-section">
      <div className="community-enrollment-banner" aria-label="INNOVANTA community enrollment banner">
        <img className="community-banner-image" src="/assets/community-enrollment-banner.png" alt="INNOVANTA Community Enrollments Open Now. Be a part of INNOVANTA, a student-led innovation ecosystem of ideas, collaboration and real-world impact." />
        <Link className="community-banner-cta" to="#recruitment" aria-label="Join the Community and view recruitment details">Join the Community</Link>
      </div>
      <div className="community-banner-actions">
        <Link className="solid-button" to="#recruitment">Join Now <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
    </AnimatedSection>

    <AnimatedSection className="community-section community-departments">
      <div className="home-section-heading community-section-heading">
        <SectionHeading eyebrow="EXPLORE OUR DEPARTMENTS" title="Find where your curiosity can lead." />
        <p>Six connected paths to learn, contribute and help ideas move forward.</p>
      </div>
      <div className="community-department-grid">
        {pillars.map(({ icon: Icon, title, description }, i) => (
          <motion.article className="community-department-card" key={title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ delay: i * .05, duration: .4 }}>
            <span className="community-card-index">{String(i + 1).padStart(2, '0')}</span>
            <Icon size={24} strokeWidth={1.5} aria-hidden="true" />
            <h2>{title}</h2>
            <p>{description}</p>
          </motion.article>
        ))}
      </div>
    </AnimatedSection>

    <AnimatedSection className="community-why-section">
      <div className="community-why-inner">
        <div className="home-section-heading community-section-heading">
          <SectionHeading eyebrow="WHY JOIN INNOVANTA?" title="Grow by learning and building together." />
          <p>Bring your interests, meet collaborators and find new ways to contribute.</p>
        </div>
        <div className="community-benefit-grid">
          {benefits.map(({ title, description, icon: Icon }, i) => (
            <motion.article className="community-benefit-card" key={title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ delay: i * .05, duration: .4 }}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </AnimatedSection>

    <AnimatedSection className="community-recruitment-section" id="recruitment">
      <div className="community-recruitment-card">
        <div className="community-recruitment-copy">
          <span className="eyebrow">TEAM INNOVANTA / RECRUITMENT</span>
          <span className={`community-recruitment-status is-${recruitmentStatus.state}`}>
            <span aria-hidden="true" />
            {recruitmentStatus.state === 'open' ? 'Recruitment open' : recruitmentStatus.state === 'closed' ? 'Recruitment closed' : 'Status to be announced'}
          </span>
          <h2>YOUR PLACE IN INNOVANTA STARTS HERE.</h2>
          <p>We're looking for curious minds who want to contribute, collaborate and create impact.</p>
          {communitySignupUrl
            ? <SignupLink className="solid-button">Join the Team <ArrowRight size={16} aria-hidden="true" /></SignupLink>
            : <button className="solid-button" type="button" disabled>Join the Team <ArrowRight size={16} aria-hidden="true" /></button>}
          <span className="community-registration-note">
            {communitySignupUrl ? 'Opens the official recruitment registration form.' : 'Registration form details will be added when the official form is available.'}
          </span>
        </div>
        <div className="community-recruitment-mark" aria-hidden="true">
          <InfinityArt compact />
          <span>INNOVANTA<br />/ COMMUNITY</span>
        </div>
      </div>
    </AnimatedSection>

    <AnimatedSection className="community-culture-section">
      <div className="community-culture-copy">
        <SectionHeading eyebrow="COMMUNITY CULTURE" script="better, together." title="A culture of making and learning." />
        <p>Collaboration, creativity, experimentation and shared learning are part of how ideas find their next step.</p>
        <div className="community-culture-values">
          <article><span>01</span><div><h3>Collaboration</h3><p>Bring perspectives together.</p></div></article>
          <article><span>02</span><div><h3>Creativity</h3><p>Make room for new possibilities.</p></div></article>
          <article><span>03</span><div><h3>Experimentation</h3><p>Try, learn and refine.</p></div></article>
          <article><span>04</span><div><h3>Shared learning</h3><p>Grow by exchanging knowledge.</p></div></article>
        </div>
      </div>
      <div className="community-culture-visual" role="img" aria-label="Illustrative INNOVANTA visual placeholder; community photography will be added when available">
        <span className="community-culture-visual-kicker">INNOVANTA / COMMUNITY</span>
        <InfinityArt compact />
        <span className="community-culture-visual-mark">∞</span>
        <span className="community-culture-visual-caption">VISUAL PLACEHOLDER / PHOTOGRAPH PENDING</span>
      </div>
    </AnimatedSection>

    <AnimatedSection className="community-final-section">
      <Blueprint className="community-final-blueprint">
        <InfinityArt compact />
        <div className="community-final-copy">
          <span className="eyebrow">INNOVANTA / COMMUNITY</span>
          <h2>DON'T JUST WATCH IDEAS HAPPEN.<br /><em>BE PART OF THEM.</em></h2>
          <SignupLink className="solid-button">Join INNOVANTA <ArrowRight size={16} aria-hidden="true" /></SignupLink>
        </div>
      </Blueprint>
    </AnimatedSection>
  </main>
}

function Collaborate() {
  const formId = getFormspreeId(import.meta.env.VITE_FORMSPREE_ID)
  const reduceMotion = useReducedMotion()
  const { scrollY } = useScroll()
  const heroParallax = useTransform(scrollY, [0, 700], [0, 24], { clamp: true })
  const opportunities = [
    { title: 'Institutional Partnerships', description: 'Create space for students and institutions to share knowledge, learning and initiatives.', note: 'EDUCATION / RESEARCH' },
    { title: 'Corporate & Industry Collaborations', description: 'Bring industry perspectives into student-led exploration, practical learning and problem-solving.', note: 'INDUSTRY / PRACTICE' },
    { title: 'Event & Venue Partnerships', description: 'Work together on the spaces and experiences that bring people around ideas.', note: 'GATHER / HOST' },
    { title: 'Community & Knowledge Partnerships', description: 'Connect communities through shared expertise, conversations and learning.', note: 'COMMUNITY / KNOWLEDGE' },
    { title: 'Sponsorships & Brand Collaborations', description: 'Support relevant initiatives and build thoughtful connections with a young audience.', note: 'SUPPORT / VISIBILITY' },
    { title: 'Startup & Ecosystem Partnerships', description: 'Connect emerging ideas with the people and perspectives that can help them grow.', note: 'STARTUPS / ECOSYSTEM' },
  ]
  const reasons = [
    'Connect with emerging student talent.',
    'Support innovation and entrepreneurship.',
    'Build visibility among a young audience.',
    'Co-create meaningful events and initiatives.',
    'Participate in an active innovation ecosystem.',
  ]
  const process = ['CONNECT', 'DISCUSS', 'CREATE', 'GROW']

  return <main className="collaborate-page">
    <Blueprint className="collab-hero">
      <motion.div className="collab-hero-art" style={{ y: reduceMotion ? 0 : heroParallax }}><InfinityArt compact /></motion.div>
      <div className="collab-hero-inner">
        <div className="collab-hero-kicker"><span>INNOVANTA / 01</span><span>GOOD THINGS HAPPEN TOGETHER.</span></div>
        <div className="collab-hero-grid">
          <motion.h1 initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : .65, ease: 'easeOut' }}>
            LET&apos;S BUILD<br />SOMETHING<br /><em>THAT MATTERS.</em>
          </motion.h1>
          <motion.div className="collab-hero-aside" initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : .65, delay: reduceMotion ? 0 : .12, ease: 'easeOut' }}>
            <p>We believe meaningful innovation happens when different perspectives, people and possibilities come together.</p>
            <a className="collab-text-link" href="#enquiry">Start a Collaboration <ArrowRight size={16} aria-hidden="true" /></a>
            <span className="collab-hero-note">OPEN TO IDEAS / PEOPLE / POSSIBILITIES</span>
          </motion.div>
        </div>
        <div className="collab-hero-foot"><span>MANIFEST. BUILD. IMPACT.</span><span>01 — PARTNERSHIPS</span></div>
      </div>
    </Blueprint>

    <CollaborateSection className="collab-opportunities-section" id="opportunities">
      <div className="collab-section-aside">
        <span className="collab-section-number">01 / WHAT WE CAN DO TOGETHER</span>
        <h2>WAYS TO<br /><em>COLLABORATE.</em></h2>
        <p>Every strong partnership starts with a shared point of view.</p>
      </div>
      <div className="collab-opportunity-list">
        {opportunities.map(({ title, description, note }, i) => (
          <motion.article className="collab-opportunity" key={title} initial={reduceMotion ? false : { opacity: 0, x: 18 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: .2 }} transition={{ duration: reduceMotion ? 0 : .4, delay: reduceMotion ? 0 : i * .04 }}>
            <span className="collab-opportunity-index">{String(i + 1).padStart(2, '0')}</span>
            <div className="collab-opportunity-copy">
              <span className="collab-opportunity-note">{note}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
            <span className="collab-opportunity-rule" aria-hidden="true" />
          </motion.article>
        ))}
      </div>
    </CollaborateSection>

    <CollaborateSection className="collab-reasons-section">
      <div className="collab-reasons-heading">
        <span className="collab-section-number">02 / WHY INNOVANTA</span>
        <h2>GOOD WORK<br />GOES <em>FURTHER.</em></h2>
      </div>
      <ol className="collab-reasons-list">
        {reasons.map((reason, i) => <li key={reason}><span>{String(i + 1).padStart(2, '0')}</span><p>{reason}</p></li>)}
      </ol>
    </CollaborateSection>

    <CollaborateSection className="collab-process-section">
      <div className="collab-process-heading">
        <span className="collab-section-number">03 / A SHARED PROCESS</span>
        <h2>FROM FIRST HELLO<br />TO <em>WHAT&apos;S NEXT.</em></h2>
      </div>
      <ol className="collab-process-list">
        {process.map((step, i) => <li key={step}><span className="collab-process-index">0{i + 1}</span><span className="collab-process-dot" aria-hidden="true" /><h3>{step}</h3></li>)}
      </ol>
    </CollaborateSection>

    <CollaborateSection className="collab-enquiry-section" id="enquiry">
      <div className="collab-enquiry-intro">
        <span className="collab-section-number">04 / COLLABORATION ENQUIRY</span>
        <h2>Tell us what<br />you&apos;re <em>thinking.</em></h2>
        <p>Share a little about your organization and the possibility you have in mind.</p>
        <span className="collab-enquiry-aside">NO IDEA IS TOO EARLY FOR A CONVERSATION.</span>
      </div>
      <div className="collab-form-wrap">
        {formId
          ? <CollaborationSubmissionForm formId={formId} />
          : <div className="collab-form-unavailable" role="alert">
            <span className="collab-form-label">FORM / TEMPORARILY UNAVAILABLE</span>
            <p>The collaboration enquiry form is not configured at the moment. You can still reach us through the <Link to="/contact">Contact page</Link>.</p>
          </div>}
      </div>
    </CollaborateSection>

    <CollaborateSection className="collab-final-section">
      <div className="collab-final-rule" />
      <span className="collab-section-number">05 / YOUR MOVE</span>
      <h2>HAVE AN IDEA<br /><em>FOR US?</em></h2>
      <p>Let&apos;s make it happen.</p>
      <a className="collab-text-link" href="#enquiry">Start a Collaboration <ArrowRight size={16} aria-hidden="true" /></a>
    </CollaborateSection>
  </main>
}

type ContactFormFields = {
  [key: string]: string
  name: string
  email: string
  phone: string
  subject: string
  message: string
  _gotcha: string
}

type CollaborationFormFields = {
  [key: string]: string
  organization: string
  name: string
  email: string
  collaboration_type: string
  message: string
  _gotcha: string
}

type ArchiveState = 'idle' | 'pending' | 'saved' | 'failed'

function ArchiveNotice({ state, configured, error }: { state: ArchiveState; configured: boolean; error: string }) {
  if (!configured) {
    return <p className="submission-archive-status" role="status">Your enquiry was sent through Formspree. The admin inbox copy is unavailable until Supabase is configured.</p>
  }
  if (state === 'pending') {
    return <p className="submission-archive-status" role="status">Saving a copy to the INNOVANTA admin inbox…</p>
  }
  if (state === 'saved') {
    return <p className="submission-archive-status" role="status">A copy was also saved to the INNOVANTA admin inbox.</p>
  }
  if (state === 'failed') {
    return <p className="submission-archive-status submission-archive-error" role="alert">Formspree received your enquiry, but its admin inbox copy could not be saved: {error}</p>
  }
  return null
}

function getFormspreeId(value: string | undefined) {
  const configuredValue = value?.trim()
  if (!configuredValue) return undefined

  const match = configuredValue.match(/^(?:https:\/\/formspree\.io\/f\/)?([a-z0-9]+)\/?$/i)
  return match?.[1]
}

function CollaborationSubmissionForm({ formId }: { formId: string }) {
  const [state, handleSubmit, reset] = useForm<CollaborationFormFields>(formId)
  const [requestError, setRequestError] = useState('')
  const [archiveRequest, setArchiveRequest] = useState<Pick<TablesInsert<'collaboration_enquiries'>, 'organization' | 'name' | 'email' | 'collaboration_type' | 'message'> | null>(null)
  const [archiveState, setArchiveState] = useState<ArchiveState>('idle')
  const [archiveError, setArchiveError] = useState('')
  const hasFieldError = (field: keyof CollaborationFormFields) => Boolean(state.errors?.getFieldErrors(field).length)

  useEffect(() => {
    if (!state.succeeded || !archiveRequest || !isSupabaseConfigured()) return
    let active = true
    void createCollaborationEnquiry(archiveRequest)
      .then(() => { if (active) setArchiveState('saved') })
      .catch((caught: unknown) => {
        if (!active) return
        setArchiveError(caught instanceof Error ? caught.message : 'Unknown database error')
        setArchiveState('failed')
      })
    return () => { active = false }
  }, [archiveRequest, state.succeeded])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    setRequestError('')
    const formData = new FormData(event.currentTarget)
    if (formData.get('_gotcha')) {
      setArchiveRequest(null)
    } else {
      setArchiveRequest({
        organization: String(formData.get('organization') ?? '').trim(),
        name: String(formData.get('name') ?? '').trim(),
        email: String(formData.get('email') ?? '').trim(),
        collaboration_type: String(formData.get('collaboration_type') ?? ''),
        message: String(formData.get('message') ?? '').trim(),
      })
      setArchiveState('pending')
      setArchiveError('')
    }
    try {
      await handleSubmit(event)
    } catch (error) {
      console.error('Formspree collaboration submission failed:', error)
      setArchiveRequest(null)
      setArchiveState('idle')
      setRequestError('We couldn’t send your enquiry. Your entries are still here; please try again.')
    }
  }

  function sendAnotherEnquiry() {
    setArchiveRequest(null)
    setArchiveState('idle')
    setArchiveError('')
    reset()
  }

  if (state.succeeded) {
    return <div className="collab-form-success" role="status" aria-live="polite">
      <CheckCircle2 aria-hidden="true" />
      <span className="collab-form-label">ENQUIRY RECEIVED</span>
      <h3>Thank you for reaching out.</h3>
      <p>Your collaboration enquiry has been submitted to INNOVANTA.</p>
      <ArchiveNotice state={archiveState} configured={isSupabaseConfigured()} error={archiveError} />
      <button className="collab-text-link" type="button" onClick={sendAnotherEnquiry}>Send another enquiry <ArrowRight size={16} aria-hidden="true" /></button>
    </div>
  }

  return <form className="collab-form" onSubmit={submit} aria-busy={state.submitting}>
    <div className="collab-form-grid">
      <div className="collab-field">
        <label htmlFor="collab-organization">Organization / Brand Name</label>
        <input id="collab-organization" name="organization" type="text" autoComplete="organization" placeholder="Organization or brand" required aria-invalid={hasFieldError('organization')} aria-describedby={hasFieldError('organization') ? 'collab-organization-error' : undefined} />
        <ValidationError id="collab-organization-error" className="collab-field-error" aria-live="polite" prefix="Organization:" field="organization" errors={state.errors} />
      </div>
      <div className="collab-field">
        <label htmlFor="collab-contact-person">Contact Person</label>
        <input id="collab-contact-person" name="name" type="text" autoComplete="name" placeholder="Your name" required aria-invalid={hasFieldError('name')} aria-describedby={hasFieldError('name') ? 'collab-contact-person-error' : undefined} />
        <ValidationError id="collab-contact-person-error" className="collab-field-error" aria-live="polite" prefix="Contact person:" field="name" errors={state.errors} />
      </div>
      <div className="collab-field">
        <label htmlFor="collab-work-email">Work Email</label>
        <input id="collab-work-email" name="email" type="email" autoComplete="email" placeholder="name@organization.com" required aria-invalid={hasFieldError('email')} aria-describedby={hasFieldError('email') ? 'collab-work-email-error' : undefined} />
        <ValidationError id="collab-work-email-error" className="collab-field-error" aria-live="polite" prefix="Work email:" field="email" errors={state.errors} />
      </div>
      <div className="collab-field">
        <label htmlFor="collab-type">Collaboration Type</label>
        <select id="collab-type" name="collaboration_type" defaultValue="" required aria-invalid={hasFieldError('collaboration_type')} aria-describedby={hasFieldError('collaboration_type') ? 'collab-type-error' : undefined}>
          <option value="" disabled>Select a collaboration type</option>
          <option>Institutional Partnerships</option>
          <option>Corporate &amp; Industry Collaborations</option>
          <option>Event &amp; Venue Partnerships</option>
          <option>Community &amp; Knowledge Partnerships</option>
          <option>Sponsorships &amp; Brand Collaborations</option>
          <option>Startup &amp; Ecosystem Partnerships</option>
          <option>Other</option>
        </select>
        <ValidationError id="collab-type-error" className="collab-field-error" aria-live="polite" prefix="Collaboration type:" field="collaboration_type" errors={state.errors} />
      </div>
      <div className="collab-field collab-field-message">
        <label htmlFor="collab-message">Message</label>
        <textarea id="collab-message" name="message" rows={5} placeholder="Tell us what you have in mind." required aria-invalid={hasFieldError('message')} aria-describedby={hasFieldError('message') ? 'collab-message-error' : undefined} />
        <ValidationError id="collab-message-error" className="collab-field-error" aria-live="polite" prefix="Message:" field="message" errors={state.errors} />
      </div>
    </div>
    <label className="contact-form-honeypot" aria-hidden="true">
      Leave this field empty
      <input name="_gotcha" type="text" tabIndex={-1} autoComplete="off" />
    </label>
    {state.errors?.getFormErrors().length ? <div className="collab-submit-error" role="alert">
      <ValidationError prefix="We couldn’t submit your enquiry:" errors={state.errors} />
    </div> : null}
    {requestError && <p className="collab-submit-error" role="alert">{requestError}</p>}
    <div className="collab-form-submit">
      <p>We&apos;ll review your note and take it from there. Your enquiry is sent through Formspree and, when Supabase is configured, a copy is saved in our admin inbox.</p>
      <button className="collab-submit-button" type="submit" disabled={state.submitting}>
        {state.submitting ? <>Sending enquiry <span className="form-spinner" aria-hidden="true" /></> : <>Submit Enquiry <ArrowRight size={16} aria-hidden="true" /></>}
      </button>
    </div>
  </form>
}

function ContactFormPage() {
  const formId = getFormspreeId(import.meta.env.VITE_FORMSPREE_ID)

  return <PageTitle eyebrow="CONTACT" title="LET’S BUILD THE CONVERSATION." intro="Send an enquiry or connect with INNOVANTA on official channels.">
    {formId
      ? <ContactSubmissionForm formId={formId} />
      : <div className="form-unavailable" role="alert">The contact form configuration is invalid. Set VITE_FORMSPREE_ID to a Formspree form ID or endpoint URL.</div>}
  </PageTitle>
}

function ContactSubmissionForm({ formId }: { formId: string }) {
  const [state, handleSubmit, reset] = useForm<ContactFormFields>(formId)
  const [requestError, setRequestError] = useState('')
  const [archiveRequest, setArchiveRequest] = useState<Pick<TablesInsert<'contact_enquiries'>, 'name' | 'email' | 'phone' | 'subject' | 'message'> | null>(null)
  const [archiveState, setArchiveState] = useState<ArchiveState>('idle')
  const [archiveError, setArchiveError] = useState('')
  const hasFieldError = (field: keyof ContactFormFields) => Boolean(state.errors?.getFieldErrors(field).length)

  useEffect(() => {
    if (!state.succeeded || !archiveRequest || !isSupabaseConfigured()) return
    let active = true
    void createContactEnquiry(archiveRequest)
      .then(() => { if (active) setArchiveState('saved') })
      .catch((caught: unknown) => {
        if (!active) return
        setArchiveError(caught instanceof Error ? caught.message : 'Unknown database error')
        setArchiveState('failed')
      })
    return () => { active = false }
  }, [archiveRequest, state.succeeded])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    setRequestError('')
    const formData = new FormData(event.currentTarget)
    if (formData.get('_gotcha')) {
      setArchiveRequest(null)
    } else {
      setArchiveRequest({
        name: String(formData.get('name') ?? '').trim(),
        email: String(formData.get('email') ?? '').trim(),
        phone: String(formData.get('phone') ?? '').trim() || null,
        subject: String(formData.get('subject') ?? ''),
        message: String(formData.get('message') ?? '').trim(),
      })
      setArchiveState('pending')
      setArchiveError('')
    }
    try {
      await handleSubmit(event)
    } catch (error) {
      console.error('Formspree contact submission failed:', error)
      setArchiveRequest(null)
      setArchiveState('idle')
      reset()
      setRequestError('We couldn’t send your message. Your entries are still here; please try again.')
    }
  }

  if (state.succeeded) {
    return <div className="success-message" role="status" aria-live="polite">
      <CheckCircle2 aria-hidden="true" />
      <h2>Message sent</h2>
      <p>Thank you for contacting INNOVANTA. Your message has been received.</p>
      <ArchiveNotice state={archiveState} configured={isSupabaseConfigured()} error={archiveError} />
      <button className="outline-button" type="button" onClick={() => { setArchiveRequest(null); setArchiveState('idle'); setArchiveError(''); reset() }}>Send another response</button>
    </div>
  }

  return <form className="contact-form contact-form-live" onSubmit={submit} aria-busy={state.submitting}>
    <div className="contact-field">
      <label htmlFor="contact-name">Name</label>
      <input id="contact-name" name="name" type="text" autoComplete="name" placeholder="Your name" required aria-invalid={hasFieldError('name')} aria-describedby={hasFieldError('name') ? 'contact-name-error' : undefined} />
      <ValidationError id="contact-name-error" className="field-error" aria-live="polite" prefix="Name:" field="name" errors={state.errors} />
    </div>
    <div className="contact-field">
      <label htmlFor="contact-email">Official email</label>
      <input id="contact-email" name="email" type="email" autoComplete="email" placeholder="name@organization.com" required aria-invalid={hasFieldError('email')} aria-describedby={hasFieldError('email') ? 'contact-email-error' : undefined} />
      <ValidationError id="contact-email-error" className="field-error" aria-live="polite" prefix="Email:" field="email" errors={state.errors} />
    </div>
    <div className="contact-field">
      <label htmlFor="contact-phone">Contact number</label>
      <input id="contact-phone" name="phone" type="tel" autoComplete="tel" placeholder="+91 00000 00000" aria-invalid={hasFieldError('phone')} aria-describedby={hasFieldError('phone') ? 'contact-phone-error' : undefined} />
      <ValidationError id="contact-phone-error" className="field-error" aria-live="polite" prefix="Contact number:" field="phone" errors={state.errors} />
    </div>
    <div className="contact-field">
      <label htmlFor="contact-subject">Enquiry type</label>
      <select id="contact-subject" name="subject" defaultValue="General enquiry" required aria-invalid={hasFieldError('subject')} aria-describedby={hasFieldError('subject') ? 'contact-subject-error' : undefined}>
        <option value="General enquiry">General enquiry</option>
        <option value="Collaboration">Collaboration</option>
      </select>
      <ValidationError id="contact-subject-error" className="field-error" aria-live="polite" prefix="Subject:" field="subject" errors={state.errors} />
    </div>
    <div className="contact-field full">
      <label htmlFor="contact-message">Proposal description</label>
      <textarea id="contact-message" name="message" rows={5} placeholder="Tell us what you would like to build together." required aria-invalid={hasFieldError('message')} aria-describedby={hasFieldError('message') ? 'contact-message-error' : undefined} />
      <ValidationError id="contact-message-error" className="field-error" aria-live="polite" prefix="Message:" field="message" errors={state.errors} />
    </div>

    <label className="contact-form-honeypot" aria-hidden="true">
      Leave this field empty
      <input name="_gotcha" type="text" tabIndex={-1} autoComplete="off" />
    </label>

    {state.errors?.getFormErrors().length ? <div className="contact-submit-error" role="alert">
      <ValidationError prefix="We couldn’t submit your message:" errors={state.errors} />
    </div> : null}
    {requestError && <p className="contact-submit-error" role="alert">{requestError}</p>}

    <p className="submission-privacy-note">Your enquiry is sent through Formspree and, when Supabase is configured, a copy is saved in our admin inbox. Please do not include sensitive personal information.</p>
    <button className="solid-button full" type="submit" disabled={state.submitting}>
      {state.submitting ? <>Sending… <span className="form-spinner" aria-hidden="true" /></> : <>Send enquiry <ArrowRight size={16} aria-hidden="true" /></>}
    </button>
  </form>
}

function Footer() {
  return <footer className="site-footer">
    <div className="footer-content">
      <section className="footer-brand">
        <Link to="/" aria-label="INNOVANTA home"><img src="/assets/innovanta-logo.png" alt="INNOVANTA" /></Link>
        <p className="footer-tagline">MANIFEST. BUILD. IMPACT.</p>
        <p className="footer-description">INNOVANTA is a student-led innovation ecosystem empowering curious minds to explore technology, build meaningful projects, collaborate, and turn ideas into real-world impact.</p>
      </section>
      <nav className="footer-navigation" aria-label="Footer navigation">
        <h2 className="footer-heading">Quick links</h2>
        <div className="footer-link-list">
          <Link to="/">Home</Link>
          <Link to="/about">About Us</Link>
          <Link to="/events">Events</Link>
          <Link to="/projects">Projects</Link>
          <Link to="/opportunities">Opportunities</Link>
          <Link to="/community">Join the Community</Link>
          <Link to="/collaborate">Collaborate With Us</Link>
          <Link to="/contact">Contact</Link>
        </div>
      </nav>
      <section className="footer-contact">
        <h2 className="footer-heading">Contact us</h2>
        <a className="footer-contact-link" href="tel:+919226084811"><Phone size={16} aria-hidden="true" /><span>+91 9226084811</span></a>
        <a className="footer-contact-link" href="mailto:hr.innovantaofficial@gmail.com"><Mail size={16} aria-hidden="true" /><span>hr.innovantaofficial@gmail.com</span></a>
      </section>
      <section className="footer-connect">
        <h2 className="footer-heading">Connect with us</h2>
        <div className="footer-social-links">
          <a href="https://www.instagram.com/innovanta.official/" target="_blank" rel="noopener noreferrer" aria-label="INNOVANTA on Instagram"><Camera size={19} aria-hidden="true" /></a>
          <a href="https://www.linkedin.com/in/innovanta-student-innovation-ecosystem-2b0417435/" target="_blank" rel="noopener noreferrer" aria-label="INNOVANTA on LinkedIn"><span className="linkedin-mark" aria-hidden="true">in</span></a>
        </div>
      </section>
    </div>
    <div className="footer-bottom">
      <p>© 2026 INNOVANTA. All Rights Reserved.</p>
      <p className="footer-bottom-tagline">MANIFEST. BUILD. IMPACT.</p>
      <p className="footer-purpose">Built with purpose.</p>
    </div>
  </footer>
}

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
    if (target) target.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

function App() {
  return <BrowserRouter>
    <AuthProvider>
      <ScrollToTop />
      <Navbar />
      <AnimatePresence mode="wait"><Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/events" element={<Events />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/opportunities" element={<Opportunities />} />
        <Route path="/community" element={<Community />} />
        <Route path="/collaborate" element={<Collaborate />} />
        <Route path="/contact" element={<ContactFormPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/admin/*" element={<ProtectedRoute requireAdmin><AdminDashboard /></ProtectedRoute>} />
      </Routes></AnimatePresence>
      <Footer />
    </AuthProvider>
  </BrowserRouter>
}

export default App
