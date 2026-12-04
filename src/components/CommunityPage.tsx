import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  Compass,
  FolderGit2,
  MessageSquare,
  Rocket,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { communityDepartments } from '../data/communityDepartments'
import {
  loadProjects,
  loadRecruitmentConfig,
  loadTeamMembers,
  loadUpcomingEvents,
} from '../lib/clubStore'

const POD_SKILLS: Record<string, string[]> = {
  'Technology & AI': ['TypeScript / Python', 'LLM & Agent Workflows', 'Full-Stack Prototyping'],
  'Innovation & Projects': ['Product Scoping', 'Rapid Prototyping', 'Cross-Team Collaboration'],
  'Research & Knowledge': ['Paper Breakdowns', 'Technical Writing', 'Experimental Evaluation'],
  'Entrepreneurship & Startups': ['Problem Discovery', 'User Interviews', 'MVP Validation'],
  'Events & Community': ['Event Curation', 'Speaker Outreach', 'Member Onboarding'],
  'Partnerships & Outreach': ['Campus & Industry Relations', 'Sponsorships', 'Community Growth'],
}

const COMMUNITY_PRINCIPLES = [
  {
    title: 'Build in the open',
    detail: 'Share prototypes early, document learnings honestly, and invite constructive feedback.',
  },
  {
    title: 'Curiosity over credentials',
    detail: 'What you are eager to explore and ship matters more than titles or prior resumes.',
  },
  {
    title: 'Ship & share',
    detail: 'Every sprint, salon, or project ends with something tangible you can demo and pass forward.',
  },
]

const JOURNEY_STEPS = [
  {
    step: '01',
    title: 'Attend a gathering',
    desc: 'Join an upcoming Brew & Build or sprint to meet builders in person or online.',
    cta: 'Explore events',
    to: '/events',
  },
  {
    step: '02',
    title: 'Join or pitch a build',
    desc: 'Browse active community projects or propose your own idea for collaboration.',
    cta: 'Browse projects',
    to: '/projects',
  },
  {
    step: '03',
    title: 'Join a core pod',
    desc: 'Pick a department that fits your curiosity and contribute alongside pod leads.',
    cta: 'View open pods',
    to: '#recruitment',
  },
]

