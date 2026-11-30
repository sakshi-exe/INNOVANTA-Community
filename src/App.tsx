import { useEffect, useState } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight, CalendarDays, Camera, Cpu, FlaskConical, GraduationCap,
  Moon, Sun, Menu, X, Rocket, Users, Briefcase,
  MapPin, CheckCircle2, Phone, Mail
} from 'lucide-react'
import './App.css'

const nav = [
  ['Home', '/'], ['About', '/about'], ['Events', '/events'], ['Projects', '/projects'],
  ['Opportunities', '/opportunities'], ['Community', '/community'],
]

function Logo() {
  return <Link className="logo" to="/" aria-label="INNOVANTA home">
    <img src="/assets/innovanta-symbol.png" alt="" />
  </Link>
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
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('innovanta-theme', dark ? 'dark' : 'light')
  }, [dark])
  return (
    <header className="navbar">
      <Logo />
      <nav className={open ? 'nav-links open' : 'nav-links'} aria-label="Main navigation">
        {nav.map(([label, to]) => <NavLink key={to} to={to} onClick={() => setOpen(false)}>{label}</NavLink>)}
      </nav>
      <div className="nav-actions">
        <button className="icon-button theme-toggle" onClick={() => setDark(v => !v)} aria-label="Toggle theme">
          {dark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        <Link className="text-button" to="/community">Log in</Link>
        <Link className="outline-button" to="/community">Sign up</Link>
        <button className="icon-button menu-button" onClick={() => setOpen(v => !v)} aria-label="Toggle menu">
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  )
}

const pillars = [
  [Cpu, 'Technology & AI'], [Rocket, 'Innovation & Projects'], [FlaskConical, 'Research & Knowledge'],
  [Briefcase, 'Entrepreneurship'], [Users, 'Events & Community'], [GraduationCap, 'Partnerships & Outreach'],
]

function SectionHeading({ eyebrow, title, script }: { eyebrow: string; title: string; script?: string }) {
  return <div className="section-heading">
    {script && <span className="script">{script}</span>}
    <span className="eyebrow">{eyebrow}</span>
    <h2>{title}</h2>
  </div>
}

function Home() {
  return <>
    <Blueprint className="hero">
      <InfinityArt />
      <motion.div className="hero-copy" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8 }}>
        <img className="hero-official-logo" src="/assets/innovanta-logo.png" alt="INNOVANTA — Manifest. Build. Impact." />
        <span className="eyebrow">AN OPEN INNOVATION ECOSYSTEM</span>
        <h1>IDEAS INTO ACTION.<br /><em>INNOVATION</em> INTO IMPACT.</h1>
        <p>A space where curious minds collaborate, experiment, build meaningful projects, explore opportunities, and create what comes next.</p>
        <div className="hero-actions">
          <Link className="solid-button" to="/community">Join the Community <ArrowRight size={16} /></Link>
          <Link className="text-link" to="/about">Explore INNOVANTA <ArrowRight size={15} /></Link>
        </div>
        <div className="manifest">MANIFEST. <b>BUILD.</b> IMPACT.</div>
      </motion.div>
    </Blueprint>

    <main>
      <section className="intro section">
        <SectionHeading eyebrow="ABOUT INNOVANTA" script="An ecosystem for the curious." title="Where vision meets execution." />
        <p className="intro-text">INNOVANTA is a student-led innovation ecosystem for technology enthusiasts, researchers, builders, entrepreneurs, and creative minds. We turn shared curiosity into real-world experiences.</p>
      </section>

      <section className="section">
        <SectionHeading eyebrow="THE SIX PILLARS" title="Built around every way ideas grow." />
        <div className="pillar-grid">
          {pillars.map(([Icon, title], i) => {
            const IconComponent = Icon as typeof Cpu
            return <motion.article className="pillar-card" key={title as string} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * .06 }}>
              <span className="card-index">0{i + 1}</span>
              <IconComponent size={24} strokeWidth={1.5} />
              <h3>{title as string}</h3>
              <ArrowRight className="card-arrow" size={18} />
            </motion.article>
          })}
        </div>
      </section>

      <section className="section feature-section">
        <div>
          <SectionHeading eyebrow="WHAT WE DO" title="Make ideas impossible to ignore." />
          <div className="activity-list">
            {['Build projects', 'Conduct research', 'Host events', 'Develop communities', 'Connect innovators', 'Create opportunities'].map((item, i) =>
              <div key={item}><span>0{i + 1}</span>{item}<ArrowRight size={15} /></div>)}
          </div>
        </div>
        <div className="orbital-card">
          <InfinityArt compact />
          <div className="orbital-label">IDEA / EXPERIMENT / IMPACT</div>
        </div>
      </section>

      <section className="section">
        <SectionHeading eyebrow="FEATURED EVENTS" script="moments & memories" title="Gather. Exchange. Build." />
        <div className="event-preview">
          <article className="poster-card brew"><span>an innovanta gathering</span><h3>BREW <b>&</b> BUILD</h3><small>18.10.26</small></article>
          <div className="event-detail">
            <span className="status open">OPEN</span>
            <span className="eyebrow">UPCOMING GATHERING</span>
            <h3>Brew &amp; Build</h3>
            <p>An evening of bold ideas, real-world experiences, and conversations around building what comes next.</p>
            <div className="detail-row"><CalendarDays size={17} /> Date to be announced</div>
            <div className="detail-row"><MapPin size={17} /> Venue to be announced</div>
            <Link className="outline-button" to="/events">Explore events <ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>

      <section className="join-banner">
        <Blueprint>
          <InfinityArt compact />
          <div>
            <span className="eyebrow">JOIN THE MOVEMENT</span>
            <h2>YOUR IDEAS DESERVE<br />A PLATFORM.</h2>
            <Link className="solid-button" to="/community">Join INNOVANTA <ArrowRight size={16} /></Link>
          </div>
        </Blueprint>
      </section>
    </main>
  </>
}

