import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, MessageSquare, Send, Sparkles, X } from 'lucide-react'
import { communityDepartments } from '../data/communityDepartments'
import {
  loadOpenRoles,
  loadOpportunities,
  loadProjects,
  loadRecruitmentConfig,
  loadUpcomingEvents,
} from '../lib/clubStore'
import { loadAllPublicFromSupabase } from '../lib/adminSync'
import { fetchAllSiteSettings } from '../lib/siteSettings'
import { isSupabaseConfigured } from '../lib/supabase'
import './SubpagesAndModals.css'

interface ChatMessage {
  id: string
  sender: 'assistant' | 'user'
  text: string
  links?: { label: string; to: string }[]
}

const STARTER_PROMPTS = [
  'Which teams are open?',
  'Upcoming events?',
  'Active projects?',
  'How do I collaborate?',
]

interface AssistantContextData {
  events: ReturnType<typeof loadUpcomingEvents>
  projects: ReturnType<typeof loadProjects>
  roles: ReturnType<typeof loadOpenRoles>
  recruitment: ReturnType<typeof loadRecruitmentConfig>
  opportunities: ReturnType<typeof loadOpportunities>
}

function buildAssistantReply(
  query: string,
  isAdmin = false,
  ctx?: AssistantContextData | null,
): Omit<ChatMessage, 'id' | 'sender'> {
  const q = query.trim().toLowerCase()
  const events = ctx?.events ?? loadUpcomingEvents()
  const projects = ctx?.projects ?? loadProjects()
  const roles = ctx?.roles ?? loadOpenRoles()
  const recruitment = ctx?.recruitment ?? loadRecruitmentConfig()
  const opportunities = ctx?.opportunities ?? loadOpportunities()

  if (q.includes('event') || q.includes('brew') || q.includes('rsvp') || q.includes('pass') || q.includes('ticket')) {
    const openEvents = events.filter((e) => e.status === 'OPEN')
    const next = openEvents[0] ?? events[0]
    return {
      text: next
        ? `We have ${events.length} upcoming event(s). Next open gathering: "${next.name}" on ${next.date} (${next.format}). Register on the Events page to get your instant QR Digital Pass.`
        : 'Check the Events page for upcoming gatherings and past event highlights.',
      links: [{ label: 'Open Events', to: '/events' }],
    }
  }

  if (q.includes('project') || q.includes('idea') || q.includes('pitch') || q.includes('build')) {
    const sample = projects.slice(0, 3).map((p) => `${p.title} (${p.status})`).join(', ')
    return {
      text: `There are ${projects.length} active projects in the catalog, including ${sample}. You can browse builds or submit your own idea on the Projects page.`,
      links: [{ label: 'Explore Projects', to: '/projects' }],
    }
  }

  if (
    q.includes('team') ||
    q.includes('join') ||
    q.includes('role') ||
    q.includes('recruit') ||
    q.includes('apply') ||
    q.includes('ai') ||
    q.includes('media') ||
    q.includes('hr') ||
    q.includes('ops')
  ) {
    const matchedDept = communityDepartments.find((d) =>
      q.split(/\s+/).some((w) => w.length > 2 && d.title.toLowerCase().includes(w)),
    )
    if (matchedDept) {
      const role = roles.find((r) => r.department === matchedDept.title)
      return {
        text: role
          ? `${matchedDept.title} is currently looking for "${role.roleTitle}" (${role.deadline}). Skills: ${role.skills}`
          : `${matchedDept.title}: ${matchedDept.description}`,
        links: [{ label: `View ${matchedDept.title}`, to: '/community' }],
      }
    }
    return {
      text: `INNOVANTA has ${communityDepartments.length} teams (Tech & AI, Innovation & Projects, Research, Entrepreneurship & Startup, Events, Media & Creative, Partnerships, Marketing, HR / People & Culture, and Operations). Recruitment is ${recruitment.state.toUpperCase()} (${recruitment.openDepartments.length} pods open).`,
      links: [{ label: 'Explore 10 Teams', to: '/community' }],
    }
  }

  if (q.includes('opportunit') || q.includes('intern') || q.includes('fellow') || q.includes('hackathon')) {
    return {
      text: `We track ${opportunities.length} featured opportunity listing(s) across internships, hackathons, workshops, research, and startups.`,
      links: [{ label: 'View Opportunities', to: '/opportunities' }],
    }
  }

  if (q.includes('collaborat') || q.includes('sponsor') || q.includes('partner') || q.includes('contact')) {
    return {
      text: 'Want to partner on a workshop, sponsor an event, or send an enquiry? Use Collaborate for partnerships or Contact for general messages.',
      links: [
        { label: 'Collaborate', to: '/collaborate' },
        { label: 'Contact', to: '/contact' },
      ],
    }
  }

  if (q.includes('admin') || q.includes('studio') || q.includes('check-in')) {
    return isAdmin
      ? {
          text: 'Club operations, event publishing, team rosters, budgets, and QR check-in live in your Admin Command Center (/admin).',
          links: [{ label: 'Go to Admin', to: '/admin' }],
        }
      : {
          text: 'Admin controls are restricted to authorized Admin accounts only.',
        }
  }

  return {
    text: `I can help you navigate INNOVANTA—ask about our ${communityDepartments.length} teams & open roles, ${events.length} upcoming events, ${projects.length} projects, or partnership opportunities.`,
    links: [
      { label: 'Events', to: '/events' },
      { label: 'Projects', to: '/projects' },
      { label: 'Community', to: '/community' },
    ],
  }
}