export function CommunityPage({
  PageTitle,
}: {
  PageTitle: React.ComponentType<{
    eyebrow: string
    script?: string
    title: string
    intro: string
    children?: React.ReactNode
  }>
}) {
  const communitySignupUrl =
    'https://docs.google.com/forms/d/e/1FAIpQLSczCWey4lBtcnEA6KGtdr54m03EU6zxE84C6eJOOj3pQwy7nQ/viewform?usp=header'

  const recruitment = loadRecruitmentConfig()
  const teamMembers = loadTeamMembers()
  const activeMembers = teamMembers.filter((m) => m.status !== 'Alumni')
  const projects = loadProjects()
  const upcoming = loadUpcomingEvents()
  const featuredEvent = upcoming.find((e) => e.status === 'OPEN') ?? upcoming[0]

  const [selectedPod, setSelectedPod] = useState<string>(communityDepartments[0].title)
  const [directoryFilter, setDirectoryFilter] = useState<string>('All Pods')

  const selectedDept =
    communityDepartments.find((d) => d.title === selectedPod) ?? communityDepartments[0]
  const selectedPodMembers = activeMembers.filter((m) => m.team === selectedDept.title)
  const selectedPodLeaders = selectedPodMembers.filter((m) => m.isLeader)
  const selectedPodOpen =
    recruitment.state === 'open' && recruitment.openDepartments.includes(selectedDept.title)

  const filteredDirectory =
    directoryFilter === 'All Pods'
      ? activeMembers
      : activeMembers.filter((m) => m.team === directoryFilter)

  return (
    <PageTitle
      eyebrow="Community and departments"
      script="There is a place for you here"
      title="Bring your curiosity, build with others"
      intro="Join the wider ecosystem, meet pod leaders, and explore where you can contribute across INNOVANTA."
    >
      {/* 1. Live Ecosystem Strip (Real Counts) */}
      <section className="community-pulse-strip" aria-label="Community snapshot">
        <div className="community-pulse-item">
          <Compass size={16} strokeWidth={1.5} />
          <strong>{communityDepartments.length}</strong>
          <span>Active Pods</span>
        </div>
        <div className="community-pulse-item">
          <Users size={16} strokeWidth={1.5} />
          <strong>{activeMembers.length}</strong>
          <span>Active Members</span>
        </div>
        <div className="community-pulse-item">
          <FolderGit2 size={16} strokeWidth={1.5} />
          <strong>{projects.length}</strong>
          <span>Projects</span>
        </div>
        <div className="community-pulse-item">
          <CalendarDays size={16} strokeWidth={1.5} />
          <strong>{upcoming.length}</strong>
          <span>Upcoming Events</span>
        </div>
      </section>

      {/* 2. Interactive 6-Department Grid */}
      <section className="pillar-grid" aria-label="Community departments">
        {communityDepartments.map(({ icon: Icon, title, description }, i) => {
          const isOpen = recruitment.openDepartments.includes(title)
          const isSelected = selectedPod === title
          const podLeaders = activeMembers.filter((m) => m.team === title && m.isLeader)
          return (
            <button
              type="button"
              key={title}
              className={`pillar-card community-pod-btn ${isSelected ? 'is-selected' : ''}`}
              onClick={() => {
                setSelectedPod(title)
                setDirectoryFilter(title)
              }}
            >
              <span className="card-index">0{i + 1}</span>
              <div className="pillar-icon-wrap">
                <Icon size={22} strokeWidth={1.5} />
              </div>
              <h3>{title}</h3>
              <p className="opp-card-desc">{description}</p>
              <div className="community-pod-foot">
                <span className={`status ${isOpen && recruitment.state === 'open' ? 'open' : 'soon'}`}>
                  {isOpen && recruitment.state === 'open' ? 'Recruiting' : 'Paused'}
                </span>
                {podLeaders.length > 0 && (
                  <small className="community-lead-hint">
                    Lead: {podLeaders.map((l) => l.name).join(', ')}
                  </small>
                )}
              </div>
            </button>
          )
        })}
      </section>

      {/* 3. Interactive Pod Explorer Detail */}
      <section className="community-pod-explorer" aria-label="Selected pod details">
        <div className="community-explorer-main">
          <span className="eyebrow">POD SPOTLIGHT · CLICK ANY DEPARTMENT ABOVE</span>
          <h2>{selectedDept.title}</h2>
          <p className="past-description">{selectedDept.description}</p>
          <div className="community-skill-tags">
            {(POD_SKILLS[selectedDept.title] ?? []).map((skill) => (
              <span key={skill} className="format-chip">{skill}</span>
            ))}
          </div>
        </div>
        <div className="community-explorer-meta">
          <div>
            <span className="eyebrow">Pod Leader{selectedPodLeaders.length === 1 ? '' : 's'}</span>
            <strong>
              {selectedPodLeaders.length > 0
                ? selectedPodLeaders.map((l) => `${l.name} (${l.roleTitle})`).join(', ')
                : 'Open leadership role'}
            </strong>
          </div>
          <div>
            <span className="eyebrow">Active Contributors</span>
            <strong>{selectedPodMembers.length} member{selectedPodMembers.length === 1 ? '' : 's'}</strong>
          </div>
          <a
            className="solid-button"
            href={communitySignupUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {selectedPodOpen ? `Apply to ${selectedDept.title}` : 'Express interest'} <ArrowRight size={15} />
          </a>
        </div>
      </section>

      {/* 4. Pod Leaders & Active Members Directory */}
      <section className="community-block">
        <div className="events-subhead">
          <div>
            <span className="eyebrow">PEOPLE BEHIND THE ECOSYSTEM</span>
            <h2 className="events-block-title">Pod leaders &amp; active members</h2>
          </div>
        </div>

        <div className="filter-row" style={{ justifyContent: 'flex-start', marginBottom: 20 }}>
          {(['All Pods', ...communityDepartments.map((d) => d.title)] as const).map((pod) => (
            <button
              key={pod}
              type="button"
              className={directoryFilter === pod ? 'active' : ''}
              onClick={() => setDirectoryFilter(pod)}
            >
              <span className="filter-label">{pod}</span>
            </button>
          ))}
        </div>

        {filteredDirectory.length === 0 ? (
          <div className="empty-state">
            <Users size={28} strokeWidth={1.5} />
            <h2>No members listed in {directoryFilter}</h2>
            <p>Pod roster updates made in Admin Studio appear here automatically.</p>
          </div>
        ) : (
          <div className="community-directory-grid">
            {filteredDirectory.map((member) => (
              <article key={member.id} className="community-member-card">
                <div className="community-member-top">
                  <span className="community-avatar">{member.name.slice(0, 1).toUpperCase()}</span>
                  <div>
                    <h3>{member.name}</h3>
                    <small>{member.roleTitle}</small>
                  </div>
                </div>
                <div className="community-member-badges">
                  <span className="format-chip">{member.team}</span>
                  {member.isLeader && (
                    <span className="status open">
                      <ShieldCheck size={12} /> Pod Leader
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 5. 3-Step Member Journey */}
      <section className="community-block">
        <div className="events-subhead">
          <div>
            <span className="eyebrow">HOW TO GET INVOLVED</span>
            <h2 className="events-block-title">From first curiosity to shipping</h2>
          </div>
        </div>
        <div className="community-journey-grid">
          {JOURNEY_STEPS.map((item) => (
            <article key={item.step} className="community-journey-card">
              <span className="eyebrow">STEP {item.step}</span>
              <h3>{item.title}</h3>
              <p className="opp-card-desc">{item.desc}</p>
              {item.to.startsWith('#') ? (
                <a className="text-link" href={item.to}>
                  {item.cta} <ArrowRight size={14} />
                </a>
              ) : (
                <Link className="text-link" to={item.to}>
                  {item.cta} <ArrowRight size={14} />
                </Link>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* 6. Featured Pod Activity + Community Principles */}
      <section className="community-two-col">
        <div className="community-panel">
          <span className="eyebrow">HAPPENING NOW</span>
          <h3>Featured gathering &amp; builds</h3>
          {featuredEvent && (
            <div className="community-highlight-row">
              <div>
                <strong>{featuredEvent.name}</strong>
                <small>{featuredEvent.date} · {featuredEvent.format}</small>
              </div>
              <Link className="outline-button" to="/events">
                RSVP <ArrowRight size={14} />
              </Link>
            </div>
          )}
          {projects.slice(0, 2).map((proj) => (
            <div key={proj.id} className="community-highlight-row">
              <div>
                <strong>{proj.title}</strong>
                <small>{proj.track || 'Community Build'} · {proj.status}</small>
              </div>
              <Link className="outline-button" to="/projects">
                View <Rocket size={14} />
              </Link>
            </div>
          ))}
        </div>

        <div className="community-panel">
          <span className="eyebrow">OUR CULTURE &amp; CHANNELS</span>
          <h3>How we collaborate</h3>
          <div className="community-principles-list">
            {COMMUNITY_PRINCIPLES.map((p) => (
              <div key={p.title}>
                <strong>{p.title}</strong>
                <p>{p.detail}</p>
              </div>
            ))}
          </div>
          <div className="community-channel-links">
            <Link className="outline-button" to="/collaborate">
              <MessageSquare size={14} /> Partner with us
            </Link>
            <Link className="outline-button" to="/contact">
              Contact team <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* Team Recruitment Banner */}
      <div id="recruitment" className="recruit-banner">
        <div>
          <span className={`status ${recruitment.state === 'open' ? 'open' : recruitment.state === 'closed' ? 'closed' : 'soon'}`}>
            {recruitment.state === 'open'
              ? 'Recruitment open'
              : recruitment.state === 'closed'
                ? 'Recruitment closed'
                : 'To be announced'}
          </span>
          <h2 className="recruit-title">Team recruitment · {recruitment.cohortLabel}</h2>
          <p className="past-description">
            We are looking for curious minds across engineering, design, research, and community
            operations who want to build and create impact.
          </p>
        </div>
        <a
          className="solid-button"
          href={communitySignupUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Join the team <ArrowRight size={16} strokeWidth={1.5} />
        </a>
      </div>
    </PageTitle>
  )
}
