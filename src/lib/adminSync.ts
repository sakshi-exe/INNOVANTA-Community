import { toAttendee, type Attendee, type AttendeeEvent } from '../data/attendees'
import type { PastEventHighlight, RegistrationStatus, UpcomingEvent } from '../data/events'
import type { OpportunityListing, OpportunityStatus } from '../data/opportunities'
import type { ProjectItem, ProjectStatus } from '../data/projects'
import type { EnquiryStatus, Tables, TablesInsert } from './database.types'
import {
  fetchEventRegistrations,
  fetchPublicEvents,
  fetchPublicOpportunities,
  fetchPublicProjects,
  invalidatePublicEventsCache,
  invalidatePublicOpportunitiesCache,
  invalidatePublicProjectsCache,
} from './publicData'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'

function toDbRegistrationStatus(
  status: RegistrationStatus,
): TablesInsert<'events'>['registration_status'] {
  if (status === 'OPEN') return 'open'
  if (status === 'CLOSED') return 'closed'
  return 'coming_soon'
}

function toDbEventFormat(format: UpcomingEvent['format']): TablesInsert<'events'>['format'] {
  if (format === 'Online' || format === 'Hybrid') return format
  return 'In-Person'
}

export function mapSupabaseProjectRow(row: Tables<'projects'>): ProjectItem {
  const tech = row.technologies?.toLowerCase() ?? ''
  let status: ProjectStatus = 'In progress'
  if (tech.includes('shipped')) status = 'Shipped'
  else if (tech.includes('prototype')) status = 'Prototype'

  return {
    id: row.id,
    title: row.title,
    track: row.category || 'Innovation & Projects',
    status,
    summary: row.description,
    repoUrl: row.project_url ?? undefined,
    coverImage: row.visual_url ?? undefined,
    contributors: [],
  }
}

export function mapSupabaseOpportunityRow(row: Tables<'opportunities'>): OpportunityListing {
  return {
    id: row.id,
    title: row.title,
    organization: row.organization || 'INNOVANTA',
    category: row.category || 'Internships',
    description: row.description,
    eligibility: row.eligibility || 'Open to all students and builders',
    deadline: row.deadline || 'Rolling',
    status: (row.status === 'open' || row.status === 'closed' ? row.status : 'pending') as OpportunityStatus,
    applicationUrl: row.application_url ?? null,
  }
}

export function mapSupabaseRegistrationRow(
  row: Tables<'event_registrations'>,
  eventsById: Map<string, AttendeeEvent>,
): Attendee {
  return toAttendee(row, eventsById.get(row.event_id))
}

export async function loadAllPublicFromSupabase(options?: {
  includeRegistrations?: boolean
}): Promise<{
  upcoming: UpcomingEvent[]
  past: PastEventHighlight[]
  projects: ProjectItem[]
  opportunities: OpportunityListing[]
  attendees: Attendee[]
} | null> {
  if (!isSupabaseConfigured()) return null

  const includeRegistrations = Boolean(options?.includeRegistrations)
  const [eventsCatalog, projectRows, opportunityRows, registrationRows] = await Promise.all([
    fetchPublicEvents(),
    fetchPublicProjects(),
    fetchPublicOpportunities(),
    includeRegistrations ? fetchEventRegistrations() : Promise.resolve([]),
  ])

  const upcoming = eventsCatalog?.upcoming ?? []
  const past = eventsCatalog?.past ?? []
  const eventsById = new Map<string, AttendeeEvent>()
  for (const ev of upcoming) eventsById.set(ev.id, { id: ev.id, name: ev.name, date: ev.date, venue: ev.venue })
  for (const ev of past) eventsById.set(ev.id, { id: ev.id, name: ev.name, date: ev.date, venue: ev.venue })

  return {
    upcoming,
    past,
    projects: (projectRows ?? []).map(mapSupabaseProjectRow),
    opportunities: (opportunityRows ?? []).map(mapSupabaseOpportunityRow),
    attendees: (registrationRows ?? []).map((row) => mapSupabaseRegistrationRow(row, eventsById)),
  }
}

export async function createEventInSupabase(
  ev: UpcomingEvent,
  creatorId?: string,
): Promise<UpcomingEvent> {
  if (!isSupabaseConfigured() || !creatorId) return ev
  const payload: TablesInsert<'events'> = {
    name: ev.name,
    category: ev.category || 'Community',
    description: ev.description,
    calendar_date: ev.calendarDate,
    date_label: ev.date,
    start_time: ev.time || 'Time to be announced',
    format: toDbEventFormat(ev.format),
    venue: ev.venue || 'Venue to be announced',
    content_status: 'published',
    registration_status: toDbRegistrationStatus(ev.status),
    entry_fee_paise: Math.max(0, Math.round(ev.entryFeePaise ?? 0)),
    registration_url: ev.registrationUrl ?? null,
    registration_platform: ev.registrationPlatform ?? 'INNOVANTA Portal',
    poster_tag: ev.posterTag ?? ev.date,
    poster_image: ev.posterImage ?? null,
    created_by: creatorId,
  }
  const { data, error } = await getSupabaseClient()
    .from('events')
    .insert(payload)
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  invalidatePublicEventsCache()
  return { ...ev, id: data.id }
}

