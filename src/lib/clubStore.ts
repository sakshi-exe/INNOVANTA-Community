import { defaultAttendees, type Attendee } from '../data/attendees'
import {
  communityDepartments,
  defaultOpenRoles,
  type OpenRole,
} from '../data/communityDepartments'
import {
  defaultPastEvents,
  defaultUpcomingEvents,
  type PastEventHighlight,
  type UpcomingEvent,
} from '../data/events'
import { featuredOpportunities, type OpportunityListing } from '../data/opportunities'
import {
  defaultProjects,
  defaultSubmissions,
  type ProjectItem,
  type ProjectSubmission,
} from '../data/projects'
import { recruitmentStatus, type RecruitmentState } from '../data/recruitmentStatus'

export const CLUB_KEYS = {
  upcomingEvents: 'innovanta-events-v1',
  pastEvents: 'innovanta-past-events-v1',
  projects: 'innovanta-projects-v1',
  submissions: 'innovanta-project-submissions-v1',
  attendees: 'innovanta-attendees-v1',
  recruitment: 'innovanta-recruitment-v1',
  clubUpdates: 'innovanta-club-updates-v1',
  opportunities: 'innovanta-opportunities-v1',
  auditLog: 'innovanta-admin-audit-v1',
  webhooks: 'innovanta-webhooks-v1',
  eventOps: 'innovanta-event-ops-v1',
  adminAccess: 'innovanta-admin-access-v1',
  teamMembers: 'innovanta-team-members-v1',
  openRoles: 'innovanta-open-roles-v1',
  newsletter: 'innovanta-newsletter-v1',
} as const

export interface NewsletterSubscriber {
  email: string
  interest: string
  subscribedAt: string
}

export interface ClubTeamMember {
  id: string
  name: string
  email: string
  team: string
  roleTitle: string
  isLeader: boolean
  status: 'Active' | 'Onboarding' | 'Alumni'
}

export type AdminTier = 'super_admin' | 'event_lead' | 'project_lead'

export interface AdminAccessProfile {
  tier: AdminTier
  pod: string
}

export interface WebhookConfig {
  discordUrl: string
  slackUrl: string
  notifyOnProposal: boolean
  notifyOnEventPublish: boolean
}

export interface EventBudgetItem {
  id: string
  label: string
  category: 'Venue' | 'Refreshments' | 'Speakers' | 'Equipment' | 'Marketing'
  estimated: number
  actual: number
  sponsor: string
  paid: boolean
}

export interface EventOpsData {
  venueConfirmed: boolean
  refreshmentsReady: boolean
  speakersConfirmed: boolean
  avTested: boolean
  budgetItems: EventBudgetItem[]
}

export interface ClubBroadcast {
  active: boolean
  tag: 'Announcement' | 'Recruitment' | 'Event Alert' | 'Showcase'
  headline: string
  message: string
  ctaLabel: string
  ctaPath: string
  updatedAt: string
}

export interface RecruitmentConfig {
  state: RecruitmentState
  cohortLabel: string
  openDepartments: string[]
  note: string
}

export interface AdminAuditEntry {
  id: string
  timestamp: string
  actor: string
  area: 'Events' | 'Projects' | 'Check-In' | 'Club' | 'Opportunities'
  action: string
}

export const defaultBroadcast: ClubBroadcast = {
  active: false,
  tag: 'Announcement',
  headline: 'Fall 2026 Build Season is live',
  message: 'Explore upcoming gatherings, submit a prototype, or apply to join an INNOVANTA core pod.',
  ctaLabel: 'Explore events',
  ctaPath: '/events',
  updatedAt: new Date().toISOString(),
}

export const defaultRecruitmentConfig: RecruitmentConfig = {
  state: recruitmentStatus.state,
  cohortLabel: 'Cohort 2026',
  openDepartments: communityDepartments.map((d) => d.title),
  note: 'Applications are reviewed on a rolling basis by INNOVANTA leads.',
}

export function loadOpenRoles(): OpenRole[] {
  const parsed = readJson<OpenRole[]>(CLUB_KEYS.openRoles, defaultOpenRoles)
  return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaultOpenRoles
}