const eventList = [
  { name: 'Brew & Build', date: 'Date to be announced', venue: 'Venue to be announced', status: 'OPEN', category: 'Community' },
  { name: 'Innovation Showcase', date: 'Date to be announced', venue: 'Venue to be announced', status: 'COMING SOON', category: 'Showcase' },
]

function Events() {
  const [filter, setFilter] = useState('All')
  const filtered = filter === 'All' ? eventList : eventList.filter(e => e.category === filter)
  return <PageTitle eyebrow="INNOVANTA / EVENTS" script="moments & memories" title="GATHERINGS THAT MOVE IDEAS FORWARD." intro="Events for exchange, experimentation, collaboration, and memorable community experiences." >
    <div className="filter-row">
      {['All', 'Community', 'Showcase'].map(f => <button className={filter === f ? 'active' : ''} onClick={() => setFilter(f)} key={f}>{f}</button>)}
    </div>
    <div className="event-list">
      {filtered.map((event, i) => <motion.article className="event-row" key={event.name} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * .08 }}>
        <div className={`poster-card small poster-${i}`}><Camera size={28} /><span>{event.name}</span></div>
        <div className="event-row-info"><span className={`status ${event.status === 'OPEN' ? 'open' : 'soon'}`}>{event.status}</span><h2>{event.name}</h2><p><CalendarDays size={16} /> {event.date}</p><p><MapPin size={16} /> {event.venue}</p></div>
        <button className="outline-button" disabled={event.status !== 'OPEN'}>{event.status === 'OPEN' ? 'Register' : 'Details coming soon'}</button>
      </motion.article>)}
    </div>
  </PageTitle>
}

function PageTitle({ eyebrow, script, title, intro, children }: { eyebrow: string; script?: string; title: string; intro: string; children?: React.ReactNode }) {
  return <Blueprint className="page-title"><div className="page-title-inner">
    <span className="eyebrow">{eyebrow}</span>{script && <span className="script">{script}</span>}
    <h1>{title}</h1><p>{intro}</p>
  </div>{children && <div className="page-content">{children}</div>}</Blueprint>
}

function About() {
  return <PageTitle eyebrow="ABOUT INNOVANTA" script="Our story" title="A COMMUNITY BUILT TO CREATE." intro="INNOVANTA brings together people who believe meaningful progress starts with curiosity, collaboration, and action.">
    <div className="about-grid">
      <article><span>01</span><h2>Manifest</h2><p>Imagine possibilities. Give shape to ambitious ideas and make room for experimentation.</p></article>
      <article><span>02</span><h2>Build</h2><p>Turn ideas into action through projects, research, events, and interdisciplinary collaboration.</p></article>
      <article><span>03</span><h2>Impact</h2><p>Create meaningful change in communities, institutions, and the wider innovation ecosystem.</p></article>
    </div>
  </PageTitle>
}

