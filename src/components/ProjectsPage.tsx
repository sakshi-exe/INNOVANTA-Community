import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { sanitizeHttpUrl } from '../lib/formSecurity'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  FolderGit2,
  Globe,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import {
  defaultProjects,
  defaultSubmissions,
  PROJECTS_STORAGE_KEY,
  SUBMISSIONS_STORAGE_KEY,
  type ProjectContributor,
  type ProjectItem,
  type ProjectStatus,
  type ProjectSubmission,
  type SubmissionKind,
} from '../data/projects'
import './ProjectsHero.css'
import './SubpagesAndModals.css'
import { useAuth } from '../auth/AuthProvider'
import { resolveAdminAccess } from '../auth/identity'
import {
  deleteProjectInSupabase,
  mapSupabaseProjectRow,
  updateProjectStatusInSupabase,
} from '../lib/adminSync'
import { fetchPublicProjects } from '../lib/publicData'
import { submitProjectProposalToSupabase } from '../lib/siteSettings'
import { isSupabaseConfigured } from '../lib/supabase'

interface ProjectsPageProps {
  Blueprint: React.ComponentType<{ children?: React.ReactNode; className?: string }>
  InfinityArt: React.ComponentType<{ compact?: boolean }>
}

export function ProjectsPage({ Blueprint, InfinityArt: _InfinityArt }: ProjectsPageProps) {
  const { profile, user, loading: authLoading, configured, error: authError } = useAuth()
  const [projects, setProjects] = useState<ProjectItem[]>(() => {
    try {
      const saved = localStorage.getItem(PROJECTS_STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as ProjectItem[]
        if (Array.isArray(parsed)) return parsed
      }
    } catch {
      // ignore storage errors
    }
    return defaultProjects
  })

  useEffect(() => {
    if (!isSupabaseConfigured()) return
    let active = true
    void fetchPublicProjects()
      .then((rows) => {
        if (active && rows) {
          setProjects(rows.map(mapSupabaseProjectRow))
        }
      })
      .catch(() => {
        // fallback to local projects if offline
      })
    return () => {
      active = false
    }
  }, [])

  const [submissions, setSubmissions] = useState<ProjectSubmission[]>(() => {
    try {
      const saved = localStorage.getItem(SUBMISSIONS_STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as ProjectSubmission[]
        if (Array.isArray(parsed)) return parsed
      }
    } catch {
      // ignore storage errors
    }
    return defaultSubmissions
  })

  const [filter, setFilter] = useState<'All' | ProjectStatus>('All')
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null)
  const [submitOpen, setSubmitOpen] = useState(false)
  const [submitDone, setSubmitDone] = useState(false)

  useEffect(() => {
    if (!activeProject) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveProject(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeProject])

  // Public submission form state
  const [subTitle, setSubTitle] = useState('')
  const [subKind, setSubKind] = useState<SubmissionKind>('Collaboration')
  const [subSummary, setSubSummary] = useState('')
  const [subName, setSubName] = useState('')
  const [subEmail, setSubEmail] = useState('')

  // Admin state
  const [adminOpen, setAdminOpen] = useState(false)
  const [adminTab, setAdminTab] = useState<'submissions' | 'projects'>('submissions')
  const adminAccess = resolveAdminAccess({ configured, error: authError, user, profile })
  const isAdmin = !authLoading && adminAccess.allowed
  const adminDeniedMessage = adminAccess.allowed
    ? 'Admin access is required to manage projects.'
    : adminAccess.message

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (submitOpen) setSubmitOpen(false)
      else if (adminOpen) setAdminOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [submitOpen, adminOpen])
  const [copied, setCopied] = useState(false)

  // Admin add project & add contributor state
  const [newProjTitle, setNewProjTitle] = useState('')
  const [newProjTrack, setNewProjTrack] = useState('Technology and AI')
  const [newProjStatus, setNewProjStatus] = useState<ProjectStatus>('In progress')
  const [newProjSummary, setNewProjSummary] = useState('')
  const [newProjRepo, setNewProjRepo] = useState('')

  const [contribTargetId, setContribTargetId] = useState<string | null>(null)
  const [contribName, setContribName] = useState('')
  const [contribRole, setContribRole] = useState('')
  const [contribLinkedin, setContribLinkedin] = useState('')
  const [contribGithub, setContribGithub] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects))
    } catch {
      // ignore
    }
  }, [projects])

  useEffect(() => {
    try {
      localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify(submissions))
    } catch {
      // ignore
    }
  }, [submissions])

  const filtered = filter === 'All' ? projects : projects.filter((p) => p.status === filter)

  const handlePublicSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!subTitle.trim() || !subName.trim() || !subEmail.trim()) return
    const item: ProjectSubmission = {
      id: `sub-${Date.now()}`,
      title: subTitle.trim(),
      kind: subKind,
      summary: subSummary.trim(),
      proposerName: subName.trim(),
      proposerEmail: subEmail.trim(),
      submittedAt: new Date().toISOString(),
      reviewStatus: 'Pending',
    }
    setSubmissions((prev) => [item, ...prev])
    if (isSupabaseConfigured()) {
      void submitProjectProposalToSupabase({
        title: item.title,
        kind: item.kind,
        summary: item.summary,
        proposerName: item.proposerName,
        proposerEmail: item.proposerEmail,
      }).catch(() => {
        // local copy preserved as fallback
      })
    }
    setSubmitDone(true)
    setSubTitle('')
    setSubSummary('')
    setSubName('')
    setSubEmail('')
  }

  const cycleProjectStatus = (id: string) => {
    const order: ProjectStatus[] = ['In progress', 'Prototype', 'Shipped']
    const current = projects.find((p) => p.id === id)
    if (!current) return
    const nextStatus = order[(order.indexOf(current.status) + 1) % order.length]
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: nextStatus } : p)),
    )
    if (isSupabaseConfigured()) {
      void updateProjectStatusInSupabase(id, nextStatus).catch(() => {})
    }
  }

  const deleteProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id))
    if (isSupabaseConfigured()) {
      void deleteProjectInSupabase(id).catch(() => {})
    }
  }

  const removeContributor = (projectId: string, contribId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, contributors: p.contributors.filter((c) => c.id !== contribId) }
          : p,
      ),
    )
  }

  const addContributor = (e: React.FormEvent, projectId: string) => {
    e.preventDefault()
    if (!contribName.trim()) return
    const next: ProjectContributor = {
      id: `c-${Date.now()}`,
      name: contribName.trim(),
      role: contribRole.trim() || 'Contributor',
      linkedin: contribLinkedin.trim() || undefined,
      github: contribGithub.trim() || undefined,
    }
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, contributors: [...p.contributors, next] } : p,
      ),
    )
    setContribName('')
    setContribRole('')
    setContribLinkedin('')
    setContribGithub('')
    setContribTargetId(null)
  }

  const approveSubmission = (sub: ProjectSubmission) => {
    const created: ProjectItem = {
      id: `proj-${Date.now()}`,
      title: sub.title,
      track: sub.kind,
      status: 'In progress',
      summary: sub.summary,
      repoUrl: sub.github,
      contributors: [
        {
          id: `c-${Date.now()}`,
          name: sub.proposerName,
          role: `${sub.kind} Lead`,
          linkedin: sub.linkedin,
          github: sub.github,
        },
      ],
    }
    setProjects((prev) => [created, ...prev])
    setSubmissions((prev) =>
      prev.map((s) => (s.id === sub.id ? { ...s, reviewStatus: 'Approved' } : s)),
    )
  }

  const updateSubmissionField = (
    id: string,
    field: 'title' | 'summary' | 'reviewStatus',
    value: string,
  ) => {
    setSubmissions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)),
    )
  }

  const deleteSubmission = (id: string) => {
    setSubmissions((prev) => prev.filter((s) => s.id !== id))
  }

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newProjTitle.trim()) return
    const created: ProjectItem = {
      id: `proj-${Date.now()}`,
      title: newProjTitle.trim(),
      track: newProjTrack.trim() || 'Innovation and Projects',
      status: newProjStatus,
      summary: newProjSummary.trim() || 'Community-led build in progress.',
      repoUrl: newProjRepo.trim() || undefined,
      contributors: [],
    }
    setProjects((prev) => [created, ...prev])
    setNewProjTitle('')
    setNewProjSummary('')
    setNewProjRepo('')
  }

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify({ projects, submissions }, null, 2))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  const pendingCount = submissions.filter((s) => s.reviewStatus === 'Pending').length

  return (
    <Blueprint className="page-title projects-page">
      {/* Projects Hero Section */}
      <section className="pj-hero-wrap" aria-label="Projects hero">
        <div className="pj-hero-card">
          <div className="pj-hero-grid">
            <div className="pj-hero-copy">
              <div className="pj-pill-row">
                <span className="pj-pill">A PLACE TO START</span>
                <span className="pj-pill-line" aria-hidden="true" />
              </div>

              <h1 className="pj-hero-title">
                Bring your next
                <br />
                idea to life<span className="pj-hero-dot">.</span>
              </h1>

              <p className="pj-hero-desc">
                Share your idea, prototype or research project with the INNOVANTA community.
              </p>

              <button
                type="button"
                className="pj-submit-btn"
                onClick={() => {
                  setSubmitDone(false)
                  setSubmitOpen(true)
                }}
              >
                <span>Submit a project</span>
                <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>

            <div className="pj-hero-visual" aria-hidden="true">
              <div className="pj-product-stage">
                <div className="pj-notebook">
                  <span className="pj-notebook-spine" />
                  <span className="pj-notebook-band" />
                  <div className="pj-notebook-cover">
                    <picture>
                      <source srcSet="/assets/innovanta-logo.webp" type="image/webp" />
                      <img src="/assets/innovanta-logo.png" width={450} height={385} alt="" loading="lazy" decoding="async" />
                    </picture>
                  </div>
                  <span className="pj-notebook-pages" />
                </div>

                <div className="pj-pen">
                  <span className="pj-pen-cap">
                    <span className="pj-pen-clip" />
                  </span>
                  <span className="pj-pen-band" />
                  <span className="pj-pen-barrel" />
                  <span className="pj-pen-tip" />
                </div>
              </div>
            </div>
          </div>

          <div className="pj-hero-footer">
            <span className="pj-hero-footer-line" aria-hidden="true" />
            <p className="pj-hero-footer-text">
              <span>Ideas</span>
              <span aria-hidden="true">•</span>
              <span>Prototypes</span>
              <span aria-hidden="true">•</span>
              <span>Research</span>
            </p>
            <span className="pj-hero-footer-line" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* Projects showcase & team directory */}
      <div className="page-content projects-content">
        <div className="events-toolbar">
          <div className="filter-row">
            {(['All', 'In progress', 'Prototype', 'Shipped'] as const).map((s) => (
              <button
                className={filter === s ? 'active' : ''}
                onClick={() => setFilter(s)}
                key={s}
                type="button"
              >
                {filter === s && (
                  <motion.span
                    layoutId="projects-filter-pill"
                    className="filter-pill-bg"
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
                <span className="filter-label">{s}</span>
              </button>
            ))}
          </div>

          {isAdmin && (
            <Link className="outline-button admin-trigger" to="/admin">
              <Settings2 size={15} strokeWidth={1.5} /> Admin Studio
              {pendingCount > 0 ? ` (${pendingCount})` : ''}
            </Link>
          )}
        </div>

        <div className="events-subhead">
          <div>
            <span className="eyebrow">Active builds</span>
            <h2 className="events-block-title">Our projects</h2>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <FolderGit2 size={32} strokeWidth={1.5} />
            <h2>No projects in “{filter}”</h2>
            <p>There are currently no listed projects with this status. Check back soon or explore all active builds.</p>
            <button
              type="button"
              className="outline-button"
              onClick={() => setFilter('All')}
            >
              Show all projects
            </button>
          </div>
        ) : (
        <div className="projects-grid">
          {filtered.map((project, index) => {
            const fallback = defaultProjects.find((d) => d.id === project.id)
            const problemStatement =
              project.problemStatement ??
              fallback?.problemStatement ??
              `Addressing student workflow and collaboration gaps in ${project.track || 'this domain'}.`
            const proposedSolution =
              project.proposedSolution ??
              fallback?.proposedSolution ??
              project.summary
            const technologies = project.technologies?.length
              ? project.technologies
              : fallback?.technologies?.length
                ? fallback.technologies
                : [project.track || 'Student Build']
            const demoUrl = sanitizeHttpUrl(project.demoUrl ?? fallback?.demoUrl)
            const repoUrl = sanitizeHttpUrl(project.repoUrl ?? fallback?.repoUrl)
            const normalizeHref = (raw: string | undefined, kind: 'github' | 'linkedin') => {
              if (!raw) return undefined
              const trimmed = raw.trim().replace(/^@/, '')
              if (!trimmed) return undefined
              if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed)) return sanitizeHttpUrl(trimmed)
              if (trimmed.includes('.')) return sanitizeHttpUrl(`https://${trimmed}`)
              return kind === 'github'
                ? `https://github.com/${encodeURIComponent(trimmed)}`
                : `https://www.linkedin.com/in/${encodeURIComponent(trimmed)}`
            }

            const trackLower = (project.track ?? '').toLowerCase()
            const titleLower = (project.title ?? '').toLowerCase()
            const fallbackCover =
              project.coverImage ||
              (trackLower.includes('event') || titleLower.includes('portal')
                ? '/assets/projects/innovanta-events-portal.webp'
                : trackLower.includes('innovation') || titleLower.includes('synthesizer')
                  ? '/assets/projects/open-hardware-bench.webp'
                  : '/assets/projects/campus-pulse-ai.webp')

            return (
              <motion.article
                key={project.id}
                className="project-card is-clickable"
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{
                  duration: 0.46,
                  delay: Math.min(index * 0.05, 0.25),
                  ease: [0.16, 1, 0.3, 1],
                }}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('a, button')) return
                  setActiveProject(project)
                }}
              >
                <div className="project-cover">
                  <img
                    src={fallbackCover}
                    alt={`${project.title} preview`}
                    width={1200}
                    height={675}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="project-card-top">
                  <div className="event-badges">
                    <span
                      className={`status ${
                        project.status === 'Shipped'
                          ? 'open'
                          : project.status === 'Prototype'
                            ? 'soon'
                            : 'progress'
                      }`}
                    >
                      {project.status}
                    </span>
                    {project.track && <span className="format-chip">{project.track}</span>}
                  </div>

                  <div className="project-card-links">
                    {repoUrl && (
                      <a
                        href={repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="project-repo-link"
                        aria-label={`${project.title} GitHub repository`}
                      >
                        <FolderGit2 size={14} strokeWidth={1.5} /> GitHub
                        <ExternalLink size={12} strokeWidth={1.5} />
                      </a>
                    )}
                    {demoUrl && (
                      <a
                        href={demoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="project-repo-link is-demo"
                        aria-label={`${project.title} live demo`}
                      >
                        <Globe size={14} strokeWidth={1.5} /> Live Demo
                        <ExternalLink size={12} strokeWidth={1.5} />
                      </a>
                    )}
                  </div>
                </div>

                <h3>
                  <button
                    type="button"
                    className="project-title-trigger"
                    onClick={() => setActiveProject(project)}
                  >
                    <span>{project.title}</span>
                    <ArrowRight size={17} strokeWidth={1.6} className="project-title-arrow" aria-hidden="true" />
                  </button>
                </h3>
                <p className="project-summary">{project.summary}</p>

                {(problemStatement || proposedSolution) && (
                  <div className="project-brief">
                    {problemStatement && (
                      <div>
                        <span className="eyebrow">Problem Statement</span>
                        <p>{problemStatement}</p>
                      </div>
                    )}
                    {proposedSolution && (
                      <div>
                        <span className="eyebrow">Proposed Solution</span>
                        <p>{proposedSolution}</p>
                      </div>
                    )}
                  </div>
                )}

                {technologies.length > 0 && (
                  <div className="project-tech-row" aria-label="Technologies and domain">
                    {technologies.map((tech) => (
                      <span key={tech} className="format-chip">{tech}</span>
                    ))}
                  </div>
                )}

                <div className="project-team">
                  <span className="eyebrow">Team &amp; Contributors</span>
                  {project.contributors.length === 0 ? (
                    <p className="project-team-empty">Open for collaborators — submit an idea above.</p>
                  ) : (
                    <div className="contributor-list">
                      {project.contributors.map((person) => (
                        <div key={person.id} className="contributor-row">
                          <div>
                            <strong>{person.name}</strong>
                            <small>{person.role}</small>
                          </div>
                          <div className="contributor-links">
                            {normalizeHref(person.linkedin, 'linkedin') && (
                              <a
                                href={normalizeHref(person.linkedin, 'linkedin')}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${person.name} LinkedIn`}
                                title="LinkedIn"
                              >
                                <Globe size={14} strokeWidth={1.5} />
                                <span>LinkedIn</span>
                              </a>
                            )}
                            {normalizeHref(person.github, 'github') && (
                              <a
                                href={normalizeHref(person.github, 'github')}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${person.name} GitHub`}
                                title="GitHub"
                              >
                                <Code2 size={14} strokeWidth={1.5} />
                                <span>GitHub</span>
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.article>
            )
          })}
        </div>
        )}
      </div>

      {/* Project Detail Modal */}
      <AnimatePresence>
        {activeProject && (() => {
          const fallback = defaultProjects.find((d) => d.id === activeProject.id)
          const trackLower = (activeProject.track ?? '').toLowerCase()
          const titleLower = (activeProject.title ?? '').toLowerCase()
          const coverSrc =
            activeProject.coverImage ||
            (trackLower.includes('event') || titleLower.includes('portal')
              ? '/assets/projects/innovanta-events-portal.webp'
              : trackLower.includes('innovation') || titleLower.includes('synthesizer')
                ? '/assets/projects/open-hardware-bench.webp'
                : '/assets/projects/campus-pulse-ai.webp')
          const problem =
            activeProject.problemStatement ??
            fallback?.problemStatement ??
            `Addressing student workflow and collaboration gaps in ${activeProject.track || 'this domain'}.`
          const solution =
            activeProject.proposedSolution ??
            fallback?.proposedSolution ??
            activeProject.summary
          const techs = activeProject.technologies?.length
            ? activeProject.technologies
            : fallback?.technologies?.length
              ? fallback.technologies
              : [activeProject.track || 'Student Build']
          const repoHref = sanitizeHttpUrl(activeProject.repoUrl ?? fallback?.repoUrl)
          const demoHref = sanitizeHttpUrl(activeProject.demoUrl ?? fallback?.demoUrl)

          return (
            <motion.div
              className="modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setActiveProject(null)}
            >
              <motion.div
                className="event-modal submit-idea-modal project-detail-modal"
                role="dialog"
                aria-modal="true"
                aria-label={`${activeProject.title} details`}
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  className="modal-close"
                  type="button"
                  onClick={() => setActiveProject(null)}
                  aria-label="Close project details"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>

                <div className="project-detail-cover">
                  <img
                    src={coverSrc}
                    alt={`${activeProject.title} preview`}
                    width={1200}
                    height={675}
                    decoding="async"
                  />
                </div>

                <div className="event-badges" style={{ marginBottom: 12 }}>
                  <span
                    className={`status ${
                      activeProject.status === 'Shipped'
                        ? 'open'
                        : activeProject.status === 'Prototype'
                          ? 'soon'
                          : 'progress'
                    }`}
                  >
                    {activeProject.status}
                  </span>
                  {activeProject.track && <span className="format-chip">{activeProject.track}</span>}
                </div>

                <h3 style={{ margin: '0 0 10px', fontSize: 'clamp(22px, 3vw, 28px)' }}>
                  {activeProject.title}
                </h3>
                <p className="project-summary">{activeProject.summary}</p>

                <div className="project-brief">
                  <div>
                    <span className="eyebrow">Problem Statement</span>
                    <p>{problem}</p>
                  </div>
                  <div>
                    <span className="eyebrow">Proposed Solution</span>
                    <p>{solution}</p>
                  </div>
                </div>

                {techs.length > 0 && (
                  <div className="project-tech-row">
                    {techs.map((tech) => (
                      <span key={tech} className="format-chip">{tech}</span>
                    ))}
                  </div>
                )}

                <div className="project-detail-actions">
                  {repoHref && (
                    <a
                      href={repoHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="outline-button"
                    >
                      <FolderGit2 size={15} strokeWidth={1.5} /> View GitHub
                      <ExternalLink size={13} strokeWidth={1.5} />
                    </a>
                  )}
                  {demoHref && (
                    <a
                      href={demoHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="solid-button"
                    >
                      <Globe size={15} strokeWidth={1.5} /> Open Live Demo
                      <ExternalLink size={13} strokeWidth={1.5} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => {
                      setActiveProject(null)
                      setSubmitDone(false)
                      setSubTitle(`Collaboration: ${activeProject.title}`)
                      setSubmitOpen(true)
                    }}
                  >
                    <UserPlus size={15} strokeWidth={1.5} /> Collaborate on this track
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )
        })()}
      </AnimatePresence>

      {/* Idea / Collaboration Submission Modal */}
      <AnimatePresence>
        {submitOpen && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setSubmitOpen(false)}
          >
            <motion.div
              className="event-modal submit-idea-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Submit a project or collaboration idea"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="modal-close"
                type="button"
                onClick={() => setSubmitOpen(false)}
                aria-label="Close submission modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>

              {submitDone ? (
                <div className="modal-success">
                  <CheckCircle2 size={32} strokeWidth={1.5} />
                  <h3>Idea submitted</h3>
                  <p>
                    Your project proposal has been recorded for the INNOVANTA admin team to review
                    and publish.
                  </p>
                  <button
                    type="button"
                    className="solid-button"
                    onClick={() => setSubmitOpen(false)}
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form className="modal-form" onSubmit={handlePublicSubmit}>
                  <span className="eyebrow">Project and idea intake</span>
                  <h3>Submit your idea</h3>
                  <label>
                    Project or idea title
                    <input
                      required
                      placeholder="What are you building?"
                      value={subTitle}
                      onChange={(e) => setSubTitle(e.target.value)}
                    />
                  </label>
                  <label>
                    Collaboration type
                    <select
                      value={subKind}
                      onChange={(e) => setSubKind(e.target.value as SubmissionKind)}
                    >
                      <option value="Collaboration">Collaboration</option>
                      <option value="Prototype">Prototype</option>
                      <option value="Research">Research</option>
                      <option value="Open source">Open source</option>
                    </select>
                  </label>
                  <label>
                    Description and what you need
                    <textarea
                      required
                      rows={5}
                      placeholder="Describe the idea, goals, and collaborators you are looking for."
                      value={subSummary}
                      onChange={(e) => setSubSummary(e.target.value)}
                    />
                  </label>
                  <div className="admin-two-col">
                    <label>
                      Your name
                      <input
                        required
                        placeholder="Full name"
                        value={subName}
                        onChange={(e) => setSubName(e.target.value)}
                      />
                    </label>
                    <label>
                      Email
                      <input
                        required
                        type="email"
                        placeholder="you@domain.com"
                        value={subEmail}
                        onChange={(e) => setSubEmail(e.target.value)}
                      />
                    </label>
                  </div>
                  <button type="submit" className="solid-button">
                    Submit idea <ArrowRight size={15} strokeWidth={1.5} />
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin Manage Projects & Submissions Drawer */}
      <AnimatePresence>
        {adminOpen && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setAdminOpen(false)}
          >
            <motion.aside
              className="admin-drawer"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="admin-drawer-head">
                <div>
                  <span className="eyebrow">Admin workspace</span>
                  <h3>Manage projects</h3>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setAdminOpen(false)}
                  aria-label="Close projects manager"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>

              {!isAdmin ? (
                <div className="admin-add-form" role="alert">
                  <p className="admin-hint">{adminDeniedMessage}</p>
                </div>
              ) : (
                <>
                  <div className="admin-actions-bar">
                    <button type="button" className="outline-button" onClick={copyJson}>
                      <Copy size={14} strokeWidth={1.5} /> {copied ? 'Copied JSON' : 'Copy JSON'}
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => {
                        if (!window.confirm('Reset all local project edits and submissions to defaults?')) return
                        setProjects(defaultProjects)
                        setSubmissions(defaultSubmissions)
                      }}
                    >
                      <RotateCcw size={14} strokeWidth={1.5} /> Reset
                    </button>
                  </div>

                  <div className="auth-tabs">
                    <button
                      type="button"
                      className={adminTab === 'submissions' ? 'active' : ''}
                      onClick={() => setAdminTab('submissions')}
                    >
                      Submissions ({submissions.length})
                    </button>
                    <button
                      type="button"
                      className={adminTab === 'projects' ? 'active' : ''}
                      onClick={() => setAdminTab('projects')}
                    >
                      Projects ({projects.length})
                    </button>
                  </div>

                  {adminTab === 'submissions' ? (
                    <div className="admin-existing-list">
                      {submissions.length === 0 ? (
                        <p className="admin-hint">No idea submissions yet.</p>
                      ) : (
                        submissions.map((sub) => (
                          <div key={sub.id} className="admin-submission-card">
                            <div className="admin-item-top">
                              <span className="format-chip">{sub.kind}</span>
                              <span className="status">{sub.reviewStatus}</span>
                            </div>
                            <input
                              value={sub.title}
                              onChange={(e) =>
                                updateSubmissionField(sub.id, 'title', e.target.value)
                              }
                              aria-label="Edit submission title"
                            />
                            <textarea
                              rows={2}
                              value={sub.summary}
                              onChange={(e) =>
                                updateSubmissionField(sub.id, 'summary', e.target.value)
                              }
                              aria-label="Edit submission description"
                            />
                            <small className="admin-hint">
                              By {sub.proposerName} ({sub.proposerEmail})
                            </small>
                            <div className="admin-item-controls">
                              {sub.reviewStatus !== 'Approved' && (
                                <button
                                  type="button"
                                  className="solid-button"
                                  onClick={() => approveSubmission(sub)}
                                >
                                  Publish to projects
                                </button>
                              )}
                              <button
                                type="button"
                                className="outline-button"
                                onClick={() =>
                                  updateSubmissionField(
                                    sub.id,
                                    'reviewStatus',
                                    sub.reviewStatus === 'Archived' ? 'Pending' : 'Archived',
                                  )
                                }
                              >
                                {sub.reviewStatus === 'Archived' ? 'Restore' : 'Archive'}
                              </button>
                              <button
                                type="button"
                                className="icon-button"
                                onClick={() => deleteSubmission(sub.id)}
                                aria-label={`Delete ${sub.title}`}
                              >
                                <Trash2 size={14} strokeWidth={1.5} />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="admin-existing-list">
                        {projects.map((p) => (
                          <div key={p.id} className="admin-submission-card">
                            <div className="admin-item">
                              <div>
                                <strong>{p.title}</strong>
                                <small>{p.contributors.length} contributors</small>
                              </div>
                              <div className="admin-item-controls">
                                <button
                                  type="button"
                                  className="status"
                                  onClick={() => cycleProjectStatus(p.id)}
                                  title="Click to cycle status"
                                >
                                  {p.status}
                                </button>
                                <button
                                  type="button"
                                  className="icon-button"
                                  onClick={() =>
                                    setContribTargetId((cur) => (cur === p.id ? null : p.id))
                                  }
                                  title="Add contributor"
                                  aria-label={`Add contributor to ${p.title}`}
                                >
                                  <UserPlus size={14} strokeWidth={1.5} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-button"
                                  onClick={() => deleteProject(p.id)}
                                  aria-label={`Delete ${p.title}`}
                                >
                                  <Trash2 size={14} strokeWidth={1.5} />
                                </button>
                              </div>
                            </div>

                            {p.contributors.length > 0 && (
                              <div className="admin-contrib-chips">
                                {p.contributors.map((c) => (
                                  <span key={c.id} className="meta-tag">
                                    {c.name}
                                    <button
                                      type="button"
                                      onClick={() => removeContributor(p.id, c.id)}
                                      aria-label={`Remove ${c.name}`}
                                    >
                                      ×
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}

                            {contribTargetId === p.id && (
                              <form
                                className="admin-add-form"
                                onSubmit={(e) => addContributor(e, p.id)}
                              >
                                <div className="admin-two-col">
                                  <input
                                    required
                                    placeholder="Contributor name"
                                    value={contribName}
                                    onChange={(e) => setContribName(e.target.value)}
                                  />
                                  <input
                                    placeholder="Role"
                                    value={contribRole}
                                    onChange={(e) => setContribRole(e.target.value)}
                                  />
                                </div>
                                <div className="admin-two-col">
                                  <input
                                    placeholder="LinkedIn URL"
                                    value={contribLinkedin}
                                    onChange={(e) => setContribLinkedin(e.target.value)}
                                  />
                                  <input
                                    placeholder="GitHub URL"
                                    value={contribGithub}
                                    onChange={(e) => setContribGithub(e.target.value)}
                                  />
                                </div>
                                <button type="submit" className="outline-button">
                                  Save contributor
                                </button>
                              </form>
                            )}
                          </div>
                        ))}
                      </div>

                      <form className="admin-add-form" onSubmit={handleAddProject}>
                        <h4>
                          <Plus size={14} strokeWidth={1.5} /> Add project
                        </h4>
                        <input
                          required
                          placeholder="Project title"
                          value={newProjTitle}
                          onChange={(e) => setNewProjTitle(e.target.value)}
                        />
                        <div className="admin-two-col">
                          <input
                            placeholder="Track (e.g. Technology and AI)"
                            value={newProjTrack}
                            onChange={(e) => setNewProjTrack(e.target.value)}
                          />
                          <select
                            value={newProjStatus}
                            onChange={(e) => setNewProjStatus(e.target.value as ProjectStatus)}
                          >
                            <option value="In progress">In progress</option>
                            <option value="Prototype">Prototype</option>
                            <option value="Shipped">Shipped</option>
                          </select>
                        </div>
                        <input
                          placeholder="Repository URL (optional)"
                          value={newProjRepo}
                          onChange={(e) => setNewProjRepo(e.target.value)}
                        />
                        <textarea
                          rows={2}
                          placeholder="Short project summary"
                          value={newProjSummary}
                          onChange={(e) => setNewProjSummary(e.target.value)}
                        />
                        <button type="submit" className="solid-button">
                          Add project <Plus size={15} strokeWidth={1.5} />
                        </button>
                      </form>
                    </>
                  )}
                </>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </Blueprint>
  )
}
