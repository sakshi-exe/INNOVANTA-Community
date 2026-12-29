import { lazy, Suspense, useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  FolderGit2,
  ImagePlus,
  LayoutDashboard,
  Mail,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  QrCode,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  canCheckInAttendee,
  generateTicketCode,
  getAttendeeCheckInStatusBadge,
  isAttendeeTicketActive,
  toAttendee,
  type Attendee,
} from '../../data/attendees'
import { communityDepartments, type OpenRole } from '../../data/communityDepartments'
import {
  type PastEventHighlight,
  type RegistrationStatus,
  type UpcomingEvent,
} from '../../data/events'
import {
  type OpportunityListing,
  type OpportunityStatus,
} from '../../data/opportunities'
import {
  type ProjectItem,
  type ProjectStatus,
  type ProjectSubmission,
} from '../../data/projects'
import type { RecruitmentState } from '../../data/recruitmentStatus'
import { recordSharedAuditLog, syncSharedAuditLogs } from '../../lib/adminAudit'
import {
  ADMIN_AUDIT_UPDATED_EVENT,
  AUDIT_RETENTION_DAYS,
  AUDIT_RETENTION_MS,
  CLUB_KEYS,
  defaultEventOps,
  defaultTeamMembers,
  loadAttendees,
  loadAuditLog,
  loadClubBroadcast,
  loadEventOpsMap,
  loadNewsletterSubscribers,
  loadOpenRoles,
  loadOpportunities,
  loadPastEvents,
  loadProjects,
  loadRecruitmentConfig,
  loadSubmissions,
  loadTeamMembers,
  loadTeams,
  loadUpcomingEvents,
  saveAttendees,
  saveAuditLog,
  saveClubBroadcast,
  saveEventOpsMap,
  saveNewsletterSubscribers,
  saveOpenRoles,
  saveOpportunities,
  savePastEvents,
  saveProjects,
  saveRecruitmentConfig,
  saveSubmissions,
  saveUpcomingEvents,
  type AdminAuditEntry,
  type ClubBroadcast,
  type ClubTeam,
  type ClubTeamMember,
  type EventBudgetItem,
  type EventOpsData,
  type NewsletterSubscriber,
  type RecruitmentConfig,
} from '../../lib/clubStore'
import { uploadEventImage } from '../../lib/imageUpload'
import {
  downloadCoreTeamExcelTemplate,
  memberIdentityKeys,
  mergeTeamMembers,
  parseTeamExcelFile,
} from '../../lib/teamExcel'
import {
  assignTeamLeader,
  createCommunityMember,
  createCommunityTeam,
  deleteCommunityMember,
  deleteCommunityTeam,
  deleteOutdatedCommunityMembers,
  ensureCommunityTeamsExist,
  fetchAdminCommunityMembers,
  fetchCommunityTeams,
  mergeImportedCommunityMembers,
  replaceAllCommunityMembers,
  updateCommunityMember,
  updateCommunityTeam,
} from '../../lib/communityMembers'
import { isSupabaseConfigured } from '../../lib/supabase'
import {
  createEventInSupabase,
  createOpportunityInSupabase,
  createProjectInSupabase,
  deleteAttendeeInSupabase,
  deleteCollaborationEnquiryInSupabase,
  deleteContactEnquiryInSupabase,
  deleteEventInSupabase,
  deleteOpportunityInSupabase,
  deleteProjectInSupabase,
  fetchCollaborationEnquiriesFromSupabase,
  fetchContactEnquiriesFromSupabase,
  loadAllPublicFromSupabase,
  updateCollaborationEnquiryStatusInSupabase,
  updateContactEnquiryStatusInSupabase,
  updateEventFeeInSupabase,
  updateEventStatusInSupabase,
  updateOpportunityStatusInSupabase,
  updateProjectStatusInSupabase,
} from '../../lib/adminSync'
import type { EnquiryStatus, Tables } from '../../lib/database.types'
import { fetchAdminEvents } from '../../lib/adminData'
import {
  buildEventEditDraft,
  updateEventInSupabase,
  validateAndBuildEventUpdatePayload,
  type EventEditDraft,
} from '../../lib/eventEditing'
const AdminEventEditModal = lazy(() =>
  import('./AdminEventEditModal').then((m) => ({ default: m.AdminEventEditModal })),
)
import {
  checkInEventAttendee,
  fetchEventRegistrations,
  reviewEventUpiPayment,
  saveEventMedia,
  setEventAttendeeCheckIn,
} from '../../lib/publicData'
import {
  formatInrFromPaise,
  OFFICIAL_EVENT_PAYEE_NAME,
  OFFICIAL_EVENT_UPI_ID,
  type EventFeesMap,
} from '../../lib/upiPayments'
import {
  fetchNotices,
  loadLocalNotices,
  saveNotices,
  type NoticeCategory,
  type NoticeItem,
} from '../../lib/noticeBoard'
import {
  deleteNewsletterSubscriberFromSupabase,
  deleteProjectSubmissionFromSupabase,
  fetchAllSiteSettings,
  fetchNewsletterSubscribersFromSupabase,
  fetchProjectSubmissionsFromSupabase,
  saveSiteSetting,
  updateProjectSubmissionStatusInSupabase,
} from '../../lib/siteSettings'
import {
  resetAllSiteFeatureFlags,
  setSiteFeatureFlag,
  SITE_FEATURE_CATALOG,
  useSiteControl,
  type SiteFeatureKey,
  type SiteFeatureSource,
} from '../../lib/siteControl'
import {
  clearSiteErrors,
  formatDiagnosticsReport,
  runSiteHealthChecks,
  useSiteErrors,
  type HealthCheckResult,
} from '../../lib/siteDiagnostics'
import { sanitizeHttpUrl } from '../../lib/formSecurity'
import { useAuth } from '../../auth/AuthProvider'
import { resolveAdminAccess } from '../../auth/identity'
import {
  adminListEventCertificates,
  buildCertificateVerificationUrl,
  reissueEventCertificate,
  revokeEventCertificate,
  type AdminParticipantCertificate,
} from '../../lib/certificates'
import { BrandLogo } from '../BrandLogo'
import { CertificateCard } from '../CertificateCard'
import { CheckInDesk } from '../CheckInDesk'
import '../SubpagesAndModals.css'
import './admin.css'

type StudioTab =
  | 'overview'
  | 'notices'
  | 'events'
  | 'checkin'
  | 'certificates'
  | 'projects'
  | 'teams'
  | 'opportunities'
  | 'enquiries'
  | 'controls'

const STUDIO_TABS: { id: StudioTab; label: string; group: 'ops' | 'system'; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', group: 'ops', icon: LayoutDashboard },
  { id: 'notices', label: 'Notices', group: 'ops', icon: Megaphone },
  { id: 'events', label: 'Events', group: 'ops', icon: CalendarDays },
  { id: 'checkin', label: 'Check-In', group: 'ops', icon: QrCode },
  { id: 'certificates', label: 'Certificates', group: 'ops', icon: Award },
  { id: 'projects', label: 'Projects', group: 'ops', icon: FolderGit2 },
  { id: 'teams', label: 'Teams', group: 'ops', icon: Users },
  { id: 'opportunities', label: 'Opportunities', group: 'ops', icon: Briefcase },
  { id: 'enquiries', label: 'Enquiries', group: 'ops', icon: Mail },
  { id: 'controls', label: 'Site Controls', group: 'system', icon: Settings2 },
]

const NEXT_EVENT_STATUS: Record<RegistrationStatus, RegistrationStatus> = {
  OPEN: 'COMING SOON',
  'COMING SOON': 'CLOSED',
  CLOSED: 'OPEN',
}

const NEXT_PROJECT_STATUS: Record<ProjectStatus, ProjectStatus> = {
  'In progress': 'Prototype',
  Prototype: 'Shipped',
  Shipped: 'In progress',
}

const NEXT_OPP_STATUS: Record<OpportunityStatus, OpportunityStatus> = {
  open: 'pending',
  pending: 'closed',
  closed: 'open',
}