export function SiteAssistant({
  isAdmin = false,
  defaultOpen = false,
}: {
  isAdmin?: boolean
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const [hidden, setHidden] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Hi — I’m the INNOVANTA Guide. Ask me about open teams, upcoming events, active projects, or how to get involved.',
    },
  ])
  const listRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const [remoteContext, setRemoteContext] = useState<AssistantContextData | null>(null)

  useEffect(() => {
    if (!open || !isSupabaseConfigured()) return
    let active = true
    void Promise.all([
      loadAllPublicFromSupabase().catch(() => null),
      fetchAllSiteSettings().catch(() => null),
    ]).then(([catalog, settings]) => {
      if (!active || !catalog) return
      setRemoteContext({
        events: catalog.upcoming,
        projects: catalog.projects,
        opportunities: catalog.opportunities,
        roles: settings?.open_roles ?? loadOpenRoles(),
        recruitment: settings?.recruitment_config ?? loadRecruitmentConfig(),
      })
    })
    return () => {
      active = false
    }
  }, [open])

  useEffect(() => {
    let timer = 0
    const checkOverlay = () => {
      const hasOverlay = Boolean(
        document.querySelector('.modal-backdrop, .admin-drawer, .login-gate-backdrop, .intro-splash'),
      )
      setHidden(hasOverlay)
      if (hasOverlay) setOpen(false)
    }
    const scheduleCheck = () => {
      if (timer) return
      timer = window.setTimeout(() => {
        timer = 0
        checkOverlay()
      }, 80)
    }
    checkOverlay()
    const observer = new MutationObserver(scheduleCheck)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      if (timer) window.clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages, open])

  const sendQuery = (text: string) => {
    const clean = text.trim()
    if (!clean) return
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, sender: 'user', text: clean }
    const reply = buildAssistantReply(clean, isAdmin, remoteContext)
    const botMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      sender: 'assistant',
      text: reply.text,
      links: reply.links,
    }
    setMessages((prev) => [...prev, userMsg, botMsg])
    setInput('')
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    sendQuery(input)
  }

  if (hidden) return null

  return (
    <div className="site-assistant">
      <AnimatePresence>
        {open && (
          <motion.section
            className="assistant-panel"
            role="dialog"
            aria-label="INNOVANTA Guide Assistant"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <header className="assistant-head">
              <div className="assistant-title">
                <Sparkles size={15} strokeWidth={1.6} />
                <div>
                  <strong>INNOVANTA Guide</strong>
                  <small>Instant site assistant</small>
                </div>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close assistant"
                onClick={() => setOpen(false)}
              >
                <X size={15} />
              </button>
            </header>

            <div className="assistant-messages" ref={listRef}>
              {messages.map((msg) => (
                <div key={msg.id} className={`assistant-msg is-${msg.sender}`}>
                  <p>{msg.text}</p>
                  {msg.links && msg.links.length > 0 && (
                    <div className="assistant-links">
                      {msg.links.map((lnk) => (
                        <button
                          key={lnk.to}
                          type="button"
                          className="outline-button"
                          onClick={() => {
                            navigate(lnk.to)
                            setOpen(false)
                          }}
                        >
                          {lnk.label} <ArrowRight size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="assistant-prompts">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuery(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form className="assistant-form" onSubmit={handleSubmit}>
              <input
                aria-label="Ask INNOVANTA Guide"
                placeholder="Ask about teams, events, projects..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button type="submit" className="solid-button" aria-label="Send message">
                <Send size={14} />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      <button
        type="button"
        className="assistant-trigger"
        aria-label={open ? 'Ask Guide — Close INNOVANTA Guide' : 'Ask Guide — Open INNOVANTA Guide'}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        {open ? <X size={18} strokeWidth={1.6} /> : <MessageSquare size={18} strokeWidth={1.6} />}
        <span>Ask Guide</span>
      </button>
    </div>
  )
}