export function saveOpenRoles(roles: OpenRole[]): void {
  writeJson(CLUB_KEYS.openRoles, roles)
}

export function loadNewsletterSubscribers(): NewsletterSubscriber[] {
  const parsed = readJson<NewsletterSubscriber[]>(CLUB_KEYS.newsletter, [])
  return Array.isArray(parsed) ? parsed : []
}

export function addNewsletterSubscriber(email: string, interest: string): NewsletterSubscriber[] {
  const clean = email.trim().toLowerCase()
  const existing = loadNewsletterSubscribers()
  if (existing.some((s) => s.email === clean)) return existing
  const next: NewsletterSubscriber[] = [
    { email: clean, interest, subscribedAt: new Date().toISOString() },
    ...existing,
  ]
  writeJson(CLUB_KEYS.newsletter, next)
  return next
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota errors
  }
}

export function loadUpcomingEvents(): UpcomingEvent[] {
  const parsed = readJson<UpcomingEvent[]>(CLUB_KEYS.upcomingEvents, defaultUpcomingEvents)
  return Array.isArray(parsed) ? parsed : defaultUpcomingEvents
}

export function saveUpcomingEvents(events: UpcomingEvent[]): void {
  writeJson(CLUB_KEYS.upcomingEvents, events)
}

export function loadPastEvents(): PastEventHighlight[] {
  const parsed = readJson<PastEventHighlight[]>(CLUB_KEYS.pastEvents, defaultPastEvents)
  return Array.isArray(parsed) ? parsed : defaultPastEvents
}

export function savePastEvents(events: PastEventHighlight[]): void {
  writeJson(CLUB_KEYS.pastEvents, events)
}

export function loadProjects(): ProjectItem[] {
  const parsed = readJson<ProjectItem[]>(CLUB_KEYS.projects, defaultProjects)
  return Array.isArray(parsed) ? parsed : defaultProjects
}

export function saveProjects(projects: ProjectItem[]): void {
  writeJson(CLUB_KEYS.projects, projects)
}

export function loadSubmissions(): ProjectSubmission[] {
  const parsed = readJson<ProjectSubmission[]>(CLUB_KEYS.submissions, defaultSubmissions)
  return Array.isArray(parsed) ? parsed : defaultSubmissions
}

export function saveSubmissions(submissions: ProjectSubmission[]): void {
  writeJson(CLUB_KEYS.submissions, submissions)
}

export function loadAttendees(): Attendee[] {
  const parsed = readJson<Attendee[]>(CLUB_KEYS.attendees, defaultAttendees)
  return Array.isArray(parsed) ? parsed : defaultAttendees
}

export function saveAttendees(attendees: Attendee[]): void {
  writeJson(CLUB_KEYS.attendees, attendees)
}

export function loadRecruitmentConfig(): RecruitmentConfig {
  return readJson<RecruitmentConfig>(CLUB_KEYS.recruitment, defaultRecruitmentConfig)
}

export function saveRecruitmentConfig(config: RecruitmentConfig): void {
  writeJson(CLUB_KEYS.recruitment, config)
}

export function loadClubBroadcast(): ClubBroadcast {
  return readJson<ClubBroadcast>(CLUB_KEYS.clubUpdates, defaultBroadcast)
}

export function saveClubBroadcast(broadcast: ClubBroadcast): void {
  writeJson(CLUB_KEYS.clubUpdates, broadcast)
}

export function loadOpportunities(): OpportunityListing[] {
  const parsed = readJson<OpportunityListing[]>(CLUB_KEYS.opportunities, featuredOpportunities)
  return Array.isArray(parsed) ? parsed : featuredOpportunities
}

export function saveOpportunities(items: OpportunityListing[]): void {
  writeJson(CLUB_KEYS.opportunities, items)
}

export function loadAuditLog(): AdminAuditEntry[] {
  const parsed = readJson<AdminAuditEntry[]>(CLUB_KEYS.auditLog, [])
  return Array.isArray(parsed) ? parsed : []
}