function CollapsiblePanel({
  eyebrow,
  title,
  summary,
  icon,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  className = '',
  style,
  children,
}: {
  eyebrow: string
  title: string
  summary?: string
  icon?: ReactNode
  defaultOpen?: boolean
  open?: boolean
  onToggle?: (next: boolean) => void
  className?: string
  style?: CSSProperties
  children: ReactNode
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen)
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen
  const handleToggle = () => {
    const next = !open
    if (onToggle) onToggle(next)
    else setInternalOpen(next)
  }
  return (
    <section className={`studio-panel studio-collapsible ${open ? 'is-open' : 'is-collapsed'} ${className}`} style={style}>
      <button
        type="button"
        className="studio-collapse-trigger"
        onClick={handleToggle}
        aria-expanded={open}
      >
        <div className="studio-collapse-meta">
          <span className="eyebrow">{eyebrow}</span>
          <div className="studio-collapse-title-row">
            <h2>{title}</h2>
            {summary && <span className="studio-collapse-badge">{summary}</span>}
          </div>
        </div>
        <span className="studio-collapse-action">
          {icon}
          <ChevronDown
            size={18}
            strokeWidth={1.75}
            className={`studio-chevron ${open ? 'is-rotated' : ''}`}
            aria-hidden="true"
          />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div className="studio-collapse-body">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

export function AdminCommandCenter() {
  const { user: authUser } = useAuth()
  const siteFlags = useSiteControl()
  const [siteControlBusyKey, setSiteControlBusyKey] = useState<string | null>(null)
  const siteErrors = useSiteErrors()
  const [healthChecks, setHealthChecks] = useState<HealthCheckResult[]>([])
  const [healthRunning, setHealthRunning] = useState(false)
  const [expandedErrorId, setExpandedErrorId] = useState<string | null>(null)
  const [tab, setTab] = useState<StudioTab>('overview')
  const [upcoming, setUpcoming] = useState<UpcomingEvent[]>(loadUpcomingEvents)
  const [past, setPast] = useState<PastEventHighlight[]>(loadPastEvents)
  const [projects, setProjects] = useState<ProjectItem[]>(loadProjects)
  const [submissions, setSubmissions] = useState<ProjectSubmission[]>(loadSubmissions)
  const [attendees, setAttendees] = useState<Attendee[]>(loadAttendees)
  const [broadcast, setBroadcast] = useState<ClubBroadcast>(loadClubBroadcast)
  const [recruitment, setRecruitment] = useState<RecruitmentConfig>(loadRecruitmentConfig)
  const [opportunities, setOpportunities] = useState<OpportunityListing[]>(loadOpportunities)
  const [openRoles, setOpenRoles] = useState<OpenRole[]>(loadOpenRoles)
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>(loadNewsletterSubscribers)
  const [teams, setTeams] = useState<ClubTeam[]>(() =>
    isSupabaseConfigured() ? [] : loadTeams(),
  )
  const [newTeamTitle, setNewTeamTitle] = useState('')
  const [newTeamDesc, setNewTeamDesc] = useState('')
  const [teamMgmtError, setTeamMgmtError] = useState('')
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null)
  const [editingTeamTitle, setEditingTeamTitle] = useState('')
  const [editingTeamDesc, setEditingTeamDesc] = useState('')
  const [savingTeamId, setSavingTeamId] = useState<string | null>(null)
  const [teamMembers, setTeamMembers] = useState<ClubTeamMember[]>(() =>
    isSupabaseConfigured() ? [] : loadTeamMembers(),
  )
  const [teamLoading, setTeamLoading] = useState(() => isSupabaseConfigured())
  const [rosterError, setRosterError] = useState('')
  const [teamFilter, setTeamFilter] = useState<string>('All Teams')
  const [teamSearch, setTeamSearch] = useState('')
  const [tmName, setTmName] = useState('')
  const [tmEmail, setTmEmail] = useState('')
  const [tmTeam, setTmTeam] = useState<string>(() => loadTeams()[0]?.title ?? communityDepartments[0].title)
  const [tmRole, setTmRole] = useState('')
  const [tmLeader, setTmLeader] = useState(false)
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null)
  const [editingDraft, setEditingDraft] = useState<ClubTeamMember | null>(null)
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null)
  const [teamExcelError, setTeamExcelError] = useState('')
  const [teamExcelInfo, setTeamExcelInfo] = useState('')
  const [teamExcelUploading, setTeamExcelUploading] = useState(false)
  const [teamExcelMode, setTeamExcelMode] = useState<'replace' | 'merge'>('replace')
  const [pendingExcelImport, setPendingExcelImport] = useState<{
    fileName: string
    sheetName: string
    members: ClubTeamMember[]
    skippedRows: number
    duplicateRows: number
    mode: 'replace' | 'merge'
    added: number
    updated: number
  } | null>(null)
  const [tmError, setTmError] = useState('')
  const [auditLog, setAuditLog] = useState<AdminAuditEntry[]>(loadAuditLog)
  const [auditAreaFilter, setAuditAreaFilter] = useState<'All' | AdminAuditEntry['area']>('All')
  const [auditActorFilter, setAuditActorFilter] = useState<string>('All')
  const [adminCertificates, setAdminCertificates] = useState<AdminParticipantCertificate[]>([])
  const [certificatesLoading, setCertificatesLoading] = useState(false)
  const [certificatesError, setCertificatesError] = useState('')
  const [certSearch, setCertSearch] = useState('')
  const [certStatusFilter, setCertStatusFilter] = useState<'all' | 'issued' | 'revoked'>('all')
  const [certBusyId, setCertBusyId] = useState<string | null>(null)
  const [previewCertificate, setPreviewCertificate] = useState<AdminParticipantCertificate | null>(null)
  const [auditNowMs, setAuditNowMs] = useState<number>(() => Date.now())
  const [eventOpsMap, setEventOpsMap] = useState<Record<string, EventOpsData>>(loadEventOpsMap)
  const [budgetEventId, setBudgetEventId] = useState<string>(upcoming[0]?.id ?? '')
  const [budgetPanelOpen, setBudgetPanelOpen] = useState(false)
  const budgetPanelRef = useRef<HTMLDivElement>(null)
  const [budgetLabel, setBudgetLabel] = useState('')
  const [budgetCategory, setBudgetCategory] = useState<EventBudgetItem['category']>('Venue')
  const [budgetEstimated, setBudgetEstimated] = useState('')
  const [budgetActual, setBudgetActual] = useState('')
  const [budgetSponsor, setBudgetSponsor] = useState('')
  const [notices, setNotices] = useState<NoticeItem[]>(loadLocalNotices)
  const [eventFees, setEventFees] = useState<EventFeesMap>({})
  const [verifyingPaymentId, setVerifyingPaymentId] = useState<string | null>(null)
  const [checkingInId, setCheckingInId] = useState<string | null>(null)
  const [paymentReviewFilter, setPaymentReviewFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>('all')
  const [paymentsLoading, setPaymentsLoading] = useState(false)
  const [paymentsError, setPaymentsError] = useState('')
  const [savingFeeEventId, setSavingFeeEventId] = useState<string | null>(null)
  const [adminEventRows, setAdminEventRows] = useState<Tables<'events'>[]>([])
  const [editingEventModal, setEditingEventModal] = useState<{
    draft: EventEditDraft
    row?: Tables<'events'> | null
  } | null>(null)
  const [noticeTitle, setNoticeTitle] = useState('')
  const [noticeCategory, setNoticeCategory] = useState<NoticeCategory>('Announcement')
  const [noticeBody, setNoticeBody] = useState('')
  const [noticePinned, setNoticePinned] = useState(false)
  const [noticeExpiresAt, setNoticeExpiresAt] = useState('')
  const [noticeCtaLabel, setNoticeCtaLabel] = useState('')
  const [noticeCtaPath, setNoticeCtaPath] = useState('')
  const [contactEnquiries, setContactEnquiries] = useState<Tables<'contact_enquiries'>[]>([])
  const [collabEnquiries, setCollabEnquiries] = useState<Tables<'collaboration_enquiries'>[]>([])

  const [toast, setToast] = useState('')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3800)
    return () => window.clearTimeout(timer)
  }, [toast])
  const [checkInModalOpen, setCheckInModalOpen] = useState(false)

  // Event creator state
  const [evName, setEvName] = useState('')
  const [evDate, setEvDate] = useState('')
  const [evCalDate, setEvCalDate] = useState('')
  const [evTime, setEvTime] = useState('')
  const [evFormat, setEvFormat] = useState<'In-Person' | 'Online' | 'Hybrid'>('In-Person')
  const [evVenue, setEvVenue] = useState('')
  const [evDeadline, setEvDeadline] = useState('')
  const [evEntryFee, setEvEntryFee] = useState('0')
  const [evStatus, setEvStatus] = useState<RegistrationStatus>('OPEN')
  const [evPosterImage, setEvPosterImage] = useState('')
  const [evDesc, setEvDesc] = useState('')
  const [evUploading, setEvUploading] = useState(false)

  // Past gallery upload state
  const [galleryEventId, setGalleryEventId] = useState(past[0]?.id ?? '')
  const [galleryCaption, setGalleryCaption] = useState('')
  const [galleryUrl, setGalleryUrl] = useState('')

  // Project creator state
  const [projTitle, setProjTitle] = useState('')
  const [projTrack, setProjTrack] = useState('Technology & AI')
  const [projStatus, setProjStatus] = useState<ProjectStatus>('In progress')
  const [projSummary, setProjSummary] = useState('')
  const [projRepo, setProjRepo] = useState('')

  // Opportunity creator state
  const [oppTitle, setOppTitle] = useState('')
  const [oppOrg, setOppOrg] = useState('')
  const [oppCategory, setOppCategory] = useState('Internships')
  const [oppDeadline, setOppDeadline] = useState('')
  const [oppEligibility, setOppEligibility] = useState('Open to INNOVANTA members')
  const [oppUrl, setOppUrl] = useState('')
  const [oppDesc, setOppDesc] = useState('')

  const supabaseReady = isSupabaseConfigured()
  const { profile, user, configured, error: authError } = useAuth()
  const adminAccess = resolveAdminAccess({ configured, error: authError, user, profile })
  const adminEmail = user?.email ?? ''
  const isSuperAdmin = adminAccess.allowed
  const actor = profile?.full_name || adminEmail || 'Admin'
  const canManageEvents = isSuperAdmin
  const canManageProjects = isSuperAdmin
  const teamSelectOptions = supabaseReady
    ? teams.map((team) => team.title)
    : Array.from(
        new Set([...teams.map((team) => team.title), ...communityDepartments.map((d) => d.title)]),
      )

  useEffect(() => {
    if (!supabaseReady) return
    let active = true
    void Promise.all([fetchCommunityTeams(), fetchAdminCommunityMembers()])
      .then(([teamRows, memberRows]) => {
        if (active) {
          setTeams(teamRows)
          if (!teamRows.some((t) => t.title === tmTeam)) {
            setTmTeam(teamRows[0]?.title ?? '')
          }
          setTeamMembers(memberRows)
          setRosterError('')
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setRosterError(
            caught instanceof Error
              ? caught.message
              : 'Could not load community teams or members from Supabase.',
          )
        }
      })
      .finally(() => {
        if (active) setTeamLoading(false)
      })
    return () => {
      active = false
    }
  }, [supabaseReady, tmTeam])

  const scopedUpcoming = upcoming
  const scopedProjects = projects
  const scopedSubmissions = submissions

  const getEventOps = (eventId: string): EventOpsData => {
    return eventOpsMap[eventId] ?? defaultEventOps()
  }

  const updateEventOps = (eventId: string, updater: (cur: EventOpsData) => EventOpsData) => {
    const cur = getEventOps(eventId)
    const next = { ...eventOpsMap, [eventId]: updater(cur) }
    setEventOpsMap(next)
    saveEventOpsMap(next)
  }

  const handleAddBudgetItem = (e: FormEvent) => {
    e.preventDefault()
    const targetId = (upcoming.find((ev) => ev.id === budgetEventId) ?? upcoming[0])?.id
    if (!targetId || !budgetLabel.trim()) return
    const item: EventBudgetItem = {
      id: `b-${Date.now()}`,
      label: budgetLabel.trim(),
      category: budgetCategory,
      estimated: Number(budgetEstimated) || 0,
      actual: Number(budgetActual) || 0,
      sponsor: budgetSponsor.trim(),
      paid: false,
    }
    updateEventOps(targetId, (cur) => ({
      ...cur,
      budgetItems: [...cur.budgetItems, item],
    }))
    setBudgetLabel('')
    setBudgetEstimated('')
    setBudgetActual('')
    setBudgetSponsor('')
    notify(`Added budget item "${item.label}"`, 'Events', `Added budget item: ${item.label}`)
  }

  const formatSourceLabel = (source: SiteFeatureSource): string => {
    if (source === 'env') return 'Env'
    if (source === 'supabase') return 'Supabase'
    if (source === 'local') return 'Local'
    return 'Default'
  }

  const handleToggleSiteFlag = async (key: SiteFeatureKey, label: string) => {
    const current = siteFlags[key]
    if (current.source === 'env') {
      setToast(`${label} is locked off by an environment kill switch.`)
      return
    }
    const nextEnabled = !current.enabled
    setSiteControlBusyKey(key)
    try {
      const { syncedRemote } = await setSiteFeatureFlag(key, nextEnabled, user?.id)
      const modeWord = key === 'maintenanceMode'
        ? nextEnabled ? 'activated' : 'deactivated'
        : nextEnabled ? 'enabled' : 'disabled'
      notify(
        `${label} ${modeWord}${syncedRemote ? ' (synced to Supabase)' : ' (saved locally)'}`,
        'Club',
        `Site Control: ${label} -> ${nextEnabled ? 'ON' : 'OFF'}`,
      )
    } finally {
      setSiteControlBusyKey(null)
    }
  }

  const handleResetSiteFlags = async () => {
    setSiteControlBusyKey('__reset__')
    try {
      const { syncedRemote } = await resetAllSiteFeatureFlags(user?.id)
      notify(
        `Reset all Site Control flags to defaults${syncedRemote ? ' (synced to Supabase)' : ''}`,
        'Club',
        'Site Control: reset all flags to defaults',
      )
    } finally {
      setSiteControlBusyKey(null)
    }
  }

  const handleRunHealthChecks = async () => {
    setHealthRunning(true)
    try {
      const checks = await runSiteHealthChecks()
      setHealthChecks(checks)
      const failures = checks.filter((c) => c.status === 'fail').length
      const warnings = checks.filter((c) => c.status === 'warn').length
      setToast(
        failures > 0
          ? `Health check found ${failures} failure(s) and ${warnings} warning(s).`
          : warnings > 0
            ? `Health check passed with ${warnings} warning(s).`
            : `All ${checks.length} system & function checks passed.`,
      )
    } finally {
      setHealthRunning(false)
    }
  }

  const handleQuickDisableFeature = async (feature: SiteFeatureKey) => {
    const meta = SITE_FEATURE_CATALOG.find((item) => item.key === feature)
    if (!meta) return
    if (siteFlags[feature].source === 'env') {
      setToast(`${meta.label} is already disabled by environment variable.`)
      return
    }
    if (!siteFlags[feature].enabled) {
      setToast(`${meta.label} is already disabled.`)
      return
    }
    setSiteControlBusyKey(feature)
    try {
      const { syncedRemote } = await setSiteFeatureFlag(feature, false, user?.id)
      notify(
        `Disabled ${meta.label}${syncedRemote ? ' (synced to Supabase)' : ' (saved locally)'}`,
        'Club',
        `Site Control quick-kill: ${meta.label} -> OFF`,
      )
    } finally {
      setSiteControlBusyKey(null)
    }
  }

  const handleCopyDiagnosticsReport = async () => {
    try {
      await navigator.clipboard.writeText(formatDiagnosticsReport(siteErrors, healthChecks))
      setToast('Copied diagnostics & error report to clipboard')
    } catch {
      setToast('Could not copy report to clipboard')
    }
  }

  const handleClearSiteErrors = () => {
    clearSiteErrors()
    setExpandedErrorId(null)
    setToast('Cleared recorded runtime errors')
  }

  useEffect(() => {
    if (!supabaseReady) return
    let active = true
    if (isSuperAdmin) {
      void fetchAdminEvents()
        .then((rows) => {
          if (active) setAdminEventRows(rows)
        })
        .catch(() => {})
    }
    void loadAllPublicFromSupabase({ includeRegistrations: true })
      .then((catalog) => {
        if (!active || !catalog) return
        setUpcoming(catalog.upcoming)
        setPast(catalog.past)
        setProjects(catalog.projects)
        setOpportunities(catalog.opportunities)
        setAttendees(catalog.attendees)
        setEventFees((prev) => {
          const merged: EventFeesMap = { ...prev }
          for (const ev of catalog.upcoming) {
            if ((ev.entryFeePaise ?? 0) > 0) {
              merged[ev.id] = { feeInr: Math.round((ev.entryFeePaise ?? 0) / 100) }
            }
          }
          return merged
        })
      })
      .catch((caught) => {
        if (active) {
          setToast(caught instanceof Error ? caught.message : 'Failed to load live Supabase catalog')
        }
      })

    void Promise.all([
      fetchAllSiteSettings().catch(() => null),
      fetchProjectSubmissionsFromSupabase().catch(() => null),
      fetchNewsletterSubscribersFromSupabase().catch(() => null),
      fetchNotices().catch(() => null),
      fetchContactEnquiriesFromSupabase().catch(() => null),
      fetchCollaborationEnquiriesFromSupabase().catch(() => null),
    ]).then(([settingsBundle, remoteSubs, remoteSubscribers, remoteNotices, remoteContacts, remoteCollabs]) => {
      if (!active) return
      if (remoteContacts) setContactEnquiries(remoteContacts)
      if (remoteCollabs) setCollabEnquiries(remoteCollabs)
      if (remoteNotices) {
        setNotices(remoteNotices)
      }
      if (settingsBundle?.club_broadcast) {
        setBroadcast(settingsBundle.club_broadcast)
        saveClubBroadcast(settingsBundle.club_broadcast)
      }
      if (settingsBundle?.recruitment_config) {
        setRecruitment(settingsBundle.recruitment_config)
        saveRecruitmentConfig(settingsBundle.recruitment_config)
      }
      if (settingsBundle?.open_roles) {
        setOpenRoles(settingsBundle.open_roles)
        saveOpenRoles(settingsBundle.open_roles)
      }
      if (settingsBundle?.event_fees) {
        setEventFees(settingsBundle.event_fees)
      }
      if (remoteSubs && remoteSubs.length > 0) {
        setSubmissions(remoteSubs)
        saveSubmissions(remoteSubs)
      }
      if (remoteSubscribers && remoteSubscribers.length > 0) {
        setSubscribers(remoteSubscribers)
        saveNewsletterSubscribers(remoteSubscribers)
      }
    })
    return () => {
      active = false
    }
  }, [supabaseReady, isSuperAdmin])

  const eventCatalogRef = useRef({ upcoming, past })
  useEffect(() => {
    eventCatalogRef.current = { upcoming, past }
  }, [upcoming, past])

  useEffect(() => {
    if (!supabaseReady || !isSuperAdmin) return
    let active = true
    void (async () => {
      await Promise.resolve()
      if (!active) return
      setPaymentsLoading(true)
      setPaymentsError('')
      try {
        const records = await fetchEventRegistrations()
        if (!active) return
        const { upcoming: curUpcoming, past: curPast } = eventCatalogRef.current
        setAttendees(
          records.map((record) => {
            const ev = [...curUpcoming, ...curPast].find((e) => e.id === record.event_id)
            return toAttendee(
              record,
              ev
                ? { id: ev.id, name: ev.name, date: ev.date, venue: 'venue' in ev ? ev.venue : '' }
                : undefined,
            )
          }),
        )
      } catch (caught: unknown) {
        if (active) {
          setPaymentsError(
            caught instanceof Error ? caught.message : 'Could not load event registrations and payments.',
          )
        }
      } finally {
        if (active) setPaymentsLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [supabaseReady, isSuperAdmin])

  useEffect(() => {
    if (!supabaseReady || !isSuperAdmin || tab !== 'checkin') return
    let active = true
    const syncQueue = () => {
      void fetchEventRegistrations()
        .then((records) => {
          if (!active) return
          const { upcoming: curUpcoming, past: curPast } = eventCatalogRef.current
          setAttendees(
            records.map((record) => {
              const ev = [...curUpcoming, ...curPast].find((e) => e.id === record.event_id)
              return toAttendee(
                record,
                ev
                  ? { id: ev.id, name: ev.name, date: ev.date, venue: 'venue' in ev ? ev.venue : '' }
                  : undefined,
              )
            }),
          )
        })
        .catch(() => {})
    }
    syncQueue()
    const handleFocus = () => syncQueue()
    window.addEventListener('focus', handleFocus)
    const intervalId = window.setInterval(syncQueue, 10000)
    return () => {
      active = false
      window.removeEventListener('focus', handleFocus)
      window.clearInterval(intervalId)
    }
  }, [supabaseReady, isSuperAdmin, tab])

  useEffect(() => {
    if (!supabaseReady || !isSuperAdmin || (tab !== 'certificates' && tab !== 'checkin')) return
    let active = true
    if (tab === 'certificates') {
      setCertificatesLoading(true)
      setCertificatesError('')
    }
    void adminListEventCertificates()
      .then((rows) => {
        if (!active) return
        setAdminCertificates(rows)
        setCertificatesError('')
      })
      .catch((caught: unknown) => {
        if (active && tab === 'certificates') {
          setCertificatesError(
            caught instanceof Error ? caught.message : 'Certificates could not be loaded.',
          )
        }
      })
      .finally(() => {
        if (active && tab === 'certificates') {
          setCertificatesLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [supabaseReady, isSuperAdmin, tab])

  useEffect(() => {
    let active = true
    void syncSharedAuditLogs().then((entries) => {
      if (active) setAuditLog(entries)
    })

    const refreshFromStore = () => {
      const now = Date.now()
      setAuditNowMs(now)
      setAuditLog(loadAuditLog(now))
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === CLUB_KEYS.auditLog) {
        refreshFromStore()
      }
    }

    window.addEventListener(ADMIN_AUDIT_UPDATED_EVENT, refreshFromStore)
    window.addEventListener('storage', handleStorage)
    const cleanupTimer = window.setInterval(() => {
      refreshFromStore()
    }, 60_000)

    return () => {
      active = false
      window.removeEventListener(ADMIN_AUDIT_UPDATED_EVENT, refreshFromStore)
      window.removeEventListener('storage', handleStorage)
      window.clearInterval(cleanupTimer)
    }
  }, [supabaseReady])

  const notify = (msg: string, area: AdminAuditEntry['area'], action: string) => {
    setToast(msg)
    setAuditLog(
      recordSharedAuditLog({
        actor,
        ...(adminEmail ? { actorEmail: adminEmail.toLowerCase() } : {}),
        area,
        action,
      }),
    )
    setAuditNowMs(Date.now())
    window.setTimeout(() => setToast(''), 3200)
  }

  const pendingProposals = submissions.filter((s) => s.reviewStatus === 'Pending').length
  const checkedInCount = attendees.filter((a) => a.status === 'CHECKED_IN').length

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault()
    if (!evName.trim() || !evDate.trim()) return
    const draft: UpcomingEvent = {
      id: `evt-${Date.now()}`,
      name: evName.trim(),
      category: 'Community',
      posterTag: evDate.trim(),
      calendarDate: evCalDate || new Date().toISOString().slice(0, 10),
      date: evDate.trim(),
      time: evTime.trim() || 'Time to be announced',
      format: evFormat,
      venue: evVenue.trim() || 'Venue to be announced',
      description: evDesc.trim() || 'Details to be announced.',
      registrationDeadline: evDeadline.trim() || 'Closes 48 hours prior',
      entryFeePaise: Math.round(Math.max(0, Number(evEntryFee) || 0) * 100),
      status: evStatus,
      posterImage: evPosterImage.trim() || undefined,
      registrationPlatform: 'Official Registration Portal',
    }
    try {
      const created = supabaseReady
        ? await createEventInSupabase(draft, authUser?.id)
        : draft
      const next = [created, ...upcoming]
      setUpcoming(next)
      saveUpcomingEvents(next)
      setEvName('')
      setEvDate('')
      setEvCalDate('')
      setEvTime('')
      setEvVenue('')
      setEvDeadline('')
      setEvEntryFee('0')
      setEvPosterImage('')
      setEvDesc('')
      notify(`Published "${created.name}" to Events`, 'Events', `Created event: ${created.name}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to publish event to Supabase')
    }
  }

  const openEditEventModal = (source: Tables<'events'> | UpcomingEvent | PastEventHighlight) => {
    const matchedRow =
      'date_label' in source
        ? source
        : adminEventRows.find((row) => row.id === source.id) ?? null
    const draft = buildEventEditDraft(matchedRow ?? source)
    setEditingEventModal({ draft, row: matchedRow })
  }

  const handleSaveEditedEvent = async (
    draft: EventEditDraft,
    previousRow?: Tables<'events'> | null,
  ) => {
    if (!isSuperAdmin) {
      throw new Error('Only authorized administrators can edit events.')
    }
    const {
      update,
      resolvedDateLabel,
      resolvedCalendarDate,
      resolvedTimeDisplay,
      resolvedVenueDisplay,
    } = validateAndBuildEventUpdatePayload(draft, {
      previousPosterTag: previousRow?.poster_tag,
      previousDateLabel: previousRow?.date_label,
    })

    if (supabaseReady) {
      const savedRow = await updateEventInSupabase(draft.id, update, isSuperAdmin)
      setAdminEventRows((prev) => {
        const exists = prev.some((item) => item.id === savedRow.id)
        return exists
          ? prev.map((item) => (item.id === savedRow.id ? savedRow : item))
          : [savedRow, ...prev]
      })

      const freshCatalog = await loadAllPublicFromSupabase({ includeRegistrations: false }).catch(
        () => null,
      )
      if (freshCatalog) {
        setUpcoming(freshCatalog.upcoming)
        setPast(freshCatalog.past)
        saveUpcomingEvents(freshCatalog.upcoming)
        savePastEvents(freshCatalog.past)
      }
      setEventFees((prev) => ({
        ...prev,
        [savedRow.id]: { feeInr: Math.round((savedRow.entry_fee_paise ?? 0) / 100) },
      }))
      notify(
        `Updated "${savedRow.name}" (${savedRow.content_status})`,
        'Events',
        `Edited event "${savedRow.name}" (${savedRow.date_label}, ${savedRow.venue})`,
      )
      setEditingEventModal(null)
      return
    }

    // Local/demo fallback when Supabase is not configured
    const mappedStatus: RegistrationStatus =
      draft.registrationStatus === 'open'
        ? 'OPEN'
        : draft.registrationStatus === 'closed'
          ? 'CLOSED'
          : 'COMING SOON'
    const feePaise = update.entry_fee_paise ?? 0

    if (draft.registrationStatus === 'completed') {
      const updatedPast: PastEventHighlight = {
        id: draft.id,
        name: update.name ?? draft.name,
        calendarDate: resolvedCalendarDate,
        date: resolvedDateLabel,
        venue: resolvedVenueDisplay,
        description: update.description ?? draft.description,
        highlights: [],
        speakers: [],
        collaborators: [],
        communities: ['INNOVANTA'],
        outcomes: [],
        media: [],
      }
      const nextPast = past.some((p) => p.id === draft.id)
        ? past.map((p) => (p.id === draft.id ? { ...p, ...updatedPast, media: p.media, highlights: p.highlights, speakers: p.speakers, collaborators: p.collaborators, communities: p.communities, outcomes: p.outcomes } : p))
        : [updatedPast, ...past]
      const nextUp = upcoming.filter((u) => u.id !== draft.id)
      setPast(nextPast)
      setUpcoming(nextUp)
      savePastEvents(nextPast)
      saveUpcomingEvents(nextUp)
    } else {
      const nextUp: UpcomingEvent[] = upcoming.map((item) =>
        item.id === draft.id
          ? {
              ...item,
              name: update.name ?? item.name,
              category: update.category ?? item.category,
              shortDescription: update.short_description ?? undefined,
              description: update.description ?? item.description,
              calendarDate: resolvedCalendarDate,
              date: resolvedDateLabel,
              time: resolvedTimeDisplay,
              endTime: update.end_time ?? undefined,
              format: draft.format,
              venue: resolvedVenueDisplay,
              location: update.location ?? undefined,
              posterImage: update.poster_image ?? undefined,
              posterTag: update.poster_tag ?? resolvedDateLabel,
              registrationOpensAt: update.registration_opens_at ?? undefined,
              registrationDeadline: update.registration_deadline ?? undefined,
              capacity: update.capacity ?? undefined,
              entryFeePaise: feePaise,
              status: mappedStatus,
              contentStatus: draft.contentStatus,
            }
          : item,
      )
      setUpcoming(nextUp)
      saveUpcomingEvents(nextUp)
    }
    notify(
      `Updated "${draft.name.trim()}"`,
      'Events',
      `Edited event "${draft.name.trim()}"`,
    )
    setEditingEventModal(null)
  }

  const handleBannerUpload = async (file: File) => {
    setEvUploading(true)
    try {
      const url = await uploadEventImage(file)
      setEvPosterImage(url)
      notify('Event banner image ready', 'Events', 'Uploaded event banner')
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Banner upload failed')
    } finally {
      setEvUploading(false)
    }
  }

  const cycleEventStatus = async (id: string) => {
    const current = upcoming.find((ev) => ev.id === id)
    if (!current) return
    const nextStatus = NEXT_EVENT_STATUS[current.status]
    try {
      if (supabaseReady) {
        await updateEventStatusInSupabase(id, nextStatus)
      }
      const next = upcoming.map((ev) =>
        ev.id === id ? { ...ev, status: nextStatus } : ev,
      )
      setUpcoming(next)
      saveUpcomingEvents(next)
      notify(
        `${current.name} → ${nextStatus}`,
        'Events',
        `Changed ${current.name} status to ${nextStatus}`,
      )
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to update event status')
    }
  }

  const removeEvent = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}" from upcoming events?`)) return
    try {
      if (supabaseReady) {
        await deleteEventInSupabase(id)
      }
      const next = upcoming.filter((e) => e.id !== id)
      setUpcoming(next)
      saveUpcomingEvents(next)
      notify(`Removed "${name}"`, 'Events', `Deleted event: ${name}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to delete event')
    }
  }

  const removePastEvent = async (id: string, name: string) => {
    if (!window.confirm(`Delete past event "${name}" and all its gallery photos?`)) return
    try {
      if (supabaseReady) {
        await deleteEventInSupabase(id)
      }
      const next = past.filter((p) => p.id !== id)
      setPast(next)
      savePastEvents(next)
      notify(`Removed past event "${name}"`, 'Events', `Deleted past event: ${name}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to delete past event')
    }
  }

  const removePastEventPhoto = async (eventId: string, photoId: string, label: string) => {
    if (!window.confirm(`Delete photo "${label}" from gallery?`)) return
    const target = past.find((item) => item.id === eventId)
    const nextMedia = (target?.media ?? []).filter((m) => m.id !== photoId)
    try {
      if (supabaseReady) {
        await saveEventMedia(eventId, nextMedia)
      }
      const next = past.map((item) =>
        item.id === eventId ? { ...item, media: nextMedia } : item,
      )
      setPast(next)
      savePastEvents(next)
      notify(`Removed gallery photo "${label}"`, 'Events', `Deleted gallery photo: ${label}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to delete gallery photo')
    }
  }

  const handleAddGalleryPhoto = async (e: FormEvent) => {
    e.preventDefault()
    if (!galleryEventId || !galleryUrl.trim()) return
    const target = past.find((item) => item.id === galleryEventId)
    if (!target) return
    const newPhoto = {
      id: `photo-${Date.now()}`,
      type: 'photo' as const,
      url: galleryUrl.trim(),
      title: galleryCaption.trim() || target.name,
      caption: galleryCaption.trim() || `${target.name} moment`,
    }
    const nextMedia = [newPhoto, ...(target.media ?? [])]
    try {
      if (supabaseReady) {
        await saveEventMedia(galleryEventId, nextMedia)
      }
      const next = past.map((item) =>
        item.id === galleryEventId ? { ...item, media: nextMedia } : item,
      )
      setPast(next)
      savePastEvents(next)
      setGalleryUrl('')
      setGalleryCaption('')
      notify('Added photo to Past Events gallery', 'Events', 'Added gallery photo')
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to add gallery photo')
    }
  }

  const handleCreateNotice = async (e: FormEvent) => {
    e.preventDefault()
    if (!noticeTitle.trim() || !noticeBody.trim()) return
    const item: NoticeItem = {
      id: `notice-${Date.now()}`,
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      category: noticeCategory,
      pinned: noticePinned,
      ...(noticeExpiresAt.trim() ? { expiresAt: noticeExpiresAt.trim() } : {}),
      ...(noticeCtaLabel.trim() && noticeCtaPath.trim()
        ? { ctaLabel: noticeCtaLabel.trim(), ctaPath: noticeCtaPath.trim() }
        : {}),
      createdAt: new Date().toISOString(),
      authorName: actor,
    }
    try {
      const next = await saveNotices([item, ...notices], user?.id)
      setNotices(next)
      setNoticeTitle('')
      setNoticeBody('')
      setNoticePinned(false)
      setNoticeExpiresAt('')
      setNoticeCtaLabel('')
      setNoticeCtaPath('')
      notify(`Published notice "${item.title}"`, 'Club', `Published notice: ${item.title}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to publish notice')
    }
  }

  const handleTogglePinNotice = async (id: string) => {
    const target = notices.find((n) => n.id === id)
    if (!target) return
    try {
      const next = await saveNotices(
        notices.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)),
        user?.id,
      )
      setNotices(next)
      notify(
        `${target.pinned ? 'Unpinned' : 'Pinned'} notice "${target.title}"`,
        'Club',
        `${target.pinned ? 'Unpinned' : 'Pinned'} notice: ${target.title}`,
      )
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to update notice')
    }
  }

  const handleDeleteNotice = async (id: string, title: string) => {
    if (!window.confirm(`Delete notice "${title}"?`)) return
    try {
      const next = await saveNotices(
        notices.filter((n) => n.id !== id),
        user?.id,
      )
      setNotices(next)
      notify(`Deleted notice "${title}"`, 'Club', `Deleted notice: ${title}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to delete notice')
    }
  }

  const handleSaveBroadcast = (e: FormEvent) => {
    e.preventDefault()
    const next: ClubBroadcast = { ...broadcast, updatedAt: new Date().toISOString() }
    setBroadcast(next)
    saveClubBroadcast(next)
    if (supabaseReady) {
      void saveSiteSetting('club_broadcast', next, authUser?.id).catch((caught) => {
        setToast(caught instanceof Error ? caught.message : 'Failed to save announcement to Supabase')
      })
    }
    notify(
      next.active ? 'Club announcement published live' : 'Club announcement saved as draft',
      'Club',
      next.active ? `Published announcement: ${next.headline}` : 'Paused club announcement',
    )
  }

  const toggleRecruitmentState = (state: RecruitmentState) => {
    const openDepartments =
      state === 'open' ? communityDepartments.map((d) => d.title) : []
    const next = { ...recruitment, state, openDepartments }
    setRecruitment(next)
    saveRecruitmentConfig(next)
    if (supabaseReady) {
      void saveSiteSetting('recruitment_config', next, authUser?.id).catch((caught) => {
        setToast(caught instanceof Error ? caught.message : 'Failed to save recruitment status to Supabase')
      })
    }
    notify(
      `Recruitment set to ${state.toUpperCase()} for all teams`,
      'Club',
      `Cohort recruitment status -> ${state}`,
    )
  }

  const handleCreateProject = async (e: FormEvent) => {
    e.preventDefault()
    if (!projTitle.trim()) return
    const draft: ProjectItem = {
      id: `proj-${Date.now()}`,
      title: projTitle.trim(),
      track: projTrack.trim() || 'Innovation & Projects',
      status: projStatus,
      summary: projSummary.trim() || 'Student-led build in the INNOVANTA ecosystem.',
      repoUrl: sanitizeHttpUrl(projRepo),
      contributors: [{ id: `c-${Date.now()}`, name: actor, role: 'Project Lead' }],
    }
    try {
      const created = supabaseReady
        ? await createProjectInSupabase(draft, authUser?.id)
        : draft
      const next = [created, ...projects]
      setProjects(next)
      saveProjects(next)
      setProjTitle('')
      setProjSummary('')
      setProjRepo('')
      notify(`Added "${created.title}" to Projects`, 'Projects', `Created project: ${created.title}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to create project in Supabase')
    }
  }

  const approveSubmission = async (sub: ProjectSubmission) => {
    const draft: ProjectItem = {
      id: `proj-${Date.now()}`,
      title: sub.title,
      track: sub.kind || 'Collaboration',
      status: 'In progress',
      summary: sub.summary,
      repoUrl: sub.github,
      contributors: [
        {
          id: `c-${Date.now()}`,
          name: sub.proposerName,
          role: 'Proposer',
          linkedin: sub.linkedin,
          github: sub.github,
        },
      ],
    }
    try {
      const promoted = supabaseReady
        ? await createProjectInSupabase(draft, authUser?.id)
        : draft
      const nextProjects = [promoted, ...projects]
      const nextSubs = submissions.map((s) =>
        s.id === sub.id ? { ...s, reviewStatus: 'Approved' as const } : s,
      )
      if (supabaseReady) {
        await updateProjectSubmissionStatusInSupabase(sub.id, 'Approved').catch(() => {})
      }
      setProjects(nextProjects)
      saveProjects(nextProjects)
      setSubmissions(nextSubs)
      saveSubmissions(nextSubs)
      notify(`Approved & published "${sub.title}"`, 'Projects', `Approved proposal: ${sub.title}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to approve project in Supabase')
    }
  }

  const archiveSubmission = (id: string, title: string) => {
    const nextSubs = submissions.map((s) =>
      s.id === id ? { ...s, reviewStatus: 'Archived' as const } : s,
    )
    setSubmissions(nextSubs)
    saveSubmissions(nextSubs)
    if (supabaseReady) {
      void updateProjectSubmissionStatusInSupabase(id, 'Archived').catch(() => {})
    }
    notify(`Archived proposal "${title}"`, 'Projects', `Archived proposal: ${title}`)
  }

  const removeSubmission = (id: string, title: string) => {
    if (!window.confirm(`Delete proposal "${title}"?`)) return
    const nextSubs = submissions.filter((s) => s.id !== id)
    setSubmissions(nextSubs)
    saveSubmissions(nextSubs)
    if (supabaseReady) {
      void deleteProjectSubmissionFromSupabase(id).catch(() => {})
    }
    notify(`Deleted proposal "${title}"`, 'Projects', `Deleted proposal: ${title}`)
  }

  const removeProject = async (id: string, title: string) => {
    if (!window.confirm(`Delete project "${title}" from the catalog?`)) return
    try {
      if (supabaseReady) {
        await deleteProjectInSupabase(id)
      }
      const next = projects.filter((p) => p.id !== id)
      setProjects(next)
      saveProjects(next)
      notify(`Deleted project "${title}"`, 'Projects', `Deleted project: ${title}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to delete project')
    }
  }

  const cycleProjectStatus = async (id: string) => {
    const current = projects.find((p) => p.id === id)
    if (!current) return
    const nextStatus = NEXT_PROJECT_STATUS[current.status]
    try {
      if (supabaseReady) {
        await updateProjectStatusInSupabase(id, nextStatus)
      }
      const next = projects.map((p) =>
        p.id === id ? { ...p, status: nextStatus } : p,
      )
      setProjects(next)
      saveProjects(next)
      notify(`${current.title} → ${nextStatus}`, 'Projects', `Project ${current.title} -> ${nextStatus}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to update project status')
    }
  }

  const handleCreateOpportunity = async (e: FormEvent) => {
    e.preventDefault()
    if (!oppTitle.trim()) return
    const draft: OpportunityListing = {
      id: `opp-${Date.now()}`,
      title: oppTitle.trim(),
      organization: oppOrg.trim() || 'INNOVANTA Partner',
      category: oppCategory,
      description: oppDesc.trim() || 'Open opportunity shared via INNOVANTA Admin Studio.',
      eligibility: oppEligibility.trim() || 'Open to community members',
      deadline: oppDeadline.trim() || 'Rolling',
      applicationUrl: sanitizeHttpUrl(oppUrl) ?? null,
      status: 'open',
    }
    try {
      const created = supabaseReady
        ? await createOpportunityInSupabase(draft, authUser?.id)
        : draft
      const next = [created, ...opportunities]
      setOpportunities(next)
      saveOpportunities(next)
      setOppTitle('')
      setOppOrg('')
      setOppDeadline('')
      setOppUrl('')
      setOppDesc('')
      notify(`Published opportunity "${created.title}"`, 'Opportunities', `Added opportunity: ${created.title}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to publish opportunity')
    }
  }

  const cycleOppStatus = async (id: string) => {
    const current = opportunities.find((o) => o.id === id)
    if (!current) return
    const nextStatus = NEXT_OPP_STATUS[current.status]
    try {
      if (supabaseReady) {
        await updateOpportunityStatusInSupabase(id, nextStatus)
      }
      const next = opportunities.map((o) =>
        o.id === id ? { ...o, status: nextStatus } : o,
      )
      setOpportunities(next)
      saveOpportunities(next)
      notify('Updated opportunity status', 'Opportunities', `Cycled status for ${id}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to update opportunity status')
    }
  }

  const removeOpportunity = async (id: string, title: string) => {
    if (!window.confirm(`Delete opportunity "${title}"?`)) return
    try {
      if (supabaseReady) {
        await deleteOpportunityInSupabase(id)
      }
      const next = opportunities.filter((o) => o.id !== id)
      setOpportunities(next)
      saveOpportunities(next)
      notify(`Removed "${title}"`, 'Opportunities', `Deleted opportunity: ${title}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to delete opportunity')
    }
  }

  const removeAttendee = async (id: string, name: string) => {
    if (!window.confirm(`Delete attendee pass for "${name}"?`)) return
    try {
      if (supabaseReady) {
        await deleteAttendeeInSupabase(id)
      }
      const next = attendees.filter((a) => a.id !== id)
      setAttendees(next)
      saveAttendees(next)
      notify(`Removed attendee "${name}"`, 'Check-In', `Deleted attendee: ${name}`)
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Failed to delete attendee')
    }
  }

  const removeOpenRole = (id: string, roleTitle: string) => {
    if (!window.confirm(`Delete open position "${roleTitle}"?`)) return
    const next = openRoles.filter((r) => r.id !== id)
    setOpenRoles(next)
    saveOpenRoles(next)
    if (supabaseReady) {
      void saveSiteSetting('open_roles', next, authUser?.id).catch(() => {})
    }
    notify(`Removed open role "${roleTitle}"`, 'Club', `Deleted open role: ${roleTitle}`)
  }

  const removeSubscriber = (email: string) => {
    if (!window.confirm(`Remove subscriber "${email}"?`)) return
    const target = subscribers.find((s) => s.email === email)
    const next = subscribers.filter((s) => s.email !== email)
    setSubscribers(next)
    saveNewsletterSubscribers(next)
    if (supabaseReady && target?.id) {
      void deleteNewsletterSubscriberFromSupabase(target.id).catch(() => {})
    }
    notify(`Removed subscriber ${email}`, 'Club', `Deleted subscriber: ${email}`)
  }

  const removeAuditEntry = (id: string) => {
    const next = saveAuditLog(auditLog.filter((entry) => entry.id !== id))
    setAuditLog(next)
  }

  const clearAuditHistory = () => {
    if (!window.confirm(`Clear all ${auditLog.length} admin activity log entries?`)) return
    const next = saveAuditLog([])
    setAuditLog(next)
  }

  const resolveEventMeta = (eventId: string) => {
    const ev = [...upcoming, ...past].find((e) => e.id === eventId)
    return ev ? { id: ev.id, name: ev.name, date: ev.date, venue: 'venue' in ev ? ev.venue : '' } : undefined
  }

  const refreshAttendeePayments = async () => {
    if (!supabaseReady) return
    setPaymentsLoading(true)
    setPaymentsError('')
    try {
      const records = await fetchEventRegistrations()
      setAttendees(records.map((record) => toAttendee(record, resolveEventMeta(record.event_id))))
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : 'Failed to refresh payment review queue.'
      setPaymentsError(msg)
      setToast(msg)
    } finally {
      setPaymentsLoading(false)
    }
  }

  const handleSaveEventFee = async (ev: UpcomingEvent) => {
    const feeInr = Math.max(0, Math.round(eventFees[ev.id]?.feeInr ?? Math.round((ev.entryFeePaise ?? 0) / 100)))
    const feePaise = feeInr * 100
    setSavingFeeEventId(ev.id)
    try {
      const savedPaise = supabaseReady
        ? await updateEventFeeInSupabase(ev.id, feePaise)
        : feePaise
      setUpcoming((prev) =>
        prev.map((item) => (item.id === ev.id ? { ...item, entryFeePaise: savedPaise } : item)),
      )
      setEventFees((prev) => ({ ...prev, [ev.id]: { feeInr: Math.round(savedPaise / 100) } }))
      if (supabaseReady) {
        await saveSiteSetting('event_fees', { ...eventFees, [ev.id]: { feeInr: Math.round(savedPaise / 100) } }, authUser?.id).catch(() => {})
      }
      notify(
        savedPaise > 0 ? `Saved ₹${Math.round(savedPaise / 100)} UPI fee for ${ev.name}` : `Marked ${ev.name} as Free`,
        'Events',
        `Updated entry fee for ${ev.name} to ₹${Math.round(savedPaise / 100)}`,
      )
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Could not update event entry fee in Supabase.')
    } finally {
      setSavingFeeEventId(null)
    }
  }

  const handleReviewPayment = async (attendeeId: string, approve: boolean): Promise<Attendee> => {
    if (!supabaseReady) {
      throw new Error('Payment verification requires the connected Supabase database.')
    }

    const target = attendees.find((item) => item.id === attendeeId)
    if (
      approve &&
      target &&
      authUser?.email &&
      target.email.trim().toLowerCase() === authUser.email.trim().toLowerCase()
    ) {
      throw new Error('You cannot approve your own event payment. Another verified admin must review it.')
    }

    const record = await reviewEventUpiPayment(attendeeId, approve)
    const updated = toAttendee(record, resolveEventMeta(record.event_id))
    setAttendees((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    await refreshAttendeePayments()

    notify(
      approve ? `Payment verified & ticket activated for ${updated.name}` : `Payment rejected for ${updated.name}`,
      'Check-In',
      `UPI payment ${approve ? 'approved' : 'rejected'} for ${updated.name} (${updated.ticketCode})`,
    )
    return updated
  }

  const refreshCertificatesList = async () => {
    if (!supabaseReady) return
    setCertificatesLoading(true)
    setCertificatesError('')
    try {
      const rows = await adminListEventCertificates()
      setAdminCertificates(rows)
    } catch (caught) {
      setCertificatesError(
        caught instanceof Error ? caught.message : 'Certificates could not be refreshed.',
      )
    } finally {
      setCertificatesLoading(false)
    }
  }

  const handleRevokeCertificate = async (cert: AdminParticipantCertificate) => {
    const reason = window.prompt(
      `Enter revocation reason for ${cert.participantName} (${cert.certificateNumber}):`,
      'Attendance mismatch or duplicate adjustment',
    )
    if (reason === null) return
    setCertBusyId(cert.id)
    try {
      await revokeEventCertificate(cert.id, reason)
      await refreshCertificatesList()
      notify(
        `Revoked certificate ${cert.certificateNumber}`,
        'Check-In',
        `Revoked certificate ${cert.certificateNumber} for ${cert.participantName} (${reason.trim()})`,
      )
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Certificate could not be revoked.')
    } finally {
      setCertBusyId(null)
    }
  }

  const handleReissueCertificate = async (cert: AdminParticipantCertificate) => {
    const reason = window.prompt(
      `Confirm reissuing ${cert.certificateNumber} for ${cert.participantName}? This rotates its verification token. Optional reason:`,
      'Token rotated & reissued by admin',
    )
    if (reason === null) return
    setCertBusyId(cert.id)
    try {
      await reissueEventCertificate(cert.id, reason)
      await refreshCertificatesList()
      notify(
        `Reissued certificate ${cert.certificateNumber}`,
        'Check-In',
        `Reissued certificate ${cert.certificateNumber} for ${cert.participantName}${reason.trim() ? ` (${reason.trim()})` : ''}`,
      )
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : 'Certificate could not be reissued.')
    } finally {
      setCertBusyId(null)
    }
  }

  const handleCheckInByCode = async (code: string): Promise<Attendee> => {
    if (supabaseReady) {
      const record = await checkInEventAttendee(code.trim())
      const updated = toAttendee(record, resolveEventMeta(record.event_id))
      setAttendees((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      notify(`Checked in ${updated.name}`, 'Check-In', `QR check-in: ${updated.name} (${updated.ticketCode})`)
      return updated
    }
    const clean = code.trim().toUpperCase()
    const match = attendees.find((a) => a.ticketCode.toUpperCase() === clean)
    if (!match) throw new Error(`No pass found for ${clean}`)
    if (match.status === 'CANCELLED') throw new Error('A cancelled registration cannot be checked in.')
    if (match.status === 'CHECKED_IN') throw new Error('This ticket has already been checked in and cannot be reused.')
    if (!canCheckInAttendee(match)) {
      throw new Error('Payment is not verified. This attendee cannot be checked in.')
    }
    const updated = { ...match, status: 'CHECKED_IN' as const, checkedInAt: new Date().toISOString() }
    const next = attendees.map((a) =>
      a.id === match.id ? updated : a,
    )
    setAttendees(next)
    saveAttendees(next)
    notify(`Checked in ${match.name}`, 'Check-In', `QR check-in: ${match.name} (${match.ticketCode})`)
    return updated
  }

  const handleToggleCheckIn = async (attendeeId: string, checkedIn: boolean): Promise<Attendee> => {
    if (!checkedIn) {
      throw new Error('Check-in is single-use and cannot be reversed once recorded.')
    }
    if (supabaseReady) {
      const record = await setEventAttendeeCheckIn(attendeeId, true)
      const updated = toAttendee(record, resolveEventMeta(record.event_id))
      setAttendees((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      notify(
        `${updated.name}: Checked in`,
        'Check-In',
        `Checked in ${updated.name} (${updated.ticketCode})`,
      )
      return updated
    }
    const currentAttendee = attendees.find((attendee) => attendee.id === attendeeId)
    if (!currentAttendee) throw new Error('Attendee record was not found.')
    if (currentAttendee.status === 'CANCELLED' || currentAttendee.status === 'CHECKED_IN') {
      throw new Error(currentAttendee.status === 'CANCELLED' ? 'Cancelled registrations cannot be checked in.' : 'This ticket has already been checked in.')
    }
    if (!canCheckInAttendee(currentAttendee)) {
      throw new Error('Payment is not verified. This attendee cannot be checked in.')
    }
    const updated = {
      ...currentAttendee,
      status: 'CHECKED_IN' as Attendee['status'],
      checkedInAt: new Date().toISOString(),
    }
    const next = attendees.map((a) =>
      a.id === attendeeId ? updated : a,
    )
    setAttendees(next)
    saveAttendees(next)
    notify(
      `${updated.name}: Checked in`,
      'Check-In',
      `Checked in ${updated.name} (${updated.ticketCode})`,
    )
    return updated
  }

  const handleAddAttendee = (payload: {
    eventId: string
    name: string
    email: string
    interest?: string
  }): Promise<Attendee> => {
    const ev = upcoming.find((e) => e.id === payload.eventId)
    const eventName = ev?.name ?? 'INNOVANTA Event'
    const created: Attendee = {
      id: `att-${Date.now()}`,
      name: payload.name,
      email: payload.email,
      interest: payload.interest,
      eventId: payload.eventId,
      eventName,
      eventDate: ev?.date ?? 'TBD',
      eventVenue: ev?.venue ?? 'Main Studio',
      ticketCode: generateTicketCode(eventName),
      registeredAt: new Date().toISOString(),
      status: 'CONFIRMED',
    }
    const next = [created, ...attendees]
    setAttendees(next)
    saveAttendees(next)
    notify(`Issued pass ${created.ticketCode}`, 'Check-In', `Issued pass for ${created.name}`)
    return Promise.resolve(created)
  }

  const handleAddTeamMember = async (e: FormEvent) => {
    e.preventDefault()
    setTmError('')
    setRosterError('')
    if (!tmName.trim()) {
      setTmError('Member name is required.')
      return
    }
    if (!tmTeam || (supabaseReady && !teams.some((team) => team.title === tmTeam))) {
      setTmError('Create or select an existing team before adding a member.')
      return
    }
    const candidateKeys = new Set(
      memberIdentityKeys({ name: tmName.trim(), email: tmEmail.trim(), team: tmTeam }),
    )
    const duplicate = teamMembers.find((m) =>
      memberIdentityKeys(m).some((k) => candidateKeys.has(k)),
    )
    if (duplicate) {
      setTmError(`A member matching "${duplicate.name}" (${duplicate.team}) already exists.`)
      return
    }
    setSavingMemberId('creating')
    try {
      const { members, created } = await createCommunityMember(
        {
          name: tmName.trim(),
          email: tmEmail.trim(),
          team: tmTeam,
          roleTitle: tmRole.trim() || 'Member',
          isLeader: tmLeader,
          status: 'Active',
        },
        teamMembers,
      )
      setTeamMembers(members)
      setTmName('')
      setTmEmail('')
      setTmRole('')
      setTmLeader(false)
      notify(`Added ${created.name} to ${created.team}`, 'Club', `Added team member: ${created.name}`)
    } catch (caught) {
      setTmError(caught instanceof Error ? caught.message : 'Failed to add member.')
    } finally {
      setSavingMemberId(null)
    }
  }

  const patchTeamMember = async (
    id: string,
    patch: Partial<ClubTeamMember>,
    auditMsg?: string,
  ): Promise<boolean> => {
    setRosterError('')
    setSavingMemberId(id)
    try {
      const next = await updateCommunityMember(id, patch, teamMembers)
      setTeamMembers(next)
      if (auditMsg) notify(auditMsg, 'Club', auditMsg)
      return true
    } catch (caught) {
      setRosterError(caught instanceof Error ? caught.message : 'Failed to update member.')
      return false
    } finally {
      setSavingMemberId(null)
    }
  }

  const startEditingMember = (member: ClubTeamMember) => {
    setRosterError('')
    setEditingMemberId(member.id)
    setEditingDraft({ ...member })
  }

  const cancelEditingMember = () => {
    setEditingMemberId(null)
    setEditingDraft(null)
    setRosterError('')
  }

  const saveEditedMember = async () => {
    if (!editingDraft) return
    const cleanName = editingDraft.name.trim()
    const cleanTeam = editingDraft.team.trim()
    const cleanRole = editingDraft.roleTitle.trim() || 'Member'
    if (!cleanName || !cleanTeam) {
      setRosterError('Name and Department are required when editing a member.')
      return
    }
    const candidateKeys = new Set(
      memberIdentityKeys({ name: cleanName, email: editingDraft.email.trim(), team: cleanTeam }),
    )
    const duplicate = teamMembers.find(
      (m) => m.id !== editingDraft.id && memberIdentityKeys(m).some((k) => candidateKeys.has(k)),
    )
    if (duplicate) {
      setRosterError(`Another member matching "${duplicate.name}" (${duplicate.team}) already exists.`)
      return
    }

    const ok = await patchTeamMember(
      editingDraft.id,
      {
        ...editingDraft,
        name: cleanName,
        email: editingDraft.email.trim(),
        team: cleanTeam,
        roleTitle: cleanRole,
      },
      `Updated ${cleanName} (${cleanTeam})`,
    )
    if (ok) {
      setEditingMemberId(null)
      setEditingDraft(null)
    }
  }

  const removeTeamMember = async (id: string, name: string) => {
    if (!window.confirm(`Remove "${name}" from the team directory?`)) return
    setRosterError('')
    setSavingMemberId(id)
    try {
      const next = await deleteCommunityMember(id, teamMembers)
      setTeamMembers(next)
      if (editingMemberId === id) cancelEditingMember()
      notify(`Removed ${name}`, 'Club', `Removed team member: ${name}`)
    } catch (caught) {
      setRosterError(caught instanceof Error ? caught.message : 'Failed to remove member.')
    } finally {
      setSavingMemberId(null)
    }
  }

  const demoMemberIds = new Set(defaultTeamMembers.map((m) => m.id))
  const hasDemoMembers = teamMembers.some((m) => demoMemberIds.has(m.id))

  const removeDemoMembers = async () => {
    const demoRows = teamMembers.filter((m) => demoMemberIds.has(m.id))
    if (demoRows.length === 0) return
    if (!window.confirm(`Remove ${demoRows.length} seeded demo/test member record(s)?`)) return
    setRosterError('')
    setTeamExcelUploading(true)
    try {
      const remaining = teamMembers.filter((m) => !demoMemberIds.has(m.id))
      const saved = await replaceAllCommunityMembers(remaining)
      setTeamMembers(saved)
      notify(
        `Removed ${demoRows.length} demo member(s)`,
        'Club',
        `Removed ${demoRows.length} seeded demo/test member records`,
      )
    } catch (caught) {
      setRosterError(caught instanceof Error ? caught.message : 'Failed to remove demo members.')
    } finally {
      setTeamExcelUploading(false)
    }
  }

  const removeOutdatedMembers = async () => {
    const alumniCount = teamMembers.filter((m) => m.status === 'Alumni').length
    if (alumniCount === 0) return
    if (!window.confirm(`Remove ${alumniCount} outdated (Alumni) member record(s)?`)) return
    setRosterError('')
    setTeamExcelUploading(true)
    try {
      const next = await deleteOutdatedCommunityMembers(teamMembers)
      setTeamMembers(next)
      notify(
        `Removed ${alumniCount} outdated member(s)`,
        'Club',
        `Removed ${alumniCount} Alumni member records`,
      )
    } catch (caught) {
      setRosterError(caught instanceof Error ? caught.message : 'Failed to remove outdated members.')
    } finally {
      setTeamExcelUploading(false)
    }
  }

  const clearAllTeamMembers = async () => {
    if (teamMembers.length === 0) return
    if (!window.confirm(`Delete all ${teamMembers.length} member records from the directory?`)) {
      return
    }
    setRosterError('')
    setTeamExcelError('')
    setTeamExcelUploading(true)
    try {
      const cleared = await replaceAllCommunityMembers([])
      setTeamMembers(cleared)
      setPendingExcelImport(null)
      cancelEditingMember()
      setTeamExcelInfo('Cleared all member records from the directory.')
      notify('Cleared member directory', 'Club', 'Cleared all community member records')
    } catch (caught) {
      setRosterError(caught instanceof Error ? caught.message : 'Failed to clear member directory.')
    } finally {
      setTeamExcelUploading(false)
    }
  }

  const handleCreateTeam = async (e: FormEvent) => {
    e.preventDefault()
    setTeamMgmtError('')
    setSavingTeamId('creating-team')
    try {
      const { teams: nextTeams, created } = await createCommunityTeam(
        newTeamTitle,
        newTeamDesc,
        teams,
      )
      setTeams(nextTeams)
      setTmTeam(created.title)
      setNewTeamTitle('')
      setNewTeamDesc('')
      notify(`Created team "${created.title}"`, 'Club', `Created team: ${created.title}`)
    } catch (caught) {
      setTeamMgmtError(caught instanceof Error ? caught.message : 'Failed to create team.')
    } finally {
      setSavingTeamId(null)
    }
  }

  const startEditingTeam = (team: ClubTeam) => {
    setTeamMgmtError('')
    setEditingTeamId(team.id)
    setEditingTeamTitle(team.title)
    setEditingTeamDesc(team.description)
  }

  const saveEditedTeam = async (team: ClubTeam) => {
    setTeamMgmtError('')
    setSavingTeamId(team.id)
    try {
      const { teams: nextTeams, members: nextMembers } = await updateCommunityTeam(
        team.id,
        team.title,
        editingTeamTitle,
        editingTeamDesc,
        teams,
        teamMembers,
      )
      setTeams(nextTeams)
      setTeamMembers(nextMembers)
      if (tmTeam === team.title) setTmTeam(editingTeamTitle.trim())
      if (teamFilter === team.title) setTeamFilter(editingTeamTitle.trim())
      setEditingTeamId(null)
      notify(`Updated team "${editingTeamTitle.trim()}"`, 'Club', `Updated team: ${editingTeamTitle.trim()}`)
    } catch (caught) {
      setTeamMgmtError(caught instanceof Error ? caught.message : 'Failed to update team.')
    } finally {
      setSavingTeamId(null)
    }
  }

  const handleDeleteTeam = async (team: ClubTeam) => {
    const membersInTeam = teamMembers.filter((m) => m.team === team.title)
    const otherTeam = teams.find((t) => t.id !== team.id)
    let reassignTo: string | undefined

    if (membersInTeam.length > 0) {
      if (!otherTeam) {
        setTeamMgmtError('Create another team or move all members before deleting this team.')
        return
      }
      if (
        !window.confirm(
          `Move ${membersInTeam.length} member(s) from "${team.title}" to "${otherTeam.title}" and delete the team?`,
        )
      ) {
        return
      }
      reassignTo = otherTeam.title
    } else if (!window.confirm(`Delete team "${team.title}"?`)) {
      return
    }

    setTeamMgmtError('')
    setSavingTeamId(team.id)
    try {
      const { teams: nextTeams, members: nextMembers } = await deleteCommunityTeam(
        team.id,
        team.title,
        teams,
        teamMembers,
        reassignTo,
      )
      setTeams(nextTeams)
      setTeamMembers(nextMembers)
      if (tmTeam === team.title) setTmTeam(nextTeams[0]?.title ?? '')
      if (teamFilter === team.title) setTeamFilter('All Teams')
      notify(`Deleted team "${team.title}"`, 'Club', `Deleted team: ${team.title}`)
    } catch (caught) {
      setTeamMgmtError(caught instanceof Error ? caught.message : 'Failed to delete team.')
    } finally {
      setSavingTeamId(null)
    }
  }

  const handleAssignTeamLeader = async (teamTitle: string, leaderMemberId: string) => {
    setTeamMgmtError('')
    setRosterError('')
    setSavingTeamId(`leader-${teamTitle}`)
    try {
      const next = await assignTeamLeader(teamTitle, leaderMemberId, teamMembers)
      setTeamMembers(next)
      const chosen = next.find((m) => m.id === leaderMemberId)
      notify(
        chosen ? `${chosen.name} assigned as ${teamTitle} Leader` : `Cleared leader for ${teamTitle}`,
        'Club',
        chosen ? `Assigned ${chosen.name} as Team Leader for ${teamTitle}` : `Cleared Team Leader for ${teamTitle}`,
      )
    } catch (caught) {
      setTeamMgmtError(caught instanceof Error ? caught.message : 'Failed to change team leader.')
    } finally {
      setSavingTeamId(null)
    }
  }

  const applyExcelMerge = async (payload: NonNullable<typeof pendingExcelImport>) => {
    setTeamExcelError('')
    setTeamExcelUploading(true)
    try {
      const updatedTeams = await ensureCommunityTeamsExist(
        Array.from(new Set(payload.members.map((m) => m.team))),
        teams,
      )
      setTeams(updatedTeams)
      const saved = await mergeImportedCommunityMembers(teamMembers, payload.members)
      setTeamMembers(saved.members)
      setPendingExcelImport(null)
      setTeamExcelInfo(
        `Merged "${payload.sheetName}" (${saved.added} added, ${saved.updated} updated, ${payload.duplicateRows} duplicate row(s) skipped).`,
      )
      notify(
        `Merged ${saved.added + saved.updated} member records`,
        'Club',
        `Merged ${payload.fileName}: ${saved.added} added, ${saved.updated} updated`,
      )
    } catch (caught) {
      setTeamExcelError(caught instanceof Error ? caught.message : 'Failed to merge member roster.')
    } finally {
      setTeamExcelUploading(false)
    }
  }

  const applyExcelReplacement = async (payload: NonNullable<typeof pendingExcelImport>) => {
    setTeamExcelError('')
    setTeamExcelUploading(true)
    try {
      const updatedTeams = await ensureCommunityTeamsExist(
        Array.from(new Set(payload.members.map((m) => m.team))),
        teams,
      )
      setTeams(updatedTeams)
      const saved = await replaceAllCommunityMembers(payload.members)
      setTeamMembers(saved)
      setPendingExcelImport(null)
      cancelEditingMember()
      const notes: string[] = []
      if (payload.duplicateRows > 0) notes.push(`${payload.duplicateRows} duplicate(s) skipped`)
      if (payload.skippedRows > 0) notes.push(`${payload.skippedRows} invalid or incomplete row(s) skipped`)
      const suffix = notes.length > 0 ? ` (${notes.join(', ')})` : ''
      setTeamExcelInfo(
        `Replaced roster with ${saved.length} member(s) from "${payload.sheetName}"${suffix}.`,
      )
      notify(
        `Updated ${saved.length} members from Excel`,
        'Club',
        `Replaced member roster via ${payload.fileName} (${saved.length} members)`,
      )
    } catch (caught) {
      setTeamExcelError(caught instanceof Error ? caught.message : 'Failed to replace member roster.')
    } finally {
      setTeamExcelUploading(false)
    }
  }

  const handleTeamExcelUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setTeamExcelError('')
    setTeamExcelInfo('')
    setPendingExcelImport(null)
    setTeamExcelUploading(true)
    try {
      const result = await parseTeamExcelFile(file, {
        knownTeams: teams.map((t) => t.title),
      })
      if (!result.ok) {
        setTeamExcelError(result.error)
        return
      }

      if (teamExcelMode === 'merge') {
        const preview = mergeTeamMembers(teamMembers, result.members)
        setPendingExcelImport({
          fileName: file.name,
          sheetName: result.sheetName,
          members: result.members,
          skippedRows: result.skippedRows,
          duplicateRows: result.duplicateRows,
          mode: 'merge',
          added: preview.added,
          updated: preview.updated,
        })
        return
      }

      const payload = {
        fileName: file.name,
        sheetName: result.sheetName,
        members: result.members,
        skippedRows: result.skippedRows,
        duplicateRows: result.duplicateRows,
        mode: 'replace' as const,
        added: 0,
        updated: 0,
      }

      if (teamMembers.length > 0) {
        setPendingExcelImport(payload)
      } else {
        await applyExcelReplacement(payload)
      }
    } catch (caught) {
      setTeamExcelError(caught instanceof Error ? caught.message : 'Excel import failed.')
    } finally {
      setTeamExcelUploading(false)
    }
  }

  const exportFullBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      broadcast,
      recruitment,
      upcomingEvents: upcoming,
      pastEvents: past,
      projects,
      submissions,
      opportunities,
      attendees,
      teamMembers,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'innovanta-community-backup.json'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    notify('Downloaded full club JSON backup', 'Club', 'Exported club JSON backup')
  }

  const allowedTabs = STUDIO_TABS.filter((t) => {
    if (isSuperAdmin) return true
    if (t.id === 'events' || t.id === 'checkin' || t.id === 'certificates') return canManageEvents
    if (t.id === 'projects') return canManageProjects
    if (t.id === 'teams') return true
    return false
  })
  const tabsToRender = allowedTabs

  return (
    <main className="admin-shell">
      <button
        type="button"
        className="admin-mobile-menu"
        aria-expanded={mobileNavOpen}
        onClick={() => setMobileNavOpen((prev) => !prev)}
      >
        <Settings2 size={14} />
        <span>{mobileNavOpen ? 'Close Admin Menu' : 'Admin Menu'}</span>
      </button>
      {mobileNavOpen && (
        <button
          type="button"
          className="admin-sidebar-scrim"
          aria-label="Close admin menu"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside className={`admin-sidebar ${mobileNavOpen ? 'is-open' : ''}`}>
        <Link className="admin-brand" to="/" aria-label="INNOVANTA home">
          <BrandLogo variant="symbol" />
          <span className="admin-brand-sub">ADMIN COMMAND CENTER</span>
        </Link>

        <span className="admin-sidebar-label">OPERATIONS</span>
        <nav className="admin-navigation" aria-label="Admin operations">
          {tabsToRender
            .filter((t) => t.group === 'ops')
            .map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={tab === id ? 'is-active' : ''}
                onClick={() => {
                  setTab(id)
                  setMobileNavOpen(false)
                  window.scrollTo({ top: 0, behavior: 'auto' })
                }}
              >
                <Icon size={16} strokeWidth={1.6} />
                <span>{label}</span>
                {id === 'projects' && pendingProposals > 0 && (
                  <em className="admin-nav-badge">{pendingProposals}</em>
                )}
                {id === 'enquiries' &&
                  contactEnquiries.filter((e) => e.status === 'new').length +
                    collabEnquiries.filter((e) => e.status === 'new').length >
                    0 && (
                    <em className="admin-nav-badge">
                      {contactEnquiries.filter((e) => e.status === 'new').length +
                        collabEnquiries.filter((e) => e.status === 'new').length}
                    </em>
                  )}
              </button>
            ))}
        </nav>

        {tabsToRender.some((t) => t.group === 'system') && (
          <>
            <span className="admin-sidebar-label">SYSTEM</span>
            <nav className="admin-navigation" aria-label="Admin system controls">
              {tabsToRender
                .filter((t) => t.group === 'system')
                .map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={tab === id ? 'is-active' : ''}
                    onClick={() => {
                      setTab(id)
                      setMobileNavOpen(false)
                      window.scrollTo({ top: 0, behavior: 'auto' })
                    }}
                  >
                    <Icon size={16} strokeWidth={1.6} />
                    <span>{label}</span>
                  </button>
                ))}
            </nav>
          </>
        )}

        <div className="admin-sidebar-bottom">
          <div className="admin-user">
            <span className="admin-user-mark">{actor.slice(0, 1).toUpperCase()}</span>
            <span>
              <strong>{actor}</strong>
              <small>Admin-only workspace</small>
            </span>
          </div>
          <Link className="admin-back-link" to="/">
            <ArrowRight size={14} /> Return to public site
          </Link>
        </div>
      </aside>

      <div className="admin-main">
        {toast && (
          <div className="admin-toast" role="status">
            <CheckCircle2 size={15} />
            <span>{toast}</span>
            <button
              type="button"
              className="admin-toast-close"
              aria-label="Dismiss notification"
              onClick={() => setToast('')}
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div className="admin-content">
          {tab === 'overview' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">ECOSYSTEM PULSE</span>
                  <h1>Club Command Center</h1>
                </div>
              </div>

              <div className="admin-stat-grid">
                <div className="admin-stat-card">
                  <span className="admin-stat-icon"><CalendarDays size={16} /></span>
                  <span className="admin-stat-label">UPCOMING EVENTS</span>
                  <strong>{upcoming.length}</strong>
                  <span className="admin-stat-foot">
                    {upcoming.filter((e) => e.status === 'OPEN').length} open for RSVP
                  </span>
                </div>
                <div className="admin-stat-card">
                  <span className="admin-stat-icon"><QrCode size={16} /></span>
                  <span className="admin-stat-label">DOOR CHECK-INS</span>
                  <strong>{checkedInCount} / {attendees.length}</strong>
                  <span className="admin-stat-foot">Live QR passes issued</span>
                </div>
                <div className="admin-stat-card">
                  <span className="admin-stat-icon"><FolderGit2 size={16} /></span>
                  <span className="admin-stat-label">PROJECTS & QUEUE</span>
                  <strong>{projects.length}</strong>
                  <span className="admin-stat-foot">{pendingProposals} pending review</span>
                </div>
                <div className="admin-stat-card">
                  <span className="admin-stat-icon"><Users size={16} /></span>
                  <span className="admin-stat-label">RECRUITMENT</span>
                  <strong>{recruitment.state.toUpperCase()}</strong>
                  <span className="admin-stat-foot">
                    {teams.length > 0
                      ? `${recruitment.openDepartments.filter((d) => teams.some((t) => t.title === d)).length} / ${teams.length} pods open`
                      : `${recruitment.openDepartments.length} / ${communityDepartments.length} pods open`}
                  </span>
                </div>
              </div>

              <div className="admin-quick-actions" aria-label="Quick actions">
                <button type="button" className="outline-button" onClick={() => setTab('notices')}>
                  <Megaphone size={14} /> Post Notice
                </button>
                <button type="button" className="outline-button" onClick={() => setTab('events')}>
                  <CalendarDays size={14} /> Manage Events
                </button>
                <button type="button" className="outline-button" onClick={() => setTab('checkin')}>
                  <QrCode size={14} /> Check-In Desk
                </button>
                {isSuperAdmin && (
                  <button type="button" className="outline-button" onClick={() => setTab('controls')}>
                    <Settings2 size={14} /> Site Controls
                  </button>
                )}
              </div>
              {/* Shared 7-Day Multi-Admin Change History */}
              <CollapsiblePanel
                eyebrow={`MULTI-ADMIN GOVERNANCE · AUTO-DELETES AFTER ${AUDIT_RETENTION_DAYS} DAYS`}
                title="Shared Admin Change History (7-Day Log)"
                summary={`${auditLog.length} change${auditLog.length === 1 ? '' : 's'} (7d)`}
                icon={<Activity size={17} className="studio-accent-icon" />}
                defaultOpen
                style={{ marginTop: 18 }}
              >
                {auditLog.length === 0 ? (
                  <p className="studio-muted" style={{ marginTop: 10 }}>
                    No admin changes recorded in the last {AUDIT_RETENTION_DAYS} days.
                  </p>
                ) : (
                  <>
                    <div className="studio-audit-toolbar">
                      <div className="studio-pill-row" style={{ marginTop: 0 }}>
                        {(['All', 'Events', 'Projects', 'Check-In', 'Club', 'Opportunities'] as const).map(
                          (area) => (
                            <button
                              key={area}
                              type="button"
                              className={auditAreaFilter === area ? 'solid-button' : 'outline-button'}
                              onClick={() => setAuditAreaFilter(area)}
                            >
                              {area}
                            </button>
                          ),
                        )}
                      </div>
                      <label className="studio-audit-actor-filter">
                        <span>Admin</span>
                        <select
                          value={auditActorFilter}
                          onChange={(e) => setAuditActorFilter(e.target.value)}
                        >
                          <option value="All">All Admins</option>
                          {Array.from(new Set(auditLog.map((entry) => entry.actor))).map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className="outline-button"
                        onClick={clearAuditHistory}
                        title="Delete all audit history entries"
                      >
                        <Trash2 size={14} /> Clear history
                      </button>
                    </div>
                    <div className="studio-audit-list studio-audit-scroll">
                      {auditLog
                        .filter(
                          (entry) =>
                            (auditAreaFilter === 'All' || entry.area === auditAreaFilter) &&
                            (auditActorFilter === 'All' || entry.actor === auditActorFilter),
                        )
                        .map((entry) => {
                          const createdMs = Date.parse(entry.timestamp)
                          const remainingMs = Math.max(0, createdMs + AUDIT_RETENTION_MS - auditNowMs)
                          const remainingDays = Math.floor(remainingMs / (24 * 60 * 60 * 1000))
                          const remainingHours = Math.floor(
                            (remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000),
                          )
                          const retentionLabel =
                            remainingDays > 0
                              ? `${remainingDays}d ${remainingHours}h left`
                              : remainingHours > 0
                                ? `${remainingHours}h left`
                                : 'Expiring soon'
                          const isSelfActor = Boolean(
                            (adminEmail && entry.actorEmail === adminEmail.toLowerCase()) ||
                              entry.actor === actor,
                          )
                          return (
                            <div key={entry.id} className="studio-audit-row">
                              <div className="studio-audit-main">
                                <span className="ticket-pill">{entry.area}</span>
                                <div>
                                  <strong>{entry.action}</strong>
                                  <small>
                                    {new Date(entry.timestamp).toLocaleString([], {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}{' '}
                                    · {entry.actor}
                                    {entry.actorEmail && entry.actorEmail !== entry.actor.toLowerCase()
                                      ? ` (${entry.actorEmail})`
                                      : ''}
                                    {isSelfActor ? ' · You' : ''}
                                  </small>
                                </div>
                              </div>
                              <div className="studio-item-actions">
                                <span className="studio-audit-ttl">{retentionLabel}</span>
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label={`Delete audit entry ${entry.action}`}
                                  onClick={() => removeAuditEntry(entry.id)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          )
                        })}
                    </div>
                  </>
                )}
              </CollapsiblePanel>

              {subscribers.length > 0 && (
                <CollapsiblePanel
                  eyebrow={`DISPATCH LIST (${subscribers.length})`}
                  title="Newsletter & Community Subscribers"
                  summary={`${subscribers.length} subscribed`}
                  icon={<Users size={17} className="studio-accent-icon" />}
                  style={{ marginTop: 18 }}
                >
                  <div className="studio-item-list" style={{ marginTop: 12 }}>
                    {subscribers.map((sub) => (
                      <div key={sub.email} className="studio-item-row">
                        <div>
                          <strong>{sub.email}</strong>
                          <small>{sub.interest || 'All Teams'} · {new Date(sub.subscribedAt).toLocaleDateString()}</small>
                        </div>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Delete subscriber ${sub.email}`}
                          onClick={() => removeSubscriber(sub.email)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </CollapsiblePanel>
              )}

              {/* Authorized Admins */}
              <CollapsiblePanel
                eyebrow="ACCESS CONTROL"
                title="Admin Access"
                summary="Supabase-verified"
                icon={<ShieldCheck size={17} className="studio-accent-icon" />}
                style={{ marginTop: 18 }}
              >
                <div className="studio-item-list" style={{ marginTop: 12 }}>
                  <div className="studio-item-row">
                    <div>
                      <strong>{actor}</strong>
                      <small>{adminEmail} · Active verified admin session</small>
                    </div>
                    <span className="status open">You</span>
                  </div>
                </div>
              </CollapsiblePanel>
            </>
          )}

          {tab === 'notices' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">COMMUNICATIONS</span>
                  <h1>Notices &amp; Broadcast</h1>
                </div>
              </div>

              {/* Notice Board Manager */}
              <CollapsiblePanel
                eyebrow="OFFICIAL CLUB FEED"
                title="Notice Board"
                summary={`${notices.length} notice${notices.length === 1 ? '' : 's'} · ${notices.filter((n) => n.pinned).length} pinned`}
                icon={<Megaphone size={17} className="studio-accent-icon" />}
                defaultOpen
              >
                <form className="studio-inner-form" onSubmit={(e) => void handleCreateNotice(e)}>
                  <div className="studio-form-grid">
                    <label>
                      Title
                      <input
                        required
                        placeholder="e.g. Demo Day submissions close Friday"
                        value={noticeTitle}
                        onChange={(e) => setNoticeTitle(e.target.value)}
                      />
                    </label>
                    <label>
                      Category
                      <select
                        value={noticeCategory}
                        onChange={(e) => setNoticeCategory(e.target.value as NoticeCategory)}
                      >
                        <option value="Announcement">Announcement</option>
                        <option value="Event">Event</option>
                        <option value="Recruitment">Recruitment</option>
                        <option value="Deadline">Deadline</option>
                      </select>
                    </label>
                    <label>
                      Expiry date (optional)
                      <input
                        type="date"
                        value={noticeExpiresAt}
                        onChange={(e) => setNoticeExpiresAt(e.target.value)}
                      />
                    </label>
                    <label>
                      Action label (optional)
                      <input
                        placeholder="e.g. Register now"
                        value={noticeCtaLabel}
                        onChange={(e) => setNoticeCtaLabel(e.target.value)}
                      />
                    </label>
                    <label>
                      Action link (optional)
                      <input
                        placeholder="/events or https://..."
                        value={noticeCtaPath}
                        onChange={(e) => setNoticeCtaPath(e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="studio-field">
                    Notice body
                    <textarea
                      required
                      rows={2}
                      placeholder="Write the full notice details..."
                      value={noticeBody}
                      onChange={(e) => setNoticeBody(e.target.value)}
                    />
                  </label>
                  <label className="studio-toggle-row">
                    <input
                      type="checkbox"
                      checked={noticePinned}
                      onChange={(e) => setNoticePinned(e.target.checked)}
                    />
                    <span>Pin to top of Notice Board &amp; Home page</span>
                  </label>
                  <div>
                    <button type="submit" className="solid-button">
                      <Plus size={14} /> Publish notice
                    </button>
                  </div>
                </form>

                {notices.length > 0 && (
                  <div className="studio-item-list" style={{ marginTop: 18 }}>
                    {notices.map((n) => (
                      <div key={n.id} className="studio-item-row">
                        <div>
                          <strong>
                            {n.title}{' '}
                            {n.pinned && <span className="ticket-pill">Pinned</span>}{' '}
                            <span className="ticket-pill">{n.category}</span>
                          </strong>
                          <small>
                            {new Date(n.createdAt).toLocaleDateString()}
                            {n.expiresAt ? ` · Expires ${n.expiresAt}` : ''}
                            {n.ctaLabel ? ` · Link: ${n.ctaLabel}` : ''}
                          </small>
                        </div>
                        <div className="studio-item-actions">
                          <button
                            type="button"
                            className={n.pinned ? 'solid-button' : 'outline-button'}
                            onClick={() => void handleTogglePinNotice(n.id)}
                          >
                            <Pin size={13} /> {n.pinned ? 'Pinned' : 'Pin'}
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={`Delete notice ${n.title}`}
                            onClick={() => void handleDeleteNotice(n.id, n.title)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CollapsiblePanel>

              <CollapsiblePanel
                eyebrow="CLUB-WIDE BROADCAST"
                title="Live Announcement Banner"
                summary={broadcast.active ? 'Live' : 'Hidden'}
                icon={<Megaphone size={17} className="studio-accent-icon" />}
                style={{ marginTop: 18 }}
              >
              <form className="studio-inner-form" onSubmit={handleSaveBroadcast}>
                <label className="studio-toggle-row">
                  <input
                    type="checkbox"
                    checked={broadcast.active}
                    onChange={(e) => setBroadcast({ ...broadcast, active: e.target.checked })}
                  />
                  <span>Show announcement bar on public site</span>
                </label>
                <div className="studio-form-grid">
                  <label>
                    Tag
                    <select
                      value={broadcast.tag}
                      onChange={(e) =>
                        setBroadcast({ ...broadcast, tag: e.target.value as ClubBroadcast['tag'] })
                      }
                    >
                      <option value="Announcement">Announcement</option>
                      <option value="Recruitment">Recruitment</option>
                      <option value="Event Alert">Event Alert</option>
                      <option value="Showcase">Showcase</option>
                    </select>
                  </label>
                  <label>
                    CTA Link
                    <select
                      value={broadcast.ctaPath}
                      onChange={(e) => setBroadcast({ ...broadcast, ctaPath: e.target.value })}
                    >
                      <option value="/events">Events (/events)</option>
                      <option value="/projects">Projects (/projects)</option>
                      <option value="/community">Community (/community)</option>
                      <option value="/opportunities">Opportunities (/opportunities)</option>
                    </select>
                  </label>
                </div>
                <label className="studio-field">
                  Headline
                  <input
                    value={broadcast.headline}
                    onChange={(e) => setBroadcast({ ...broadcast, headline: e.target.value })}
                    required
                  />
                </label>
                <label className="studio-field">
                  Message
                  <textarea
                    rows={2}
                    value={broadcast.message}
                    onChange={(e) => setBroadcast({ ...broadcast, message: e.target.value })}
                  />
                </label>
                <button type="submit" className="solid-button">
                  Save club broadcast
                </button>
              </form>
              </CollapsiblePanel>
            </>
          )}
          {tab === 'controls' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">SYSTEM &amp; RELIABILITY</span>
                  <h1>Site Controls &amp; Diagnostics</h1>
                </div>
              </div>

              {/* Site Control / Kill Switches */}
              <CollapsiblePanel
                eyebrow="SITE CONTROL & KILL SWITCHES"
                title="Feature Flags & Maintenance"
                summary={`${SITE_FEATURE_CATALOG.filter((item) => item.key !== 'maintenanceMode' && siteFlags[item.key].enabled).length} features enabled · Maintenance ${siteFlags.maintenanceMode.enabled ? 'ACTIVE' : 'Off'}`}
                icon={<Settings2 size={15} />}
                defaultOpen
              >
                <div className="studio-panel-head" style={{ marginBottom: 14, justifyContent: 'flex-end' }}>
                  <div className="studio-item-actions">
                    <button
                      type="button"
                      className="outline-button"
                      disabled={siteControlBusyKey !== null}
                      onClick={() => void handleResetSiteFlags()}
                    >
                      <RotateCcw size={14} /> Reset to defaults
                    </button>
                  </div>
                </div>
                <div className="site-control-grid">
                  {SITE_FEATURE_CATALOG.map((item) => {
                    const resolution = siteFlags[item.key]
                    const isEnvLocked = resolution.source === 'env'
                    const isBusy = siteControlBusyKey === item.key || siteControlBusyKey === '__reset__'
                    const isMaintenance = item.key === 'maintenanceMode'
                    const activeState = resolution.enabled
                    const stateLabel = isMaintenance
                      ? activeState ? 'Active' : 'Off'
                      : activeState ? 'Enabled' : 'Disabled'
                    return (
                      <div
                        key={item.key}
                        className={`site-control-card ${
                          isMaintenance
                            ? activeState ? 'is-warning' : ''
                            : activeState ? 'is-on' : 'is-off'
                        }`}
                      >
                        <div className="site-control-top">
                          <div>
                            <strong>{item.label}</strong>
                            <span className="site-control-surface">{item.surface}</span>
                          </div>
                          <div className="site-control-badges">
                            <span className={`site-control-source source-${resolution.source}`}>
                              {formatSourceLabel(resolution.source)}
                            </span>
                            <span className={`site-control-state ${activeState ? 'is-true' : 'is-false'}`}>
                              {stateLabel}
                            </span>
                          </div>
                        </div>
                        <p className="site-control-desc">{item.description}</p>
                        <div className="site-control-foot">
                          <code className="site-control-env" title="Hard kill-switch environment variable">
                            {item.envVar}=true
                          </code>
                          <button
                            type="button"
                            className={activeState && !isMaintenance ? 'outline-button' : 'solid-button'}
                            disabled={isEnvLocked || isBusy}
                            title={
                              isEnvLocked
                                ? `Locked by ${item.envVar}=true in environment variables`
                                : `Toggle ${item.label}`
                            }
                            onClick={() => void handleToggleSiteFlag(item.key, item.label)}
                          >
                            {isEnvLocked
                              ? 'Locked by Env'
                              : isBusy
                                ? 'Updating…'
                                : activeState
                                  ? 'Turn off'
                                  : 'Turn on'}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </CollapsiblePanel>

              {/* System & Function Health + Live Error Monitor */}
              <CollapsiblePanel
                eyebrow="DIAGNOSTICS & AUTO-DETECTION"
                title="Function Health Checks & Error Log"
                summary={
                  siteErrors.length > 0
                    ? `${siteErrors.length} error${siteErrors.length === 1 ? '' : 's'} logged`
                    : healthChecks.some((c) => c.status === 'fail')
                      ? `${healthChecks.filter((c) => c.status === 'fail').length} check failed`
                      : healthChecks.length > 0
                        ? `${healthChecks.filter((c) => c.status === 'pass').length}/${healthChecks.length} passing`
                        : 'Ready to scan'
                }
                icon={<AlertTriangle size={17} className="studio-accent-icon" />}
                defaultOpen={siteErrors.length > 0 || healthChecks.some((c) => c.status === 'fail')}
                style={{ marginTop: 18 }}
              >
                <div className="diag-toolbar" style={{ justifyContent: 'flex-end' }}>
                  <div className="studio-item-actions">
                    <button
                      type="button"
                      className="solid-button"
                      disabled={healthRunning}
                      onClick={() => void handleRunHealthChecks()}
                    >
                      <RefreshCw size={14} className={healthRunning ? 'diag-spin' : ''} />
                      {healthRunning ? 'Scanning…' : 'Run Health Checks'}
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => void handleCopyDiagnosticsReport()}
                    >
                      <Copy size={14} /> Copy Debug Report
                    </button>
                    {siteErrors.length > 0 && (
                      <button
                        type="button"
                        className="outline-button"
                        onClick={handleClearSiteErrors}
                      >
                        <Trash2 size={14} /> Clear Errors
                      </button>
                    )}
                  </div>
                </div>

                {healthChecks.length > 0 && (
                  <div className="diag-section">
                    <span className="eyebrow">SYSTEM &amp; FUNCTION CHECKS</span>
                    <div className="diag-check-grid">
                      {healthChecks.map((check) => {
                        const featureMeta = check.relatedFeature
                          ? SITE_FEATURE_CATALOG.find((f) => f.key === check.relatedFeature)
                          : undefined
                        const featureEnabled = check.relatedFeature
                          ? siteFlags[check.relatedFeature].enabled
                          : false
                        return (
                          <div key={check.id} className={`diag-check-card status-${check.status}`}>
                            <div className="diag-check-head">
                              <strong>{check.name}</strong>
                              <span className={`diag-badge status-${check.status}`}>
                                {check.status.toUpperCase()}
                              </span>
                            </div>
                            <p className="diag-summary">{check.summary}</p>
                            {check.fixHint && (
                              <p className="diag-fix">
                                <strong>Fix:</strong> {check.fixHint}
                              </p>
                            )}
                            {check.status !== 'pass' && check.relatedFeature && featureMeta && featureEnabled && (
                              <div className="diag-actions">
                                <button
                                  type="button"
                                  className="outline-button"
                                  disabled={siteControlBusyKey !== null}
                                  onClick={() => void handleQuickDisableFeature(check.relatedFeature!)}
                                >
                                  Disable {featureMeta.label}
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="diag-section">
                  <span className="eyebrow">CAPTURED RUNTIME ERRORS ({siteErrors.length})</span>
                  {siteErrors.length === 0 ? (
                    <p className="studio-muted">
                      No runtime crashes or unhandled rejections recorded in this browser.
                    </p>
                  ) : (
                    <div className="diag-error-list">
                      {siteErrors.map((err) => {
                        const isExpanded = expandedErrorId === err.id
                        const featureKey = err.feature !== 'global' ? err.feature : undefined
                        const featureMeta = featureKey
                          ? SITE_FEATURE_CATALOG.find((f) => f.key === featureKey)
                          : undefined
                        const canDisable = Boolean(
                          featureKey && featureMeta && siteFlags[featureKey].enabled && siteFlags[featureKey].source !== 'env',
                        )
                        return (
                          <div key={err.id} className="diag-error-row">
                            <div className="diag-error-head">
                              <div className="diag-error-meta">
                                <span className="ticket-pill">{err.feature}</span>
                                <span className="diag-source-pill">{err.source}</span>
                                <small>{err.route}</small>
                                <small>
                                  {new Date(err.timestamp).toLocaleString()}
                                  {err.count > 1 ? ` · ×${err.count}` : ''}
                                </small>
                              </div>
                              <div className="studio-item-actions">
                                {err.stack && (
                                  <button
                                    type="button"
                                    className="outline-button"
                                    onClick={() => setExpandedErrorId(isExpanded ? null : err.id)}
                                  >
                                    {isExpanded ? 'Hide trace' : 'Stack trace'}
                                  </button>
                                )}
                                {canDisable && featureKey && featureMeta && (
                                  <button
                                    type="button"
                                    className="solid-button"
                                    disabled={siteControlBusyKey !== null}
                                    onClick={() => void handleQuickDisableFeature(featureKey)}
                                  >
                                    Disable {featureMeta.label}
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="diag-error-msg">{err.message}</p>
                            {isExpanded && err.stack && (
                              <pre className="diag-stack">{err.stack}</pre>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </CollapsiblePanel>
            </>
          )}
          {tab === 'events' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">EVENTS &amp; ARCHIVE</span>
                  <h1>Manage Events &amp; Galleries</h1>
                </div>
              </div>

              <div className="studio-two-col">
                <CollapsiblePanel
                  eyebrow="NEW GATHERING"
                  title="Publish Upcoming Event"
                  summary="Create form"
                  icon={<CalendarDays size={17} className="studio-accent-icon" />}
                >
                <form className="studio-inner-form" onSubmit={handleCreateEvent}>
                  <label className="studio-field">
                    Event title *
                    <input required value={evName} onChange={(e) => setEvName(e.target.value)} placeholder="e.g. Brew &amp; Build Vol. 2" />
                  </label>
                  <div className="studio-form-grid">
                    <label>
                      Display date *
                      <input required value={evDate} onChange={(e) => setEvDate(e.target.value)} placeholder="e.g. 24 November 2026" />
                    </label>
                    <label>
                      Calendar date
                      <input type="date" value={evCalDate} onChange={(e) => setEvCalDate(e.target.value)} />
                    </label>
                    <label>
                      Time
                      <input value={evTime} onChange={(e) => setEvTime(e.target.value)} placeholder="5:00 PM – 8:00 PM IST" />
                    </label>
                    <label>
                      Format
                      <select value={evFormat} onChange={(e) => setEvFormat(e.target.value as UpcomingEvent['format'])}>
                        <option value="In-Person">In-Person</option>
                        <option value="Hybrid">Hybrid</option>
                        <option value="Online">Online</option>
                      </select>
                    </label>
                    <label>
                      Status
                      <select value={evStatus} onChange={(e) => setEvStatus(e.target.value as RegistrationStatus)}>
                        <option value="OPEN">OPEN</option>
                        <option value="COMING SOON">COMING SOON</option>
                        <option value="CLOSED">CLOSED</option>
                      </select>
                    </label>
                    <label>
                      Venue
                      <input value={evVenue} onChange={(e) => setEvVenue(e.target.value)} placeholder="Main Studio" />
                    </label>
                    <label>
                      Entry fee (₹)
                      <input type="number" min="0" step="0.01" inputMode="decimal" value={evEntryFee} onChange={(e) => setEvEntryFee(e.target.value)} placeholder="0 = Free event" />
                      <small>₹0 means free. Any amount above ₹0 requires UPI payment and admin verification.</small>
                    </label>
                  </div>
                  <label className="studio-field">
                    Description
                    <textarea rows={2} value={evDesc} onChange={(e) => setEvDesc(e.target.value)} placeholder="What builders will experience..." />
                  </label>
                  <div className="studio-upload-row">
                    <label className="outline-button admin-upload-btn">
                      <ImagePlus size={14} /> {evUploading ? 'Uploading…' : 'Upload banner'}
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) void handleBannerUpload(file)
                        }}
                      />
                    </label>
                    <input
                      placeholder="Or paste banner image URL"
                      value={evPosterImage}
                      onChange={(e) => setEvPosterImage(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="solid-button">
                    <Plus size={14} /> Publish event
                  </button>
                </form>
                </CollapsiblePanel>

                <div className="studio-panel">
                  <div className="studio-panel-head">
                    <div>
                      <span className="eyebrow">LIVE CATALOG ({upcoming.length})</span>
                      <h2>Upcoming Events</h2>
                    </div>
                  </div>
                  <div className="studio-item-list">
                    {scopedUpcoming.map((ev) => {
                      const ops = getEventOps(ev.id)
                      const readyCount = [
                        ops.venueConfirmed,
                        ops.refreshmentsReady,
                        ops.speakersConfirmed,
                        ops.avTested,
                      ].filter(Boolean).length
                      return (
                        <div key={ev.id} className="studio-item-row">
                          <div>
                            <strong>{ev.name} <span className="ticket-pill">{readyCount}/4 ready</span>{((ev.entryFeePaise ?? 0) > 0 || (eventFees[ev.id]?.feeInr ?? 0) > 0) && <span className="ticket-pill">₹{eventFees[ev.id]?.feeInr ?? Math.round((ev.entryFeePaise ?? 0) / 100)} UPI</span>}</strong>
                            <small>{ev.date} · {ev.format} · {ev.venue}</small>
                          </div>
                          <div className="studio-item-actions">
                            <button
                              type="button"
                              className="outline-button"
                              onClick={() => openEditEventModal(ev)}
                            >
                              <Pencil size={14} /> Edit Event
                            </button>
                            <button
                              type="button"
                              className={budgetEventId === ev.id ? 'solid-button' : 'outline-button'}
                              onClick={() => {
                                setBudgetEventId(ev.id)
                                setBudgetPanelOpen(true)
                                window.requestAnimationFrame(() => {
                                  budgetPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                                })
                              }}
                            >
                              <Wallet size={14} /> Budget
                            </button>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                              <span>Fee ₹</span>
                              <input
                                type="number"
                                min={0}
                                max={50000}
                                step={1}
                                style={{ width: 76, padding: '6px 8px', borderRadius: 8 }}
                                value={eventFees[ev.id]?.feeInr ?? Math.round((ev.entryFeePaise ?? 0) / 100)}
                                onChange={(e) => {
                                  const val = Math.max(0, Math.round(Number(e.target.value) || 0))
                                  setEventFees((prev) => ({ ...prev, [ev.id]: { feeInr: val } }))
                                }}
                                aria-label={`Ticket fee in INR for ${ev.name}`}
                              />
                            </label>
                            <button
                              type="button"
                              className="outline-button"
                              disabled={savingFeeEventId === ev.id}
                              onClick={() => void handleSaveEventFee(ev)}
                            >
                              {savingFeeEventId === ev.id ? 'Saving…' : 'Save fee'}
                            </button>
                            <button type="button" className="outline-button" onClick={() => cycleEventStatus(ev.id)}>
                              {ev.status}
                            </button>
                            <button type="button" className="icon-button" aria-label={`Delete ${ev.name}`} onClick={() => removeEvent(ev.id, ev.name)}>
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="studio-subform">
                    <span className="eyebrow">OFFICIAL UPI QR COLLECTION (0% FEE)</span>
                    <div className="studio-form-grid">
                      <input
                        readOnly
                        aria-label="Official INNOVANTA UPI ID"
                        value={OFFICIAL_EVENT_UPI_ID}
                      />
                      <input
                        readOnly
                        aria-label="Official INNOVANTA payee name"
                        value={OFFICIAL_EVENT_PAYEE_NAME}
                      />
                    </div>
                    <small style={{ color: 'var(--muted)' }}>
                      Official collection ID is locked to <strong>{OFFICIAL_EVENT_UPI_ID}</strong> ({OFFICIAL_EVENT_PAYEE_NAME}) to prevent unauthorized payment redirection.
                    </small>
                  </div>

                  <form className="studio-subform" onSubmit={handleAddGalleryPhoto}>
                    <span className="eyebrow">ADD TO PAST EVENT GALLERY</span>
                    <div className="studio-form-grid">
                      <select value={galleryEventId} onChange={(e) => setGalleryEventId(e.target.value)}>
                        {past.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                      <input
                        required
                        placeholder="Photo URL"
                        value={galleryUrl}
                        onChange={(e) => setGalleryUrl(e.target.value)}
                      />
                    </div>
                    <div className="studio-upload-row">
                      <input
                        placeholder="Caption (optional)"
                        value={galleryCaption}
                        onChange={(e) => setGalleryCaption(e.target.value)}
                      />
                      <button type="submit" className="outline-button">
                        <Plus size={14} /> Add photo
                      </button>
                    </div>
                  </form>

                  <div className="studio-subform" style={{ marginTop: 16 }}>
                    <span className="eyebrow">PAST EVENTS &amp; GALLERY ({past.length})</span>
                    {past.length === 0 ? (
                      <p className="studio-muted">No past events in archive.</p>
                    ) : (
                      <div className="studio-item-list" style={{ marginTop: 8 }}>
                        {past.map((p) => (
                          <div key={p.id} className="studio-item-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                              <div>
                                <strong>{p.name} <span className="ticket-pill">{(p.media ?? []).length} media</span></strong>
                                <small>{p.date} · {p.venue}</small>
                              </div>
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <button
                                  type="button"
                                  className="outline-button"
                                  onClick={() => openEditEventModal(p)}
                                >
                                  <Pencil size={14} /> Edit Event
                                </button>
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label={`Delete past event ${p.name}`}
                                  onClick={() => removePastEvent(p.id, p.name)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>
                            {(p.media ?? []).length > 0 && (
                              <div className="studio-item-list">
                                {(p.media ?? []).map((media) => (
                                  <div key={media.id} className="studio-item-row" style={{ padding: '6px 10px' }}>
                                    <small>{media.title || media.caption || media.id} ({media.type})</small>
                                    <button
                                      type="button"
                                      className="icon-button"
                                      aria-label={`Delete photo ${media.title || media.id}`}
                                      onClick={() => removePastEventPhoto(p.id, media.id, media.title || media.id)}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {(() => {
                    const hiddenRows = adminEventRows.filter((row) => row.content_status !== 'published')
                    if (hiddenRows.length === 0) return null
                    return (
                      <div className="studio-subform" style={{ marginTop: 16 }}>
                        <span className="eyebrow">DRAFTS &amp; ARCHIVED EVENTS ({hiddenRows.length})</span>
                        <div className="studio-item-list" style={{ marginTop: 8 }}>
                          {hiddenRows.map((row) => (
                            <div key={row.id} className="studio-item-row">
                              <div>
                                <strong>
                                  {row.name} <span className="ticket-pill">{row.content_status}</span>
                                </strong>
                                <small>{row.date_label} · {row.venue}</small>
                              </div>
                              <div className="studio-item-actions">
                                <button
                                  type="button"
                                  className="outline-button"
                                  onClick={() => openEditEventModal(row)}
                                >
                                  <Pencil size={14} /> Edit Event
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  })()}
                </div>
              </div>

              {(() => {
                const targetEv = upcoming.find((e) => e.id === budgetEventId) ?? upcoming[0]
                if (!targetEv) return null
                const ops = getEventOps(targetEv.id)
                const totalEst = ops.budgetItems.reduce((sum, i) => sum + i.estimated, 0)
                const totalAct = ops.budgetItems.reduce((sum, i) => sum + i.actual, 0)
                return (
                  <div ref={budgetPanelRef}>
                  <CollapsiblePanel
                    eyebrow="EVENT READINESS & BUDGET TRACKER"
                    title={`${targetEv.name} — Pre-Launch & Sponsors`}
                    summary="Checklist & budget"
                    icon={<Wallet size={17} className="studio-accent-icon" />}
                    open={budgetPanelOpen}
                    onToggle={setBudgetPanelOpen}
                    style={{ marginTop: 18 }}
                  >

                    <div className="studio-dept-grid">
                      {(
                        [
                          ['venueConfirmed', 'Venue & room confirmed'],
                          ['refreshmentsReady', 'Refreshments / catering'],
                          ['speakersConfirmed', 'Speakers & mentors confirmed'],
                          ['avTested', 'AV, mics & Wi-Fi tested'],
                        ] as const
                      ).map(([field, label]) => (
                        <label key={field} className="studio-toggle-row">
                          <input
                            type="checkbox"
                            checked={ops[field]}
                            onChange={(e) =>
                              updateEventOps(targetEv.id, (cur) => ({
                                ...cur,
                                [field]: e.target.checked,
                              }))
                            }
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="budget-summary-row">
                      <span>Estimated: <strong>₹{totalEst.toLocaleString()}</strong></span>
                      <span>Actual: <strong>₹{totalAct.toLocaleString()}</strong></span>
                      <span>Line items: <strong>{ops.budgetItems.length}</strong></span>
                    </div>

                    <form className="studio-form-grid" onSubmit={handleAddBudgetItem}>
                      <input
                        required
                        placeholder="Line item (e.g. Coffee & snacks)"
                        value={budgetLabel}
                        onChange={(e) => setBudgetLabel(e.target.value)}
                      />
                      <select
                        value={budgetCategory}
                        onChange={(e) => setBudgetCategory(e.target.value as EventBudgetItem['category'])}
                      >
                        <option value="Venue">Venue</option>
                        <option value="Refreshments">Refreshments</option>
                        <option value="Speakers">Speakers</option>
                        <option value="Equipment">Equipment</option>
                        <option value="Marketing">Marketing</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        placeholder="Estimated cost"
                        value={budgetEstimated}
                        onChange={(e) => setBudgetEstimated(e.target.value)}
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Actual cost"
                        value={budgetActual}
                        onChange={(e) => setBudgetActual(e.target.value)}
                      />
                      <input
                        placeholder="Sponsor (optional)"
                        value={budgetSponsor}
                        onChange={(e) => setBudgetSponsor(e.target.value)}
                      />
                      <button type="submit" className="solid-button">
                        <Plus size={14} /> Add line item
                      </button>
                    </form>

                    {ops.budgetItems.length > 0 && (
                      <div className="studio-item-list">
                        {ops.budgetItems.map((item) => (
                          <div key={item.id} className="studio-item-row">
                            <div>
                              <strong>{item.label} <span className="ticket-pill">{item.category}</span></strong>
                              <small>
                                Est ₹{item.estimated} · Act ₹{item.actual}
                                {item.sponsor ? ` · Sponsor: ${item.sponsor}` : ''}
                              </small>
                            </div>
                            <div className="studio-item-actions">
                              <button
                                type="button"
                                className={item.paid ? 'solid-button' : 'outline-button'}
                                onClick={() =>
                                  updateEventOps(targetEv.id, (cur) => ({
                                    ...cur,
                                    budgetItems: cur.budgetItems.map((b) =>
                                      b.id === item.id ? { ...b, paid: !b.paid } : b,
                                    ),
                                  }))
                                }
                              >
                                {item.paid ? 'Paid' : 'Mark paid'}
                              </button>
                              <button
                                type="button"
                                className="icon-button"
                                aria-label={`Delete ${item.label}`}
                                onClick={() =>
                                  updateEventOps(targetEv.id, (cur) => ({
                                    ...cur,
                                    budgetItems: cur.budgetItems.filter((b) => b.id !== item.id),
                                  }))
                                }
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CollapsiblePanel>
                  </div>
                )
              })()}
            </>
          )}

          {tab === 'checkin' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">DOOR OPERATIONS &amp; UPI REVIEW</span>
                  <h1>Payment Verification &amp; Check-In Desk</h1>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {supabaseReady && (
                    <button
                      type="button"
                      className="outline-button"
                      disabled={paymentsLoading}
                      onClick={() => void refreshAttendeePayments()}
                    >
                      <RefreshCw size={15} /> {paymentsLoading ? 'Refreshing…' : 'Refresh Queue'}
                    </button>
                  )}
                  <button type="button" className="solid-button" onClick={() => setCheckInModalOpen(true)}>
                    <QrCode size={15} /> Open full Check-In Desk
                  </button>
                </div>
              </div>
              {paymentsError && (
                <p className="registration-error" role="alert" style={{ marginBottom: 12 }}>
                  {paymentsError}
                </p>
              )}
              <div className="studio-panel" style={{ marginBottom: 14 }}>
                <div className="admin-page-heading" style={{ marginBottom: 10 }}>
                  <div>
                    <span className="eyebrow">UPI VERIFICATION QUEUE</span>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                      Verify the submitted UTR against the official INNOVANTA UPI bank statement before approving. Approving activates the attendee’s QR check-in ticket.
                    </p>
                  </div>
                  <div className="filter-row">
                    {(
                      [
                        ['all', `All (${attendees.length})`],
                        ['pending', `Pending (${attendees.filter((a) => a.paymentStatus === 'payment_pending').length})`],
                        ['paid', `Paid (${attendees.filter((a) => a.paymentStatus === 'paid').length})`],
                        ['rejected', `Rejected/Refunded (${attendees.filter((a) => a.paymentStatus === 'failed' || a.paymentStatus === 'refunded').length})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className={paymentReviewFilter === key ? 'active' : ''}
                        onClick={() => setPaymentReviewFilter(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="studio-item-list">
                  {attendees
                    .filter((att) => {
                      if (paymentReviewFilter === 'pending') return att.paymentStatus === 'payment_pending'
                      if (paymentReviewFilter === 'paid') return att.paymentStatus === 'paid'
                      if (paymentReviewFilter === 'rejected') {
                        return att.paymentStatus === 'failed' || att.paymentStatus === 'refunded'
                      }
                      return true
                    })
                    .map((att) => {
                    const submittedUtr = att.upiTransactionRef ?? att.paymentId
                    const ticketActive = isAttendeeTicketActive(att)
                    const checkInEligible = canCheckInAttendee(att)
                    const statusBadge = getAttendeeCheckInStatusBadge(att)
                    const payBadge =
                      att.paymentStatus === 'paid'
                        ? `Paid (${formatInrFromPaise(att.amountPaise)})`
                        : att.paymentStatus === 'failed'
                          ? 'Rejected'
                          : att.paymentStatus === 'refunded'
                            ? 'Refunded'
                            : att.paymentStatus === 'payment_pending'
                              ? submittedUtr
                                ? `Pending Review (${formatInrFromPaise(att.amountPaise)})`
                                : `Awaiting UTR (${formatInrFromPaise(att.amountPaise)})`
                              : 'Free / Not Required'
                    return (
                    <div key={att.id} className="studio-item-row">
                      <div>
                        <strong>
                          {att.name}{' '}
                          <span className="ticket-pill">{payBadge}</span>
                          <span className="ticket-pill">
                            {att.status === 'CHECKED_IN'
                              ? 'Checked in'
                              : att.status === 'CANCELLED'
                                ? 'Cancelled'
                                : ticketActive
                                  ? 'Ticket Active'
                                  : 'Ticket Locked'}
                          </span>
                        </strong>
                        <small style={{ display: 'block', marginTop: 4 }}>
                          Email: {att.email} · Event: {att.eventName} · Amount:{' '}
                          {att.amountPaise ? formatInrFromPaise(att.amountPaise) : 'Free'}
                        </small>
                        <small style={{ display: 'block', marginTop: 2 }}>
                          Reg ID: {att.id} · Ticket: {att.ticketCode}
                          {submittedUtr ? ` · UTR: ${submittedUtr}` : ' · UTR: Not submitted'}
                        </small>
                        <small style={{ display: 'block', marginTop: 2 }}>
                          Registered: {new Date(att.registeredAt).toLocaleString()}
                          {att.paymentSubmittedAt ? ` · UTR Submitted: ${new Date(att.paymentSubmittedAt).toLocaleString()}` : ''}
                          {att.paymentReviewedAt
                            ? ` · Reviewed: ${new Date(att.paymentReviewedAt).toLocaleString()}${att.paymentReviewedBy ? ` by ${att.paymentReviewedBy}` : ''}`
                            : ''}
                        </small>
                      </div>
                      <div className="studio-item-actions">
                        {att.paymentStatus === 'payment_pending' && submittedUtr && (() => {
                          const isSelfRegistration = Boolean(
                            authUser?.email &&
                              att.email.trim().toLowerCase() === authUser.email.trim().toLowerCase(),
                          )
                          return (
                          <>
                            <button
                              type="button"
                              className="solid-button"
                              disabled={verifyingPaymentId === att.id || checkingInId === att.id || isSelfRegistration}
                              title={
                                isSelfRegistration
                                  ? 'Admins cannot approve their own event payment'
                                  : undefined
                              }
                              onClick={() => {
                                setVerifyingPaymentId(att.id)
                                void handleReviewPayment(att.id, true)
                                  .catch((err) => setToast(err instanceof Error ? err.message : 'Payment approval failed.'))
                                  .finally(() => setVerifyingPaymentId(null))
                              }}
                            >
                              {isSelfRegistration ? 'Self-approval blocked' : 'Approve Paid'}
                            </button>
                            <button
                              type="button"
                              className="outline-button"
                              disabled={verifyingPaymentId === att.id || checkingInId === att.id}
                              onClick={() => {
                                setVerifyingPaymentId(att.id)
                                void handleReviewPayment(att.id, false)
                                  .catch((err) => setToast(err instanceof Error ? err.message : 'Payment rejection failed.'))
                                  .finally(() => setVerifyingPaymentId(null))
                              }}
                            >
                              Reject
                            </button>
                          </>
                          )
                        })()}
                        {att.status === 'CHECKED_IN' && (
                          <button
                            type="button"
                            className="outline-button"
                            onClick={() => {
                              const matchedCert = adminCertificates.find((c) => c.registrationId === att.id)
                              const url = matchedCert
                                ? buildCertificateVerificationUrl(matchedCert.verificationToken)
                                : `${window.location.origin}/verify?uid=${encodeURIComponent(att.ticketCode)}`
                              void navigator.clipboard
                                .writeText(url)
                                .then(() => notify(`Copied certificate link for ${att.name}`, 'Check-In', `Copied certificate link: ${att.name}`))
                                .catch(() => setToast(url))
                            }}
                          >
                            <Award size={14} /> Cert Link
                          </button>
                        )}
                        {checkInEligible ? (
                          <button
                            type="button"
                            className="solid-button"
                            disabled={checkingInId === att.id}
                            onClick={() => {
                              setCheckingInId(att.id)
                              void handleToggleCheckIn(att.id, true)
                                .catch((err) =>
                                  setToast(err instanceof Error ? err.message : 'Check-in update failed.'),
                                )
                                .finally(() => setCheckingInId((curr) => (curr === att.id ? null : curr)))
                            }}
                          >
                            {checkingInId === att.id ? 'Checking in…' : 'Check in'}
                          </button>
                        ) : (
                          <span className={`status ${statusBadge.tone}`}>{statusBadge.label}</span>
                        )}
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Delete attendee ${att.name}`}
                          onClick={() => removeAttendee(att.id, att.name)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  )})}
                </div>
              </div>
              <CheckInDesk
                open={checkInModalOpen}
                onClose={() => setCheckInModalOpen(false)}
                attendees={attendees}
                events={upcoming.map((event) => ({
                  id: event.id,
                  name: event.name,
                  date: event.date,
                  venue: event.venue,
                }))}
                onToggleCheckIn={handleToggleCheckIn}
                onCheckInByCode={handleCheckInByCode}
                onReviewPayment={handleReviewPayment}
                onAddAttendee={handleAddAttendee}
              />
            </>
          )}

          {tab === 'certificates' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">PARTICIPATION CREDENTIALS</span>
                  <h1>Certificate Management</h1>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {supabaseReady && (
                    <button
                      type="button"
                      className="outline-button"
                      disabled={certificatesLoading}
                      onClick={() => void refreshCertificatesList()}
                    >
                      <RefreshCw size={15} /> {certificatesLoading ? 'Refreshing…' : 'Refresh Certificates'}
                    </button>
                  )}
                </div>
              </div>

              {certificatesError && (
                <p className="registration-error" role="alert" style={{ marginBottom: 12 }}>
                  {certificatesError}
                </p>
              )}

              <div className="studio-panel">
                <div className="admin-page-heading" style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 220 }}>
                    <Search size={15} />
                    <input
                      value={certSearch}
                      onChange={(e) => setCertSearch(e.target.value)}
                      placeholder="Search by attendee, email, event, or INV-CERT-..."
                      style={{ flex: 1, minWidth: 0 }}
                    />
                  </div>
                  <div className="filter-row">
                    {(
                      [
                        ['all', `All (${adminCertificates.length})`],
                        ['issued', `Issued (${adminCertificates.filter((c) => c.status === 'issued').length})`],
                        ['revoked', `Revoked (${adminCertificates.filter((c) => c.status === 'revoked').length})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className={certStatusFilter === key ? 'active' : ''}
                        onClick={() => setCertStatusFilter(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="studio-item-list">
                  {adminCertificates
                    .filter((cert) => {
                      if (certStatusFilter !== 'all' && cert.status !== certStatusFilter) return false
                      const q = certSearch.trim().toLowerCase()
                      if (!q) return true
                      return (
                        cert.participantName.toLowerCase().includes(q) ||
                        cert.participantEmail.toLowerCase().includes(q) ||
                        cert.eventName.toLowerCase().includes(q) ||
                        cert.certificateNumber.toLowerCase().includes(q)
                      )
                    })
                    .map((cert) => (
                      <div key={cert.id} className="studio-item-row">
                        <div>
                          <strong>
                            {cert.participantName}{' '}
                            <span className="ticket-pill">{cert.certificateNumber}</span>
                            <span className="ticket-pill">
                              {cert.status === 'revoked' ? 'Revoked' : 'Valid / Issued'}
                            </span>
                          </strong>
                          <small style={{ display: 'block', marginTop: 4 }}>
                            Email: {cert.participantEmail} · Event: {cert.eventName} ({cert.eventDate})
                          </small>
                          <small style={{ display: 'block', marginTop: 2 }}>
                            Issued: {new Date(cert.issuedAt).toLocaleString()}
                            {cert.revokedAt ? ` · Revoked: ${new Date(cert.revokedAt).toLocaleString()}` : ''}
                            {cert.revokedReason ? ` · Reason: ${cert.revokedReason}` : ''}
                            {cert.reissuedAt ? ` · Reissued: ${new Date(cert.reissuedAt).toLocaleString()}` : ''}
                          </small>
                        </div>
                        <div className="studio-item-actions">
                          <button
                            type="button"
                            className="solid-button"
                            onClick={() => setPreviewCertificate(cert)}
                          >
                            <Award size={14} /> Preview / PDF
                          </button>
                          <button
                            type="button"
                            className="outline-button"
                            onClick={() => {
                              const url = buildCertificateVerificationUrl(cert.verificationToken)
                              void navigator.clipboard
                                .writeText(url)
                                .then(() => setToast(`Copied verification link for ${cert.certificateNumber}`))
                                .catch(() => setToast(url))
                            }}
                          >
                            <Copy size={14} /> Copy Verify Link
                          </button>
                          {cert.status === 'issued' ? (
                            <button
                              type="button"
                              className="outline-button"
                              disabled={certBusyId === cert.id}
                              onClick={() => void handleRevokeCertificate(cert)}
                            >
                              <ShieldAlert size={14} /> Revoke
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="outline-button"
                              disabled={certBusyId === cert.id}
                              onClick={() => void handleReissueCertificate(cert)}
                            >
                              <RotateCcw size={14} /> Reissue
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  {adminCertificates.length === 0 && !certificatesLoading && (
                    <p style={{ margin: '12px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                      No certificates issued yet. Certificates generate automatically when attendees check in.
                    </p>
                  )}
                </div>
              </div>

              {previewCertificate && (
                <div className="modal-backdrop" onClick={() => setPreviewCertificate(null)}>
                  <div
                    className="event-modal"
                    style={{ width: 'min(860px, 100%)' }}
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Certificate preview for ${previewCertificate.participantName}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="modal-close"
                      aria-label="Close certificate preview"
                      onClick={() => setPreviewCertificate(null)}
                    >
                      <X size={16} strokeWidth={1.5} />
                    </button>
                    <CertificateCard
                      certificate={previewCertificate}
                      onDone={() => setPreviewCertificate(null)}
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'projects' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">BUILDERS &amp; SUBMISSIONS</span>
                  <h1>Projects &amp; Proposal Triage</h1>
                </div>
              </div>
              <div className="studio-two-col">
                <div className="studio-panel">
                  <div className="studio-panel-head">
                    <div>
                      <span className="eyebrow">INCOMING QUEUE ({pendingProposals} pending)</span>
                      <h2>Community Proposals</h2>
                    </div>
                  </div>
                  <div className="studio-item-list">
                    {scopedSubmissions.map((sub) => (
                      <div key={sub.id} className="studio-item-row">
                        <div>
                          <strong>{sub.title} <span className="ticket-pill">{sub.reviewStatus}</span></strong>
                          <small>{sub.proposerName} · {sub.kind}</small>
                        </div>
                        <div className="studio-item-actions">
                          {sub.reviewStatus === 'Pending' && (
                            <>
                              <button type="button" className="solid-button" onClick={() => approveSubmission(sub)}>
                                Approve
                              </button>
                              <button type="button" className="outline-button" onClick={() => archiveSubmission(sub.id, sub.title)}>
                                Archive
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={`Delete proposal ${sub.title}`}
                            onClick={() => removeSubmission(sub.id, sub.title)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <CollapsiblePanel
                  eyebrow={`CATALOG (${projects.length})`}
                  title="Add / Update Projects"
                  summary="Create & status"
                  icon={<FolderGit2 size={17} className="studio-accent-icon" />}
                >
                <form className="studio-inner-form" onSubmit={handleCreateProject}>
                  <label className="studio-field">
                    Project title *
                    <input required value={projTitle} onChange={(e) => setProjTitle(e.target.value)} placeholder="e.g. Campus Energy Twin" />
                  </label>
                  <div className="studio-form-grid">
                    <label>
                      Track
                      <input value={projTrack} onChange={(e) => setProjTrack(e.target.value)} />
                    </label>
                    <label>
                      Status
                      <select value={projStatus} onChange={(e) => setProjStatus(e.target.value as ProjectStatus)}>
                        <option value="In progress">In progress</option>
                        <option value="Prototype">Prototype</option>
                        <option value="Shipped">Shipped</option>
                      </select>
                    </label>
                  </div>
                  <label className="studio-field">
                    Summary
                    <textarea rows={2} value={projSummary} onChange={(e) => setProjSummary(e.target.value)} />
                  </label>
                  <label className="studio-field">
                    Repo URL (optional)
                    <input value={projRepo} onChange={(e) => setProjRepo(e.target.value)} placeholder="https://github.com/..." />
                  </label>
                  <button type="submit" className="solid-button">
                    <Plus size={14} /> Add project
                  </button>

                  <div className="studio-item-list" style={{ marginTop: 18 }}>
                    {scopedProjects.map((p) => (
                      <div key={p.id} className="studio-item-row">
                        <div>
                          <strong>{p.title}</strong>
                          <small>{p.track || 'General'}</small>
                        </div>
                        <div className="studio-item-actions">
                          <button type="button" className="outline-button" onClick={() => cycleProjectStatus(p.id)}>
                            {p.status}
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={`Delete project ${p.title}`}
                            onClick={() => removeProject(p.id, p.title)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </form>
                </CollapsiblePanel>
              </div>
            </>
          )}

          {tab === 'enquiries' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">INBOX</span>
                  <h1>Contact &amp; Collaboration Enquiries</h1>
                </div>
              </div>

              <div className="studio-two-col">
                <div className="studio-panel">
                  <div className="studio-panel-head">
                    <div>
                      <span className="eyebrow">CONTACT FORM ({contactEnquiries.length})</span>
                      <h2>Contact Enquiries</h2>
                    </div>
                  </div>
                  {contactEnquiries.length === 0 ? (
                    <p className="studio-muted">No contact enquiries yet.</p>
                  ) : (
                    <div className="studio-item-list">
                      {contactEnquiries.map((item) => {
                        const order: EnquiryStatus[] = ['new', 'in_progress', 'resolved', 'archived']
                        const nextStatus = order[(order.indexOf(item.status) + 1) % order.length]
                        return (
                          <div key={item.id} className="studio-item-row">
                            <div>
                              <strong>
                                {item.subject} <span className="ticket-pill">{item.status}</span>
                              </strong>
                              <small>
                                {item.name} ({item.email})
                                {item.phone ? ` · ${item.phone}` : ''} · {new Date(item.created_at).toLocaleDateString()}
                              </small>
                              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                                {item.message}
                              </p>
                            </div>
                            <div className="studio-item-actions">
                              <button
                                type="button"
                                className="outline-button"
                                onClick={() => {
                                  void updateContactEnquiryStatusInSupabase(item.id, nextStatus)
                                    .then(() => {
                                      setContactEnquiries((prev) =>
                                        prev.map((e) => (e.id === item.id ? { ...e, status: nextStatus } : e)),
                                      )
                                      notify(`Marked enquiry "${item.subject}" as ${nextStatus}`, 'Club', `Enquiry status -> ${nextStatus}`)
                                    })
                                    .catch((err) => setToast(err instanceof Error ? err.message : 'Failed to update enquiry'))
                                }}
                              >
                                Mark {nextStatus}
                              </button>
                              <button
                                type="button"
                                className="icon-button"
                                aria-label={`Delete enquiry ${item.subject}`}
                                onClick={() => {
                                  if (!window.confirm(`Delete enquiry "${item.subject}"?`)) return
                                  void deleteContactEnquiryInSupabase(item.id)
                                    .then(() => {
                                      setContactEnquiries((prev) => prev.filter((e) => e.id !== item.id))
                                      notify(`Deleted enquiry "${item.subject}"`, 'Club', 'Deleted contact enquiry')
                                    })
                                    .catch((err) => setToast(err instanceof Error ? err.message : 'Failed to delete enquiry'))
                                }}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className="studio-panel">
                  <div className="studio-panel-head">
                    <div>
                      <span className="eyebrow">PARTNERSHIPS ({collabEnquiries.length})</span>
                      <h2>Collaboration Enquiries</h2>
                    </div>
                  </div>
                  {collabEnquiries.length === 0 ? (
                    <p className="studio-muted">No collaboration enquiries yet.</p>
                  ) : (
                    <div className="studio-item-list">
                      {collabEnquiries.map((item) => {
                        const order: EnquiryStatus[] = ['new', 'in_progress', 'resolved', 'archived']
                        const nextStatus = order[(order.indexOf(item.status) + 1) % order.length]
                        return (
                          <div key={item.id} className="studio-item-row">
                            <div>
                              <strong>
                                {item.organization} <span className="ticket-pill">{item.collaboration_type}</span>{' '}
                                <span className="ticket-pill">{item.status}</span>
                              </strong>
                              <small>
                                {item.name} ({item.email}) · {new Date(item.created_at).toLocaleDateString()}
                              </small>
                              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                                {item.message}
                              </p>
                            </div>
                            <div className="studio-item-actions">
                              <button
                                type="button"
                                className="outline-button"
                                onClick={() => {
                                  void updateCollaborationEnquiryStatusInSupabase(item.id, nextStatus)
                                    .then(() => {
                                      setCollabEnquiries((prev) =>
                                        prev.map((e) => (e.id === item.id ? { ...e, status: nextStatus } : e)),
                                      )
                                      notify(`Marked collaboration "${item.organization}" as ${nextStatus}`, 'Club', `Collab status -> ${nextStatus}`)
                                    })
                                    .catch((err) => setToast(err instanceof Error ? err.message : 'Failed to update enquiry'))
                                }}
                              >
                                Mark {nextStatus}
                              </button>
                              <button
                                type="button"
                                className="icon-button"
                                aria-label={`Delete collaboration ${item.organization}`}
                                onClick={() => {
                                  if (!window.confirm(`Delete collaboration from "${item.organization}"?`)) return
                                  void deleteCollaborationEnquiryInSupabase(item.id)
                                    .then(() => {
                                      setCollabEnquiries((prev) => prev.filter((e) => e.id !== item.id))
                                      notify(`Deleted collaboration "${item.organization}"`, 'Club', 'Deleted collab enquiry')
                                    })
                                    .catch((err) => setToast(err instanceof Error ? err.message : 'Failed to delete enquiry'))
                                }}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'opportunities' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">CAREERS &amp; FELLOWSHIPS</span>
                  <h1>Opportunities Manager</h1>
                </div>
              </div>
              <div className="studio-two-col">
                <CollapsiblePanel
                  eyebrow="NEW LISTING"
                  title="Post Opportunity"
                  summary="Create form"
                  icon={<Briefcase size={17} className="studio-accent-icon" />}
                >
                <form className="studio-inner-form" onSubmit={handleCreateOpportunity}>
                  <label className="studio-field">
                    Title *
                    <input required value={oppTitle} onChange={(e) => setOppTitle(e.target.value)} placeholder="e.g. Summer AI Research Fellowship" />
                  </label>
                  <div className="studio-form-grid">
                    <label>
                      Organization
                      <input value={oppOrg} onChange={(e) => setOppOrg(e.target.value)} placeholder="INNOVANTA Labs" />
                    </label>
                    <label>
                      Category
                      <select value={oppCategory} onChange={(e) => setOppCategory(e.target.value)}>
                        <option value="Internships">Internships</option>
                        <option value="Hackathons & Competitions">Hackathons &amp; Competitions</option>
                        <option value="Workshops & Bootcamps">Workshops &amp; Bootcamps</option>
                        <option value="Research Opportunities">Research Opportunities</option>
                        <option value="Startup & Entrepreneurship">Startup &amp; Entrepreneurship</option>
                        <option value="Scholarships & Programs">Scholarships &amp; Programs</option>
                      </select>
                    </label>
                    <label>
                      Deadline
                      <input value={oppDeadline} onChange={(e) => setOppDeadline(e.target.value)} placeholder="30 November 2026" />
                    </label>
                    <label>
                      Application URL
                      <input value={oppUrl} onChange={(e) => setOppUrl(e.target.value)} placeholder="https://..." />
                    </label>
                  </div>
                  <label className="studio-field">
                    Eligibility
                    <input value={oppEligibility} onChange={(e) => setOppEligibility(e.target.value)} />
                  </label>
                  <label className="studio-field">
                    Description
                    <textarea rows={2} value={oppDesc} onChange={(e) => setOppDesc(e.target.value)} />
                  </label>
                  <button type="submit" className="solid-button">
                    <Plus size={14} /> Publish opportunity
                  </button>
                </form>
                </CollapsiblePanel>

                <div className="studio-panel">
                  <div className="studio-panel-head">
                    <div>
                      <span className="eyebrow">ACTIVE LISTINGS ({opportunities.length})</span>
                      <h2>Opportunities Board</h2>
                    </div>
                    <Download size={16} className="studio-accent-icon" />
                  </div>
                  <div className="studio-item-list">
                    {opportunities.map((opp) => (
                      <div key={opp.id} className="studio-item-row">
                        <div>
                          <strong>{opp.title}</strong>
                          <small>{opp.organization} · {opp.category} · {opp.deadline}</small>
                        </div>
                        <div className="studio-item-actions">
                          <button type="button" className="outline-button" onClick={() => cycleOppStatus(opp.id)}>
                            {opp.status}
                          </button>
                          <button type="button" className="icon-button" aria-label={`Delete ${opp.title}`} onClick={() => removeOpportunity(opp.id, opp.title)}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'teams' && (
            <>
              <div className="admin-page-heading">
                <div>
                  <span className="eyebrow">TEAMS, PARTICIPANTS &amp; LEADERS</span>
                  <h1>All Teams &amp; Members Directory</h1>
                </div>
              </div>

              <CollapsiblePanel
                eyebrow="COHORT OPERATIONS"
                title="Cohort Recruitment Status"
                summary={recruitment.state === 'open' ? 'Open for all teams' : recruitment.state === 'pending' ? 'Opening soon' : 'Closed'}
                icon={<Rocket size={17} className="studio-accent-icon" />}
                style={{ marginBottom: 16 }}
              >
                <div className="studio-pill-row">
                  {(['open', 'pending', 'closed'] as RecruitmentState[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={recruitment.state === st ? 'solid-button' : 'outline-button'}
                      onClick={() => toggleRecruitmentState(st)}
                    >
                      {st === 'open' ? 'Open (All Teams)' : st === 'pending' ? 'Opening soon' : 'Closed'}
                    </button>
                  ))}
                </div>
              </CollapsiblePanel>

              <CollapsiblePanel
                eyebrow={`EXCEL ROSTER SYNC (.XLSX) · ${supabaseReady ? 'SUPABASE SHARED DB' : 'LOCAL MODE (UNCONFIGURED)'}`}
                title="Manage Community Members via Excel"
                summary=".xlsx Import / Export"
                icon={<FileSpreadsheet size={17} className="studio-accent-icon" />}
                style={{ marginBottom: 16 }}
              >
                {!supabaseReady && (
                  <p
                    style={{
                      margin: 0,
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      font: '400 12px/1.5 var(--heading)',
                      color: 'var(--muted)',
                    }}
                  >
                    Supabase is not configured in <code>.env.local</code>, so changes are currently
                    saved to this browser&apos;s local storage. Configure{' '}
                    <code>VITE_SUPABASE_URL</code> + <code>VITE_SUPABASE_ANON_KEY</code> and apply{' '}
                    <code>supabase/migrations/20261206000000_community_members.sql</code> for
                    shared cross-device persistence.
                  </p>
                )}
                <div className="studio-pill-row" role="group" aria-label="Excel import mode">
                  <button
                    type="button"
                    className={teamExcelMode === 'replace' ? 'solid-button' : 'outline-button'}
                    onClick={() => setTeamExcelMode('replace')}
                  >
                    Replace member list
                  </button>
                  <button
                    type="button"
                    className={teamExcelMode === 'merge' ? 'solid-button' : 'outline-button'}
                    onClick={() => setTeamExcelMode('merge')}
                  >
                    Add / update without duplicates
                  </button>
                </div>
                <div className="studio-upload-row">
                  <label className="solid-button" style={{ cursor: teamExcelUploading ? 'wait' : 'pointer' }}>
                    <FileSpreadsheet size={14} />
                    <span>{teamExcelUploading ? 'Importing…' : 'Upload Excel (.xlsx)'}</span>
                    <input
                      type="file"
                      accept=".xlsx"
                      disabled={teamExcelUploading}
                      onChange={handleTeamExcelUpload}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => void downloadCoreTeamExcelTemplate(teamMembers)}
                  >
                    <Download size={14} /> Download template (.xlsx)
                  </button>
                </div>
                {pendingExcelImport && (
                  <div
                    role="region"
                    aria-label={
                      pendingExcelImport.mode === 'replace'
                        ? 'Confirm member list replacement'
                        : 'Confirm member list merge'
                    }
                    style={{
                      padding: '14px 16px',
                      borderRadius: 10,
                      border: '1px solid var(--gold)',
                      background: 'var(--bg)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <strong style={{ font: '600 13.5px var(--heading)' }}>
                      {pendingExcelImport.mode === 'replace'
                        ? `Confirm replacing all ${teamMembers.length} existing member(s) with ${pendingExcelImport.members.length} member(s) from “${pendingExcelImport.fileName}”?`
                        : `Review merge from “${pendingExcelImport.fileName}”: ${pendingExcelImport.added} added, ${pendingExcelImport.updated} updated, ${pendingExcelImport.duplicateRows} duplicate row(s) skipped.`}
                    </strong>
                    <small style={{ font: '400 12px var(--heading)', color: 'var(--muted)' }}>
                      {pendingExcelImport.mode === 'replace'
                        ? 'Outdated records not in this file will be removed from the Community page.'
                        : 'Incoming records will update matching profiles and add only new identities.'}
                      {pendingExcelImport.duplicateRows > 0
                        ? ` ${pendingExcelImport.duplicateRows} duplicate row(s) skipped.`
                        : ''}
                      {pendingExcelImport.skippedRows > 0
                        ? ` ${pendingExcelImport.skippedRows} invalid or incomplete row(s) skipped.`
                        : ''}
                    </small>
                    <div className="studio-upload-row">
                      {pendingExcelImport.mode === 'replace' && (
                        <button
                          type="button"
                          className="outline-button"
                          onClick={exportFullBackup}
                        >
                          <Download size={14} /> Download full club backup
                        </button>
                      )}
                      <button
                        type="button"
                        className="solid-button"
                        onClick={() =>
                          pendingExcelImport.mode === 'replace'
                            ? applyExcelReplacement(pendingExcelImport)
                            : applyExcelMerge(pendingExcelImport)
                        }
                      >
                        {pendingExcelImport.mode === 'replace'
                          ? 'Confirm replacement'
                          : 'Confirm merge'}
                      </button>
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => setPendingExcelImport(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                {teamExcelError && (
                  <p className="admin-error-banner" role="alert" style={{ margin: 0 }}>
                    {teamExcelError}
                  </p>
                )}
                {teamExcelInfo && (
                  <p
                    role="status"
                    style={{
                      margin: 0,
                      font: '500 12px var(--heading)',
                      color: '#28705c',
                    }}
                  >
                    {teamExcelInfo}
                  </p>
                )}
              </CollapsiblePanel>

              {subscribers.length > 0 && (
                <CollapsiblePanel
                  eyebrow={`DISPATCH LIST (${subscribers.length})`}
                  title="Newsletter & Community Subscribers"
                  summary={`${subscribers.length} subscribed`}
                  icon={<Users size={17} className="studio-accent-icon" />}
                  style={{ marginTop: 18 }}
                >
                  <div className="studio-item-list" style={{ marginTop: 12 }}>
                    {subscribers.map((sub) => (
                      <div key={sub.email} className="studio-item-row">
                        <div>
                          <strong>{sub.email}</strong>
                          <small>{sub.interest || 'All Teams'} · {new Date(sub.subscribedAt).toLocaleDateString()}</small>
                        </div>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Delete subscriber ${sub.email}`}
                          onClick={() => removeSubscriber(sub.email)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </CollapsiblePanel>
              )}

              <CollapsiblePanel
                eyebrow={`MANAGE TEAMS (${teams.length})`}
                title="Create, Rename & Organize Teams"
                summary={`${teams.length} teams`}
                icon={<Users size={17} className="studio-accent-icon" />}
                style={{ marginBottom: 16 }}
              >
                <form className="studio-form-grid" onSubmit={handleCreateTeam}>
                  <label>
                    New team name *
                    <input
                      required
                      placeholder="e.g. Cloud & Infrastructure"
                      value={newTeamTitle}
                      onChange={(e) => setNewTeamTitle(e.target.value)}
                    />
                  </label>
                  <label>
                    Description
                    <input
                      placeholder="Short focus description (optional)"
                      value={newTeamDesc}
                      onChange={(e) => setNewTeamDesc(e.target.value)}
                    />
                  </label>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <button
                      type="submit"
                      className="solid-button"
                      disabled={savingTeamId === 'creating-team'}
                    >
                      <Plus size={14} /> {savingTeamId === 'creating-team' ? 'Creating…' : 'Create team'}
                    </button>
                  </div>
                </form>
                {teamMgmtError && (
                  <p className="admin-error-banner" role="alert" style={{ margin: 0 }}>
                    {teamMgmtError}
                  </p>
                )}
              </CollapsiblePanel>

              {subscribers.length > 0 && (
                <CollapsiblePanel
                  eyebrow={`DISPATCH LIST (${subscribers.length})`}
                  title="Newsletter & Community Subscribers"
                  summary={`${subscribers.length} subscribed`}
                  icon={<Users size={17} className="studio-accent-icon" />}
                  style={{ marginTop: 18 }}
                >
                  <div className="studio-item-list" style={{ marginTop: 12 }}>
                    {subscribers.map((sub) => (
                      <div key={sub.email} className="studio-item-row">
                        <div>
                          <strong>{sub.email}</strong>
                          <small>{sub.interest || 'All Teams'} · {new Date(sub.subscribedAt).toLocaleDateString()}</small>
                        </div>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Delete subscriber ${sub.email}`}
                          onClick={() => removeSubscriber(sub.email)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </CollapsiblePanel>
              )}

              <div className="studio-team-summary-grid">
                {teams
                  .map((dept) => {
                    const membersInTeam = teamMembers.filter((m) => m.team === dept.title)
                    const currentLeader = membersInTeam.find((m) => m.isLeader)
                    const isEditingThisTeam = editingTeamId === dept.id
                    const isBusyTeam = savingTeamId === dept.id || savingTeamId === `leader-${dept.title}`
                    return (
                      <div key={dept.id} className="studio-panel" style={{ padding: 18 }}>
                        {isEditingThisTeam ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <input
                              aria-label="Edit team name"
                              value={editingTeamTitle}
                              onChange={(e) => setEditingTeamTitle(e.target.value)}
                            />
                            <input
                              aria-label="Edit team description"
                              placeholder="Team description"
                              value={editingTeamDesc}
                              onChange={(e) => setEditingTeamDesc(e.target.value)}
                            />
                            <div className="studio-item-actions">
                              <button
                                type="button"
                                className="solid-button"
                                disabled={isBusyTeam}
                                onClick={() => void saveEditedTeam(dept)}
                              >
                                {isBusyTeam ? 'Saving…' : 'Save'}
                              </button>
                              <button
                                type="button"
                                className="outline-button"
                                disabled={isBusyTeam}
                                onClick={() => setEditingTeamId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="studio-panel-head">
                              <div>
                                <span className="eyebrow">{membersInTeam.length} PARTICIPANTS</span>
                                <h2 style={{ fontSize: 18 }}>{dept.title}</h2>
                              </div>
                              <div className="studio-item-actions">
                                <button
                                  type="button"
                                  className="outline-button"
                                  disabled={isBusyTeam}
                                  onClick={() => startEditingTeam(dept)}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="icon-button"
                                  disabled={isBusyTeam}
                                  aria-label={`Delete team ${dept.title}`}
                                  onClick={() => void handleDeleteTeam(dept)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                            <label className="studio-field" style={{ fontSize: 12 }}>
                              Team Leader
                              <select
                                aria-label={`Team leader for ${dept.title}`}
                                value={currentLeader?.id ?? ''}
                                disabled={isBusyTeam || membersInTeam.length === 0}
                                onChange={(e) =>
                                  void handleAssignTeamLeader(dept.title, e.target.value)
                                }
                              >
                                <option value="">
                                  {membersInTeam.length === 0 ? 'Add members first' : 'Unassigned'}
                                </option>
                                {membersInTeam.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name} ({m.roleTitle})
                                  </option>
                                ))}
                              </select>
                            </label>
                          </>
                        )}
                      </div>
                    )
                  })}
              </div>

              <div className="studio-two-col">
                <CollapsiblePanel
                  eyebrow="ADD PARTICIPANT"
                  title="Add Member or Leader"
                  summary="Quick add"
                  icon={<Users size={17} className="studio-accent-icon" />}
                >
                <form className="studio-inner-form" onSubmit={handleAddTeamMember}>
                  <label className="studio-field">
                    Full name *
                    <input
                      required
                      placeholder="e.g. Priya Sharma"
                      value={tmName}
                      onChange={(e) => setTmName(e.target.value)}
                    />
                  </label>
                  <label className="studio-field">
                    Email
                    <input
                      type="email"
                      placeholder="priya@innovanta.org (optional)"
                      value={tmEmail}
                      onChange={(e) => setTmEmail(e.target.value)}
                    />
                  </label>
                  <div className="studio-form-grid">
                    <label>
                      Team / Pod
                      <select value={tmTeam} onChange={(e) => setTmTeam(e.target.value)}>
                        {teamSelectOptions.length === 0 && (
                          <option value="">Create a team first</option>
                        )}
                        {teamSelectOptions.map((title) => (
                          <option key={title} value={title}>{title}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Role title
                      <input
                        placeholder="e.g. ML Engineer"
                        value={tmRole}
                        onChange={(e) => setTmRole(e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="studio-toggle-row">
                    <input
                      type="checkbox"
                      checked={tmLeader}
                      onChange={(e) => setTmLeader(e.target.checked)}
                    />
                    <span>Assign as Team Leader</span>
                  </label>
                  {tmError && (
                    <p className="admin-error-banner" role="alert" style={{ margin: 0 }}>
                      {tmError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="solid-button"
                    disabled={savingMemberId === 'creating'}
                  >
                    <Plus size={14} /> {savingMemberId === 'creating' ? 'Adding…' : 'Add to team'}
                  </button>
                </form>
                </CollapsiblePanel>

                <div className="studio-panel">
                  <div className="studio-panel-head">
                    <div>
                      <span className="eyebrow">ROSTER ({teamMembers.length})</span>
                      <h2>Participants &amp; Leaders</h2>
                    </div>
                    <div className="studio-item-actions" style={{ flexWrap: 'wrap' }}>
                      {hasDemoMembers && (
                        <button
                          type="button"
                          className="outline-button"
                          disabled={teamExcelUploading}
                          onClick={() => void removeDemoMembers()}
                        >
                          Remove demo members
                        </button>
                      )}
                      {teamMembers.some((m) => m.status === 'Alumni') && (
                        <button
                          type="button"
                          className="outline-button"
                          disabled={teamExcelUploading}
                          onClick={() => void removeOutdatedMembers()}
                        >
                          Remove Alumni
                        </button>
                      )}
                      {teamMembers.length > 0 && (
                        <button
                          type="button"
                          className="outline-button"
                          disabled={teamExcelUploading}
                          onClick={() => void clearAllTeamMembers()}
                        >
                          Clear all
                        </button>
                      )}
                    </div>
                  </div>
                  {rosterError && (
                    <p className="admin-error-banner" role="alert" style={{ margin: 0 }}>
                      {rosterError}
                    </p>
                  )}
                  <div className="studio-form-grid">
                    <select
                      aria-label="Filter by team"
                      value={teamFilter}
                      onChange={(e) => setTeamFilter(e.target.value)}
                    >
                      <option value="All Teams">All Teams</option>
                      {Array.from(
                        new Set([
                          ...teams.map((t) => t.title),
                          ...teamMembers.map((m) => m.team).filter(Boolean),
                        ]),
                      ).map((dept) => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                    <input
                      aria-label="Search participants"
                      placeholder="Search name, email, or role"
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                    />
                  </div>

                  {teamLoading ? (
                    <p className="studio-muted">Loading community members from Supabase…</p>
                  ) : (
                  <div className="studio-item-list">
                    {teamMembers
                      .filter((m) => (teamFilter === 'All Teams' ? true : m.team === teamFilter))
                      .filter((m) => {
                        const q = teamSearch.trim().toLowerCase()
                        if (!q) return true
                        return `${m.name} ${m.email} ${m.roleTitle} ${m.team} ${m.skills ?? ''} ${m.cohort ?? ''}`
                          .toLowerCase()
                          .includes(q)
                      })
                      .map((m) => {
                        const isEditing = editingMemberId === m.id && editingDraft?.id === m.id
                        const isSaving = savingMemberId === m.id
                        const departmentChoices = Array.from(
                          new Set([
                            ...teams.map((t) => t.title),
                            ...communityDepartments.map((d) => d.title),
                            ...(editingDraft?.team ? [editingDraft.team] : []),
                          ]),
                        )
                        return (
                          <div key={m.id} className="studio-item-row">
                            <div style={{ flex: 1, minWidth: 220 }}>
                              {isEditing && editingDraft ? (
                                <div className="studio-form-grid" style={{ marginBottom: 8 }}>
                                  <input
                                    aria-label="Member name"
                                    placeholder="Name *"
                                    value={editingDraft.name}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, name: e.target.value })
                                    }
                                  />
                                  <input
                                    aria-label="Member email"
                                    placeholder="Email"
                                    value={editingDraft.email}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, email: e.target.value })
                                    }
                                  />
                                  <select
                                    aria-label="Member team"
                                    value={editingDraft.team}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, team: e.target.value })
                                    }
                                  >
                                    {departmentChoices.map((dept) => (
                                      <option key={dept} value={dept}>{dept}</option>
                                    ))}
                                  </select>
                                  <input
                                    aria-label="Member role"
                                    placeholder="Designation / Role"
                                    value={editingDraft.roleTitle}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, roleTitle: e.target.value })
                                    }
                                  />
                                  <input
                                    aria-label="Member cohort"
                                    placeholder="Cohort / Year"
                                    value={editingDraft.cohort ?? ''}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, cohort: e.target.value })
                                    }
                                  />
                                  <input
                                    aria-label="Member skills"
                                    placeholder="Skills / Focus"
                                    value={editingDraft.skills ?? ''}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, skills: e.target.value })
                                    }
                                  />
                                  <input
                                    aria-label="Member phone"
                                    placeholder="Phone / Contact"
                                    value={editingDraft.phone ?? ''}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, phone: e.target.value })
                                    }
                                  />
                                  <input
                                    aria-label="Member LinkedIn"
                                    placeholder="LinkedIn URL (https://...)"
                                    value={editingDraft.linkedin ?? ''}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, linkedin: e.target.value })
                                    }
                                  />
                                  <input
                                    aria-label="Member Photo URL"
                                    placeholder="Photo URL (https://... or data URL)"
                                    value={editingDraft.photoUrl ?? ''}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, photoUrl: e.target.value })
                                    }
                                  />
                                  <textarea
                                    aria-label="Member bio"
                                    placeholder="Short bio / notes"
                                    rows={2}
                                    style={{ gridColumn: '1 / -1' }}
                                    value={editingDraft.bio ?? ''}
                                    onChange={(e) =>
                                      setEditingDraft({ ...editingDraft, bio: e.target.value })
                                    }
                                  />
                                </div>
                              ) : (
                                <>
                                  <strong>
                                    {m.name}{' '}
                                    {m.isLeader && <span className="ticket-pill">Team Leader</span>}{' '}
                                    <span className="ticket-pill">{m.status}</span>
                                  </strong>
                                  <small>
                                    {m.roleTitle} · {m.team}
                                    {m.email ? ` · ${m.email}` : ''}
                                  </small>
                                </>
                              )}
                            </div>

                            <div className="studio-item-actions" style={{ flexWrap: 'wrap' }}>
                              {isEditing ? (
                                <>
                                  <button
                                    type="button"
                                    className="solid-button"
                                    disabled={isSaving}
                                    onClick={() => void saveEditedMember()}
                                  >
                                    {isSaving ? 'Saving…' : 'Save'}
                                  </button>
                                  <button
                                    type="button"
                                    className="outline-button"
                                    disabled={isSaving}
                                    onClick={cancelEditingMember}
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className={m.isLeader ? 'solid-button' : 'outline-button'}
                                    disabled={isSaving}
                                    onClick={() =>
                                      void patchTeamMember(
                                        m.id,
                                        { isLeader: !m.isLeader },
                                        `${m.name} ${m.isLeader ? 'removed from' : 'promoted to'} Team Leader`,
                                      )
                                    }
                                  >
                                    {m.isLeader ? 'Leader' : 'Make leader'}
                                  </button>
                                  <button
                                    type="button"
                                    className="outline-button"
                                    disabled={isSaving}
                                    onClick={() => startEditingMember(m)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="outline-button"
                                    disabled={isSaving}
                                    onClick={() => {
                                      const order: ClubTeamMember['status'][] = ['Active', 'Onboarding', 'Alumni']
                                      const nextStatus = order[(order.indexOf(m.status) + 1) % order.length]
                                      void patchTeamMember(m.id, { status: nextStatus }, `${m.name} → ${nextStatus}`)
                                    }}
                                  >
                                    {m.status}
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-button"
                                    disabled={isSaving}
                                    aria-label={`Remove ${m.name}`}
                                    onClick={() => void removeTeamMember(m.id, m.name)}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )
                      })}
                  </div>
                  )}
                </div>
              </div>

              <CollapsiblePanel
                eyebrow={`VACANT POSITIONS (${openRoles.length})`}
                title="Open Roles on Community Page"
                summary={`${openRoles.length} role${openRoles.length === 1 ? '' : 's'}`}
                icon={<Users size={17} className="studio-accent-icon" />}
                style={{ marginTop: 18 }}
              >
                {openRoles.length === 0 ? (
                  <p className="studio-muted" style={{ marginTop: 10 }}>No open roles listed.</p>
                ) : (
                  <div className="studio-item-list" style={{ marginTop: 12 }}>
                    {openRoles.map((role) => (
                      <div key={role.id} className="studio-item-row">
                        <div>
                          <strong>{role.roleTitle} <span className="ticket-pill">{role.department}</span></strong>
                          <small>{role.skills} · {role.deadline}</small>
                        </div>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Delete open role ${role.roleTitle}`}
                          onClick={() => removeOpenRole(role.id, role.roleTitle)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CollapsiblePanel>
            </>
          )}
        </div>
      </div>
      {editingEventModal && (
        <Suspense fallback={null}>
          <AdminEventEditModal
            initialDraft={editingEventModal.draft}
            previousRow={editingEventModal.row}
            supabaseReady={supabaseReady}
            isAuthorizedAdmin={isSuperAdmin}
            onClose={() => setEditingEventModal(null)}
            onSave={handleSaveEditedEvent}
          />
        </Suspense>
      )}
    </main>
  )
}