export async function updateEventStatusInSupabase(
  id: string,
  status: RegistrationStatus,
): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient()
    .from('events')
    .update({ registration_status: toDbRegistrationStatus(status) })
    .eq('id', id)
  if (error) throw new Error(error.message)
  invalidatePublicEventsCache()
}

export async function updateEventFeeInSupabase(
  id: string,
  entryFeePaise: number,
): Promise<number> {
  const cleanPaise = Math.max(0, Math.round(entryFeePaise))
  if (!isSupabaseConfigured()) return cleanPaise
  const { data, error } = await getSupabaseClient()
    .from('events')
    .update({ entry_fee_paise: cleanPaise })
    .eq('id', id)
    .select('entry_fee_paise')
    .single()
  if (error) throw new Error(error.message)
  invalidatePublicEventsCache()
  return data.entry_fee_paise ?? cleanPaise
}

export async function deleteEventInSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient().from('events').delete().eq('id', id)
  if (error) throw new Error(error.message)
  invalidatePublicEventsCache()
}

export async function createProjectInSupabase(
  project: ProjectItem,
  creatorId?: string,
): Promise<ProjectItem> {
  if (!isSupabaseConfigured() || !creatorId) return project
  const payload: TablesInsert<'projects'> = {
    title: project.title,
    description: project.summary,
    category: project.track || 'Innovation & Projects',
    technologies: project.status,
    project_url: project.repoUrl ?? null,
    visual_url: project.coverImage ?? null,
    featured: false,
    status: 'published',
    created_by: creatorId,
  }
  const { data, error } = await getSupabaseClient()
    .from('projects')
    .insert(payload)
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  invalidatePublicProjectsCache()
  return { ...project, id: data.id }
}

export async function updateProjectStatusInSupabase(
  id: string,
  status: ProjectStatus,
): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient()
    .from('projects')
    .update({ technologies: status })
    .eq('id', id)
  if (error) throw new Error(error.message)
  invalidatePublicProjectsCache()
}

export async function deleteProjectInSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient().from('projects').delete().eq('id', id)
  if (error) throw new Error(error.message)
  invalidatePublicProjectsCache()
}

export async function createOpportunityInSupabase(
  opp: OpportunityListing,
  creatorId?: string,
): Promise<OpportunityListing> {
  if (!isSupabaseConfigured() || !creatorId) return opp
  const payload: TablesInsert<'opportunities'> = {
    title: opp.title,
    organization: opp.organization,
    category: opp.category,
    description: opp.description,
    eligibility: opp.eligibility,
    deadline: opp.deadline,
    application_url: opp.applicationUrl ?? null,
    status: opp.status,
    created_by: creatorId,
  }
  const { data, error } = await getSupabaseClient()
    .from('opportunities')
    .insert(payload)
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  invalidatePublicOpportunitiesCache()
  return { ...opp, id: data.id }
}

export async function updateOpportunityStatusInSupabase(
  id: string,
  status: OpportunityStatus,
): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient()
    .from('opportunities')
    .update({ status })
    .eq('id', id)
  if (error) throw new Error(error.message)
  invalidatePublicOpportunitiesCache()
}

export async function deleteOpportunityInSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient().from('opportunities').delete().eq('id', id)
  if (error) throw new Error(error.message)
  invalidatePublicOpportunitiesCache()
}

export async function deleteAttendeeInSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient().from('event_registrations').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function fetchContactEnquiriesFromSupabase(): Promise<Tables<'contact_enquiries'>[]> {
  if (!isSupabaseConfigured()) return []
  const { data, error } = await getSupabaseClient()
    .from('contact_enquiries')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function updateContactEnquiryStatusInSupabase(
  id: string,
  status: EnquiryStatus,
): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient()
    .from('contact_enquiries')
    .update({ status })
    .eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteContactEnquiryInSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient().from('contact_enquiries').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function fetchCollaborationEnquiriesFromSupabase(): Promise<
  Tables<'collaboration_enquiries'>[]
> {
  if (!isSupabaseConfigured()) return []
  const { data, error } = await getSupabaseClient()
    .from('collaboration_enquiries')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function updateCollaborationEnquiryStatusInSupabase(
  id: string,
  status: EnquiryStatus,
): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient()
    .from('collaboration_enquiries')
    .update({ status })
    .eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteCollaborationEnquiryInSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured()) return
  const { error } = await getSupabaseClient().from('collaboration_enquiries').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