export function appendAuditLog(
  entry: Omit<AdminAuditEntry, 'id' | 'timestamp'>,
): AdminAuditEntry[] {
  const current = loadAuditLog()
  const next: AdminAuditEntry[] = [
    {
      ...entry,
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    },
    ...current,
  ].slice(0, 40)
  writeJson(CLUB_KEYS.auditLog, next)
  return next
}

export const defaultWebhookConfig: WebhookConfig = {
  discordUrl: '',
  slackUrl: '',
  notifyOnProposal: true,
  notifyOnEventPublish: false,
}

export function loadWebhookConfig(): WebhookConfig {
  return readJson<WebhookConfig>(CLUB_KEYS.webhooks, defaultWebhookConfig)
}

export function saveWebhookConfig(config: WebhookConfig): void {
  writeJson(CLUB_KEYS.webhooks, config)
}

export async function dispatchClubWebhook(text: string): Promise<void> {
  const cfg = loadWebhookConfig()
  const targets: { url: string; body: Record<string, string> }[] = []
  if (cfg.discordUrl.trim()) targets.push({ url: cfg.discordUrl.trim(), body: { content: text } })
  if (cfg.slackUrl.trim()) targets.push({ url: cfg.slackUrl.trim(), body: { text } })

  await Promise.allSettled(
    targets.map((t) =>
      fetch(t.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(t.body),
      }),
    ),
  )
}

export function defaultEventOps(): EventOpsData {
  return {
    venueConfirmed: false,
    refreshmentsReady: false,
    speakersConfirmed: false,
    avTested: false,
    budgetItems: [],
  }
}

export function loadEventOpsMap(): Record<string, EventOpsData> {
  return readJson<Record<string, EventOpsData>>(CLUB_KEYS.eventOps, {})
}

export function saveEventOpsMap(map: Record<string, EventOpsData>): void {
  writeJson(CLUB_KEYS.eventOps, map)
}

export const defaultAdminAccess: AdminAccessProfile = {
  tier: 'super_admin',
  pod: 'All Pods',
}

export function loadAdminAccess(): AdminAccessProfile {
  return readJson<AdminAccessProfile>(CLUB_KEYS.adminAccess, defaultAdminAccess)
}

export function saveAdminAccess(profile: AdminAccessProfile): void {
  writeJson(CLUB_KEYS.adminAccess, profile)
}

export const defaultTeamMembers: ClubTeamMember[] = [
  {
    id: 'tm-1',
    name: 'Aarav Mehta',
    email: 'aarav@innovanta.org',
    team: 'Technology & AI',
    roleTitle: 'AI Systems Lead',
    isLeader: true,
    status: 'Active',
  },
  {
    id: 'tm-2',
    name: 'Diya Kulkarni',
    email: 'diya@innovanta.org',
    team: 'Technology & AI',
    roleTitle: 'Full-Stack Builder',
    isLeader: false,
    status: 'Active',
  },
  {
    id: 'tm-3',
    name: 'Rohan Nair',
    email: 'rohan@innovanta.org',
    team: 'Innovation & Projects',
    roleTitle: 'Projects Pod Lead',
    isLeader: true,
    status: 'Active',
  },
  {
    id: 'tm-4',
    name: 'Ananya Rao',
    email: 'ananya@innovanta.org',
    team: 'Events & Community',
    roleTitle: 'Community & Events Lead',
    isLeader: true,
    status: 'Active',
  },
  {
    id: 'tm-5',
    name: 'Kabir Verma',
    email: 'kabir@innovanta.org',
    team: 'Research & Knowledge',
    roleTitle: 'Research Fellow',
    isLeader: true,
    status: 'Active',
  },
  {
    id: 'tm-6',
    name: 'Meera Iyer',
    email: 'meera@innovanta.org',
    team: 'Partnerships & Outreach',
    roleTitle: 'Outreach Coordinator',
    isLeader: true,
    status: 'Onboarding',
  },
]

export function loadTeamMembers(): ClubTeamMember[] {
  const parsed = readJson<ClubTeamMember[]>(CLUB_KEYS.teamMembers, defaultTeamMembers)
  return Array.isArray(parsed) ? parsed : defaultTeamMembers
}

export function saveTeamMembers(members: ClubTeamMember[]): void {
  writeJson(CLUB_KEYS.teamMembers, members)
}
