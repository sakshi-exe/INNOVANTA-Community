import { useEffect, useState } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight, CalendarDays, Camera, Cpu, FlaskConical, GraduationCap,
  Moon, Sun, Menu, X, Rocket, Users, Briefcase,
  MapPin, CheckCircle2, Phone, Mail
} from 'lucide-react'
import heroArt from './assets/hero.png'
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
  {
    icon: Cpu,
    title: 'Technology & AI',
    description: 'Explore software, emerging technologies and AI through practical learning and thoughtful experimentation.',
  },
  {
    icon: Rocket,
    title: 'Innovation & Projects',
    description: 'Shape questions into prototypes and projects, working across disciplines from early idea to iteration.',
  },
  {
    icon: FlaskConical,
    title: 'Research & Knowledge',
    description: 'Build a habit of inquiry by exploring research, sharing what is learned and connecting knowledge to practical challenges.',
  },
  {
    icon: Briefcase,
    title: 'Entrepreneurship & Startups',
    description: 'Explore how ideas can become sustainable ventures through problem discovery, business thinking and responsible experimentation.',
  },
  {
    icon: Users,
    title: 'Events & Community',
    description: 'Create spaces for people to exchange perspectives, learn together and take part in INNOVANTA initiatives.',
  },
  {
    icon: GraduationCap,
    title: 'Partnerships & Outreach',
    description: 'Connect student talent with organizations, communities and opportunities to collaborate on meaningful work.',
  },
]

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
      date: '17 October 2026',
      dateTime: '2026-10-17',
      title: 'GARBOTSAV 2026',
      description: 'GARBOTSAV 2026 is recorded as a community milestone in INNOVANTA’s journey.',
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
      <motion.div className="hero-copy" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8 }}>
        <img className="hero-official-logo" src="/assets/innovanta-logo.png" alt="INNOVANTA — Manifest. Build. Impact." />
        <span className="eyebrow">AN OPEN INNOVATION ECOSYSTEM.</span>
        <h1>IDEAS INTO ACTION.<br /><em>INNOVATION</em> INTO IMPACT.</h1>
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
  const leadership = [
    { name: 'THE COUNCIL', title: 'Executive Leadership', description: 'Executive leadership for the INNOVANTA ecosystem.' },
    { name: 'THE CORE', title: 'Core Execution Team', description: 'The core team for execution across INNOVANTA.' },
    { name: 'THE COMMUNITY', title: 'General Members', description: 'General members of the INNOVANTA community.' },
  ]

  return <main className="about-page">
    <Blueprint className="about-hero">
      <InfinityArt compact />
      <div className="about-hero-copy">
        <span className="eyebrow">ABOUT INNOVANTA / OUR STORY</span>
        <h1>BUILT ON IDEAS.<br /><em>DRIVEN BY POSSIBILITY.</em></h1>
        <p>A student-led innovation ecosystem created to help curiosity find direction, people find collaborators and ideas find room to grow.</p>
        <Link className="text-link" to="#our-story">Discover our story <ArrowRight size={15} /></Link>
      </div>
    </Blueprint>

    <AnimatedSection className="section about-story" id="our-story">
      <div className="about-story-heading">
        <SectionHeading eyebrow="OUR STORY" script="A vision with room to grow." title="It began with possibility." />
        <span className="about-story-date">14 SEPTEMBER<br />2026</span>
      </div>
      <div className="about-story-copy">
        <p>INNOVANTA was founded on 14 September 2026 by Sakshi Rakhade, with the vision of creating a student-led innovation ecosystem where students can explore interests, develop practical skills, collaborate, build projects and connect with opportunities.</p>
        <Link className="text-link" to="/community">Find your place in the community <ArrowRight size={15} /></Link>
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
          <p>INNOVANTA began with Sakshi’s vision for a student-led space where curiosity could lead to practical skills, collaborative projects and meaningful opportunities. The ecosystem is being built around that founding idea.</p>
        </div>
      </div>
    </AnimatedSection>

    <AnimatedSection className="section about-mission-vision">
      <article className="about-purpose-card">
        <span className="about-section-index">01 / OUR MISSION</span>
        <h2>Make room to learn, innovate and build.</h2>
        <p>To empower students with opportunities, resources and a collaborative environment where they can learn, innovate, build projects, explore entrepreneurship and create meaningful real-world impact.</p>
      </article>
      <article className="about-purpose-card about-vision-card">
        <span className="about-section-index">02 / OUR VISION</span>
        <h2>Connect talent with possibility.</h2>
        <p>To build a collaborative student-led innovation ecosystem that connects talent, ideas, technology and opportunities, enabling students to become creators, problem-solvers and future leaders.</p>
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
  </main>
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
  const benefits = [
    'Develop leadership and management skills.',
    'Work on exciting projects and events.',
    'Enhance your technical and creative abilities.',
    'Build connections and collaborate with like-minded people.',
    'Gain real-world experience and grow together.',
  ]

  return <main className="community-page">
    <section className="community-enrollment-banner" aria-label="INNOVANTA community enrollments">
      <img className="community-banner-image" src="/assets/community-enrollment-banner.png" alt="INNOVANTA Community Enrollments Open Now. Be a part of INNOVANTA, a student-led innovation ecosystem of ideas, collaboration and real-world impact." />
      <SignupLink className="community-banner-cta">Join the Community</SignupLink>
      <div className="community-mobile-banner">
        <span className="eyebrow">INNOVANTA / COMMUNITY</span>
        <h1>Community Enrollments <em>Open Now</em></h1>
        <p>Be a part of INNOVANTA — a student-led innovation ecosystem of ideas, collaboration and real-world impact.</p>
        <SignupLink className="solid-button">Join the Community <ArrowRight size={16} /></SignupLink>
      </div>
    </section>

    <section className="section community-page-intro">
      <span className="eyebrow">TEAM MEMBERS &amp; ASSOCIATES</span>
      <h1>JOIN THE INNOVANTA FAMILY!</h1>
      <p>Have you ever wanted to be part of something where ideas turn into reality, skills grow, and opportunities open new doors?</p>
      <p>INNOVANTA is inviting enthusiastic and passionate students to join our community as <strong>TEAM MEMBERS &amp; ASSOCIATES!</strong></p>
    </section>

    <section className="section community-benefits-section">
      <SectionHeading eyebrow="YOUR NEXT STEP" title="What’s in it for you?" />
      <div className="benefit-grid community-benefits">
        {benefits.map((benefit, i) => <article key={benefit}><span>0{i + 1}</span><h3>{benefit}</h3></article>)}
      </div>
      <p className="community-audience">Whether you’re a creative thinker, tech enthusiast, organiser, or someone eager to learn, there’s a place for you at INNOVANTA!</p>
    </section>

    <section className="section community-join-section">
      <Blueprint className="community-cta">
        <div>
          <span className="eyebrow">TEAM INNOVANTA</span>
          <h2>Don’t just be a part of the crowd.<br /><em>Be a part of the change.</em></h2>
          <SignupLink className="solid-button">Register to join <ArrowRight size={16} /></SignupLink>
          <p>Join us. Learn. Create. Lead. Innovate.</p>
          <Link className="community-contact-link" to="/contact">Contact Team INNOVANTA</Link>
        </div>
      </Blueprint>
    </section>
  </main>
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