function Projects() {
  const [filter, setFilter] = useState('All')
  const statuses = ['All', 'In progress', 'Prototype']
  return <PageTitle eyebrow="PROJECTS / INNOVATIONS" title="FROM QUESTION TO WORKING POSSIBILITY." intro="Explore community projects, prototypes, and collaborative experiments.">
    <div className="filter-row">{statuses.map(s => <button className={filter === s ? 'active' : ''} onClick={() => setFilter(s)} key={s}>{s}</button>)}</div>
    <div className="empty-state"><FlaskConical /><h2>Project showcase coming soon</h2><p>Verified project details are not yet available. Community submissions and case studies can be featured here.</p></div>
  </PageTitle>
}

function Opportunities() {
  const [filter, setFilter] = useState('All')
  return <PageTitle eyebrow="OPPORTUNITIES" title="MAKE YOUR NEXT STEP MEAN SOMETHING." intro="Discover research, collaboration, mentorship, workshops, and verified external opportunities.">
    <div className="filter-row">{['All', 'Research', 'Collaboration', 'Workshop', 'Mentorship'].map(s => <button className={filter === s ? 'active' : ''} onClick={() => setFilter(s)} key={s}>{s}</button>)}</div>
    <div className="empty-state"><Briefcase /><h2>No opportunities in this view</h2><p>Choose another category or check back when new verified opportunities are announced.</p></div>
  </PageTitle>
}

function Community() {
  return <PageTitle eyebrow="COMMUNITY / JOIN US" script="There is a place for you here." title="BRING YOUR CURIOSITY. BUILD WITH OTHERS." intro="Join the wider ecosystem or explore team roles across INNOVANTA.">
    <section className="benefit-grid">
      {['Work on real projects', 'Collaborate across disciplines', 'Join events and workshops', 'Meet mentors and professionals', 'Explore entrepreneurship', 'Develop leadership skills'].map((b, i) => <article key={b}><span>0{i + 1}</span><h3>{b}</h3></article>)}
    </section>
    <h2 className="recruit-title">Team recruitment</h2>
    <div className="empty-state"><Users /><h2>Recruitment details coming soon</h2><p>Open positions and application deadlines will appear here once they are verified.</p></div>
  </PageTitle>
}

function FormPage({ type }: { type: 'collaboration' | 'contact' }) {
  const [sent, setSent] = useState(false)
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSent(true)
  }
  return <PageTitle eyebrow={type === 'collaboration' ? 'COLLABORATE' : 'CONTACT'} title={type === 'collaboration' ? 'START SOMETHING THAT MATTERS.' : 'LET’S BUILD THE CONVERSATION.'} intro={type === 'collaboration' ? 'Partner with INNOVANTA through institutions, sponsorships, venues, mentorship, or joint innovation.' : 'Send an enquiry or connect with INNOVANTA on official channels.'}>
    {sent ? <div className="success-message"><CheckCircle2 /><h2>Enquiry prepared</h2><p>This demo form is ready for backend delivery. No data has been transmitted.</p><button className="outline-button" onClick={() => setSent(false)}>Send another response</button></div> :
      <form className="contact-form" onSubmit={submit}>
        <label>Name<input required name="name" placeholder="Your name" /></label>
        {type === 'collaboration' && <><label>Organization<input required name="organization" placeholder="Organization" /></label><label>Designation<input name="designation" placeholder="Your role" /></label></>}
        <label>Official email<input required type="email" name="email" placeholder="name@organization.com" /></label>
        <label>Contact number<input name="phone" type="tel" placeholder="+91 00000 00000" /></label>
        {type === 'collaboration' ? <label>Collaboration type<select name="type"><option>Institutional partnership</option><option>Event sponsorship</option><option>Venue partnership</option><option>Mentorship</option><option>Joint innovation project</option></select></label> : <label>Enquiry type<select><option>General enquiry</option><option>Collaboration</option></select></label>}
        <label className="full">Proposal description<textarea required name="message" rows={5} placeholder="Tell us what you would like to build together." /></label>
        <button className="solid-button full" type="submit">{type === 'collaboration' ? 'Start a collaboration' : 'Send enquiry'} <ArrowRight size={16} /></button>
      </form>}
  </PageTitle>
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
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function App() {
  return <BrowserRouter>
    <ScrollToTop />
    <Navbar />
    <AnimatePresence mode="wait"><Routes>
      <Route path="/" element={<Home />} />
      <Route path="/about" element={<About />} />
      <Route path="/events" element={<Events />} />
      <Route path="/projects" element={<Projects />} />
      <Route path="/opportunities" element={<Opportunities />} />
      <Route path="/community" element={<Community />} />
      <Route path="/collaborate" element={<FormPage type="collaboration" />} />
      <Route path="/contact" element={<FormPage type="contact" />} />
    </Routes></AnimatePresence>
    <Footer />
  </BrowserRouter>
}

export default App
