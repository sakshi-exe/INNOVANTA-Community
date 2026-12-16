import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json, Tables, TablesInsert, TablesUpdate } from './database.types'
import { getSupabaseClient } from './supabase'

export type AdminResource =
  | 'overview'
  | 'members'
  | 'events'
  | 'projects'
  | 'opportunities'
  | 'applications'
  | 'contact_enquiries'
  | 'collaboration_enquiries'
  | 'settings'

export type AdminCell = string | number | boolean | null
export type AdminRow = Record<string, AdminCell>
export type AdminFieldKind = 'text' | 'email' | 'url' | 'date' | 'number' | 'textarea' | 'select' | 'checkbox' | 'json' | 'list'

export interface AdminField {
  key: string
  label: string
  kind: AdminFieldKind
  required?: boolean
  options?: readonly { value: string; label: string }[]
}

export interface AdminResourceDefinition {
  label: string
  singular: string
  description: string
  columns: readonly { key: string; label: string }[]
  fields: readonly AdminField[]
  searchKey: string
  filterKey?: string
  filterLabel?: string
  filterOptions?: readonly { value: string; label: string }[]
  canCreate?: boolean
  canEdit?: boolean
  canDelete?: boolean
}

const contentStatusOptions = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
] as const

const enquiryStatusOptions = [
  { value: 'new', label: 'New' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'archived', label: 'Archived' },
] as const
const eventFormatValues = ['In-Person', 'Online', 'Hybrid'] as const
const contentStatusValues = ['draft', 'published', 'archived'] as const
const registrationStatusValues = ['open', 'closed', 'coming_soon', 'completed'] as const
const opportunityStatusValues = ['pending', 'open', 'closed'] as const
const applicationStatusValues = ['submitted', 'under_review', 'accepted', 'rejected', 'withdrawn'] as const
const enquiryStatusValues = ['new', 'in_progress', 'resolved', 'archived'] as const

export const adminResources: Partial<Record<AdminResource, AdminResourceDefinition>> = {
  members: {
    label: 'Members',
    singular: 'Member',
    description: 'Registered accounts and member profile details.',
    columns: [
      { key: 'full_name', label: 'Name' },
      { key: 'email', label: 'Email' },
      { key: 'role', label: 'Role' },
      { key: 'created_at', label: 'Joined' },
    ],
    fields: [],
    searchKey: 'email',
    filterKey: 'role',
    filterLabel: 'Role',
    filterOptions: [
      { value: 'member', label: 'Member' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  events: {
    label: 'Events',
    singular: 'Event',
    description: 'Published events power the public events calendar and gallery.',
    columns: [
      { key: 'name', label: 'Event' },
      { key: 'calendar_date', label: 'Date' },
      { key: 'content_status', label: 'Visibility' },
      { key: 'registration_status', label: 'Registration' },
    ],
    fields: [
      { key: 'name', label: 'Name', kind: 'text', required: true },
      { key: 'category', label: 'Category', kind: 'text', required: true },
      { key: 'description', label: 'Description', kind: 'textarea', required: true },
      { key: 'calendar_date', label: 'Calendar date', kind: 'date', required: true },
      { key: 'date_label', label: 'Date shown to visitors', kind: 'text', required: true },
      { key: 'start_time', label: 'Time', kind: 'text' },
      { key: 'format', label: 'Format', kind: 'select', options: [
        { value: 'In-Person', label: 'In-person' },
        { value: 'Online', label: 'Online' },
        { value: 'Hybrid', label: 'Hybrid' },
      ] },
      { key: 'venue', label: 'Venue', kind: 'text' },
      { key: 'content_status', label: 'Visibility', kind: 'select', options: contentStatusOptions },
      { key: 'registration_status', label: 'Registration status', kind: 'select', options: [
        { value: 'open', label: 'Open' },
        { value: 'coming_soon', label: 'Coming soon' },
        { value: 'closed', label: 'Closed' },
        { value: 'completed', label: 'Completed' },
      ] },
      { key: 'entry_fee_paise', label: 'Entry fee (₹)', kind: 'number' },
      { key: 'registration_deadline', label: 'Registration deadline', kind: 'text' },
      { key: 'registration_url', label: 'Registration URL', kind: 'url' },
      { key: 'registration_platform', label: 'Registration platform', kind: 'text' },
      { key: 'poster_tag', label: 'Poster label', kind: 'text' },
      { key: 'poster_image', label: 'Poster image URL', kind: 'url' },
      { key: 'media', label: 'Gallery media (JSON array)', kind: 'json' },
      { key: 'highlights', label: 'Highlights (one per line)', kind: 'list' },
      { key: 'speakers', label: 'Speakers (one per line)', kind: 'list' },
      { key: 'collaborators', label: 'Collaborators (one per line)', kind: 'list' },
      { key: 'communities', label: 'Communities (one per line)', kind: 'list' },
      { key: 'outcomes', label: 'Outcomes (one per line)', kind: 'list' },
    ],
    searchKey: 'name',
    filterKey: 'content_status',
    filterLabel: 'Visibility',
    filterOptions: contentStatusOptions,
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  projects: {
    label: 'Projects',
    singular: 'Project',
    description: 'Project listings shown on the public projects page.',
    columns: [
      { key: 'title', label: 'Project' },
      { key: 'category', label: 'Category' },
      { key: 'status', label: 'Visibility' },
      { key: 'featured', label: 'Featured' },
    ],
    fields: [
      { key: 'title', label: 'Title', kind: 'text', required: true },
      { key: 'description', label: 'Description', kind: 'textarea', required: true },
      { key: 'category', label: 'Category', kind: 'text' },
      { key: 'technologies', label: 'Technologies', kind: 'text' },
      { key: 'project_url', label: 'Project URL', kind: 'url' },
      { key: 'visual_url', label: 'Visual URL', kind: 'url' },
      { key: 'featured', label: 'Featured project', kind: 'checkbox' },
      { key: 'status', label: 'Visibility', kind: 'select', options: contentStatusOptions },
    ],
    searchKey: 'title',
    filterKey: 'status',
    filterLabel: 'Visibility',
    filterOptions: contentStatusOptions,
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  opportunities: {
    label: 'Opportunities',
    singular: 'Opportunity',
    description: 'Verified opportunities available to the community.',
    columns: [
      { key: 'title', label: 'Opportunity' },
      { key: 'organization', label: 'Organization' },
      { key: 'status', label: 'Status' },
      { key: 'deadline', label: 'Deadline' },
    ],
    fields: [
      { key: 'title', label: 'Title', kind: 'text', required: true },
      { key: 'organization', label: 'Organization', kind: 'text', required: true },
      { key: 'category', label: 'Category', kind: 'text', required: true },
      { key: 'description', label: 'Description', kind: 'textarea', required: true },
      { key: 'eligibility', label: 'Eligibility', kind: 'textarea' },
      { key: 'deadline', label: 'Deadline', kind: 'text' },
      { key: 'application_url', label: 'Application URL', kind: 'url' },
      { key: 'status', label: 'Status', kind: 'select', options: [
        { value: 'pending', label: 'Pending details' },
        { value: 'open', label: 'Open' },
        { value: 'closed', label: 'Closed' },
      ] },
    ],
    searchKey: 'title',
    filterKey: 'status',
    filterLabel: 'Status',
    filterOptions: [
      { value: 'pending', label: 'Pending details' },
      { value: 'open', label: 'Open' },
      { value: 'closed', label: 'Closed' },
    ],
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  applications: {
    label: 'Applications',
    singular: 'Application',
    description: 'Private member applications. Only the applicant and admins can read them.',
    columns: [
      { key: 'opportunity_id', label: 'Opportunity ID' },
      { key: 'applicant_id', label: 'Applicant ID' },
      { key: 'status', label: 'Status' },
      { key: 'created_at', label: 'Submitted' },
    ],
    fields: [
      { key: 'status', label: 'Status', kind: 'select', options: [
        { value: 'submitted', label: 'Submitted' },
        { value: 'under_review', label: 'Under review' },
        { value: 'accepted', label: 'Accepted' },
        { value: 'rejected', label: 'Rejected' },
        { value: 'withdrawn', label: 'Withdrawn' },
      ] },
      { key: 'admin_notes', label: 'Admin notes', kind: 'textarea' },
      { key: 'answers', label: 'Application answers (JSON)', kind: 'json' },
    ],
    searchKey: 'applicant_id',
    filterKey: 'status',
    filterLabel: 'Status',
    filterOptions: [
      { value: 'submitted', label: 'Submitted' },
      { value: 'under_review', label: 'Under review' },
      { value: 'accepted', label: 'Accepted' },
      { value: 'rejected', label: 'Rejected' },
      { value: 'withdrawn', label: 'Withdrawn' },
    ],
    canEdit: true,
    canDelete: true,
  },
  contact_enquiries: {
    label: 'Contact enquiries',
    singular: 'Contact enquiry',
    description: 'Private contact submissions. The public can submit, but cannot read enquiries.',
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'email', label: 'Email' },
      { key: 'subject', label: 'Subject' },
      { key: 'status', label: 'Status' },
      { key: 'created_at', label: 'Received' },
    ],
    fields: [
      { key: 'name', label: 'Name', kind: 'text', required: true },
      { key: 'email', label: 'Email', kind: 'email', required: true },
      { key: 'phone', label: 'Phone', kind: 'text' },
      { key: 'subject', label: 'Subject', kind: 'text', required: true },
      { key: 'message', label: 'Message', kind: 'textarea', required: true },
      { key: 'status', label: 'Status', kind: 'select', options: enquiryStatusOptions },
    ],
    searchKey: 'email',
    filterKey: 'status',
    filterLabel: 'Status',
    filterOptions: enquiryStatusOptions,
    canEdit: true,
    canDelete: true,
  },
  collaboration_enquiries: {
    label: 'Collaboration enquiries',
    singular: 'Collaboration enquiry',
    description: 'Private partnership submissions. The public can submit, but cannot read enquiries.',
    columns: [
      { key: 'organization', label: 'Organization' },
      { key: 'name', label: 'Contact' },
      { key: 'email', label: 'Email' },
      { key: 'status', label: 'Status' },
      { key: 'created_at', label: 'Received' },
    ],
    fields: [
      { key: 'organization', label: 'Organization', kind: 'text', required: true },
      { key: 'name', label: 'Contact person', kind: 'text', required: true },
      { key: 'email', label: 'Email', kind: 'email', required: true },
      { key: 'collaboration_type', label: 'Collaboration type', kind: 'text', required: true },
      { key: 'message', label: 'Message', kind: 'textarea', required: true },
      { key: 'status', label: 'Status', kind: 'select', options: enquiryStatusOptions },
    ],
    searchKey: 'email',
    filterKey: 'status',
    filterLabel: 'Status',
    filterOptions: enquiryStatusOptions,
    canEdit: true,
    canDelete: true,
  },
}

export interface AdminCounts {
  members: number
  events: number
  projects: number
  opportunities: number
  applications: number
  contact_enquiries: number
  collaboration_enquiries: number
}

export const emptyAdminCounts: AdminCounts = {
  members: 0,
  events: 0,
  projects: 0,
  opportunities: 0,
  applications: 0,
  contact_enquiries: 0,
  collaboration_enquiries: 0,
}

type QueryResult<T> = {
  data: T[] | null
  error: { message: string } | null
  count: number | null
}

function toAdminRow<T extends { id: string }>(record: T): AdminRow {
  const row: AdminRow = {}
  for (const [key, value] of Object.entries(record)) {
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      row[key] = value
    } else {
      row[key] = JSON.stringify(value) ?? ''
    }
  }
  return row
}

async function normalizeResult<T extends { id: string }>(
  result: PromiseLike<QueryResult<T>>,
): Promise<{ rows: AdminRow[]; count: number }> {
  const { data, error, count } = await result
  if (error) throw new Error(error.message)
  return { rows: (data ?? []).map(toAdminRow), count: count ?? 0 }
}

function pageRange(page: number) {
  const perPage = 10
  return { from: page * perPage, to: (page + 1) * perPage - 1 }
}

export async function fetchAdminRows(
  resource: Exclude<AdminResource, 'overview' | 'settings'>,
  page: number,
  search: string,
  filter: string,
) {
  const supabase = getSupabaseClient()
  const { from, to } = pageRange(page)
  const term = search.trim()
  const pattern = `%${term}%`

  switch (resource) {
    case 'members': {
      let query = supabase.from('profiles').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to)
      if (term) query = query.ilike('email', pattern)
      if (filter === 'member' || filter === 'admin') query = query.eq('role', filter)
      return normalizeResult(query)
    }
    case 'events': {
      let query = supabase.from('events').select('*', { count: 'exact' }).order('calendar_date', { ascending: false }).range(from, to)
      if (term) query = query.ilike('name', pattern)
      if (filter === 'draft' || filter === 'published' || filter === 'archived') query = query.eq('content_status', filter)
      return normalizeResult(query)
    }
    case 'projects': {
      let query = supabase.from('projects').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to)
      if (term) query = query.ilike('title', pattern)
      if (filter === 'draft' || filter === 'published' || filter === 'archived') query = query.eq('status', filter)
      return normalizeResult(query)
    }
    case 'opportunities': {
      let query = supabase.from('opportunities').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to)
      if (term) query = query.ilike('title', pattern)
      if (filter === 'pending' || filter === 'open' || filter === 'closed') query = query.eq('status', filter)
      return normalizeResult(query)
    }
    case 'applications': {
      let query = supabase.from('applications').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to)
      if (term) query = query.ilike('applicant_id', pattern)
      if (filter === 'submitted' || filter === 'under_review' || filter === 'accepted' || filter === 'rejected' || filter === 'withdrawn') {
        query = query.eq('status', filter)
      }
      return normalizeResult(query)
    }
    case 'contact_enquiries': {
      let query = supabase.from('contact_enquiries').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to)
      if (term) query = query.ilike('email', pattern)
      if (filter === 'new' || filter === 'in_progress' || filter === 'resolved' || filter === 'archived') {
        query = query.eq('status', filter)
      }
      return normalizeResult(query)
    }
    case 'collaboration_enquiries': {
      let query = supabase.from('collaboration_enquiries').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to)
      if (term) query = query.ilike('email', pattern)
      if (filter === 'new' || filter === 'in_progress' || filter === 'resolved' || filter === 'archived') {
        query = query.eq('status', filter)
      }
      return normalizeResult(query)
    }
  }
}

export async function fetchAdminEvents(): Promise<Tables<'events'>[]> {
  const { data, error } = await getSupabaseClient()
    .from('events')
    .select('*')
    .order('calendar_date', { ascending: false })
  if (error) throw new Error(error.message)
  return data
}

export async function uploadAdminEventPoster(eventId: string, file: File): Promise<string> {
  const extensionByType: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  }
  const extension = extensionByType[file.type]
  if (!extension) throw new Error('Choose a JPG, PNG, or WebP event image.')
  if (file.size > 5 * 1024 * 1024) throw new Error('The event image must be 5 MB or smaller.')

  const client = getSupabaseClient()
  const path = `${eventId}/${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await client.storage.from('event-media').upload(path, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: false,
  })
  if (uploadError) throw new Error(uploadError.message)

  const { data } = client.storage.from('event-media').getPublicUrl(path)
  const { error: updateError } = await client
    .from('events')
    .update({ poster_image: data.publicUrl })
    .eq('id', eventId)
    .select('id')
    .single()

  if (updateError) {
    const { error: cleanupError } = await client.storage.from('event-media').remove([path])
    const cleanupNotice = cleanupError ? ` The uploaded image could not be cleaned up: ${cleanupError.message}` : ''
    throw new Error(`${updateError.message}${cleanupNotice}`)
  }
  return data.publicUrl
}

async function countRows(
  supabase: SupabaseClient<Database>,
  table: keyof Database['public']['Tables'],
) {
  const { count, error } = await supabase.from(table).select('id', { count: 'exact', head: true })
  if (error) throw new Error(error.message)
  return count ?? 0
}

export async function fetchAdminCounts(): Promise<AdminCounts> {
  const supabase = getSupabaseClient()
  const [
    members,
    events,
    projects,
    opportunities,
    applications,
    contact_enquiries,
    collaboration_enquiries,
  ] = await Promise.all([
    countRows(supabase, 'profiles'),
    countRows(supabase, 'events'),
    countRows(supabase, 'projects'),
    countRows(supabase, 'opportunities'),
    countRows(supabase, 'applications'),
    countRows(supabase, 'contact_enquiries'),
    countRows(supabase, 'collaboration_enquiries'),
  ])
  return { members, events, projects, opportunities, applications, contact_enquiries, collaboration_enquiries }
}

function formString(form: FormData, key: string) {
  return String(form.get(key) ?? '').trim()
}

function formOptional(form: FormData, key: string) {
  return formString(form, key) || null
}

function formList(form: FormData, key: string) {
  return formString(form, key).split('\n').map((item) => item.trim()).filter(Boolean)
}

function formEnum<T extends string>(form: FormData, key: string, values: readonly T[]): T {
  const value = formString(form, key)
  const match = values.find((candidate) => candidate === value)
  if (!match) throw new Error(`Choose a valid ${key.replaceAll('_', ' ')}.`)
  return match
}

function isJson(value: unknown): value is Json {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') {
    return true
  }
  if (Array.isArray(value)) return value.every(isJson)
  if (typeof value !== 'object') return false
  return Object.values(value).every(isJson)
}

function formJson(form: FormData, key: string) {
  const value = formString(form, key)
  if (!value) return [] as Json[]
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed) || !isJson(parsed)) throw new Error('Expected a JSON array.')
    return parsed
  } catch (caught) {
    throw new Error(`Gallery media must be valid JSON: ${caught instanceof Error ? caught.message : 'invalid JSON'}`)
  }
}

function formJsonObject(form: FormData, key: string): Json {
  const value = formString(form, key) || '{}'
  try {
    const parsed: unknown = JSON.parse(value)
    if (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object' || !isJson(parsed)) {
      throw new Error('Expected a JSON object.')
    }
    return parsed
  } catch (caught) {
    throw new Error(`Answers must be valid JSON: ${caught instanceof Error ? caught.message : 'invalid JSON'}`)
  }
}

export async function saveAdminRecord(
  resource: Exclude<AdminResource, 'overview' | 'settings' | 'members'>,
  id: string | null,
  form: FormData,
  creatorId: string,
) {
  const client = getSupabaseClient()
  switch (resource) {
    case 'events': {
      const values = {
        name: formString(form, 'name'),
        category: formString(form, 'category'),
        description: formString(form, 'description'),
        calendar_date: formString(form, 'calendar_date'),
        date_label: formString(form, 'date_label'),
        start_time: formString(form, 'start_time') || 'Time to be announced',
        format: formEnum(form, 'format', eventFormatValues),
        venue: formString(form, 'venue') || 'Venue to be announced',
        content_status: formEnum(form, 'content_status', contentStatusValues),
        registration_status: formEnum(form, 'registration_status', registrationStatusValues),
        entry_fee_paise: Math.round(Math.max(0, Number(formString(form, 'entry_fee_paise') || '0')) * 100),
        registration_deadline: formOptional(form, 'registration_deadline'),
        registration_url: formOptional(form, 'registration_url'),
        registration_platform: formOptional(form, 'registration_platform'),
        poster_tag: formOptional(form, 'poster_tag'),
        poster_image: formOptional(form, 'poster_image'),
        media: formJson(form, 'media'),
        highlights: formList(form, 'highlights'),
        speakers: formList(form, 'speakers'),
        collaborators: formList(form, 'collaborators'),
        communities: formList(form, 'communities'),
        outcomes: formList(form, 'outcomes'),
      } satisfies TablesUpdate<'events'>
      const result = id
        ? await client.from('events').update(values).eq('id', id).select('id').single()
        : await client.from('events').insert({ ...values, created_by: creatorId } satisfies TablesInsert<'events'>).select('id').single()
      if (result.error) throw new Error(result.error.message)
      return result.data.id
    }
    case 'projects': {
      const values = {
        title: formString(form, 'title'),
        description: formString(form, 'description'),
        category: formString(form, 'category'),
        technologies: formString(form, 'technologies'),
        project_url: formOptional(form, 'project_url'),
        visual_url: formOptional(form, 'visual_url'),
        featured: form.get('featured') === 'on',
        status: formEnum(form, 'status', contentStatusValues),
      } satisfies TablesUpdate<'projects'>
      const result = id
        ? await client.from('projects').update(values).eq('id', id)
        : await client.from('projects').insert({ ...values, created_by: creatorId } satisfies TablesInsert<'projects'>)
      if (result.error) throw new Error(result.error.message)
      return
    }
    case 'opportunities': {
      const values = {
        title: formString(form, 'title'),
        organization: formString(form, 'organization'),
        category: formString(form, 'category'),
        description: formString(form, 'description'),
        eligibility: formString(form, 'eligibility') || 'To be confirmed',
        deadline: formString(form, 'deadline') || 'Not provided',
        application_url: formOptional(form, 'application_url'),
        status: formEnum(form, 'status', opportunityStatusValues),
      } satisfies TablesUpdate<'opportunities'>
      const result = id
        ? await client.from('opportunities').update(values).eq('id', id)
        : await client.from('opportunities').insert({ ...values, created_by: creatorId } satisfies TablesInsert<'opportunities'>)
      if (result.error) throw new Error(result.error.message)
      return
    }
    case 'applications': {
      if (!id) throw new Error('Applications can only be updated or removed from the admin dashboard.')
      const values = {
        status: formEnum(form, 'status', applicationStatusValues),
        admin_notes: formOptional(form, 'admin_notes'),
        answers: formJsonObject(form, 'answers'),
      } satisfies TablesUpdate<'applications'>
      const result = await client.from('applications').update(values).eq('id', id)
      if (result.error) throw new Error(result.error.message)
      return
    }
    case 'contact_enquiries': {
      if (!id) throw new Error('Enquiries are created by public form submissions.')
      const values = {
        name: formString(form, 'name'),
        email: formString(form, 'email'),
        phone: formOptional(form, 'phone'),
        subject: formString(form, 'subject'),
        message: formString(form, 'message'),
        status: formEnum(form, 'status', enquiryStatusValues),
      } satisfies TablesUpdate<'contact_enquiries'>
      const result = await client.from('contact_enquiries').update(values).eq('id', id)
      if (result.error) throw new Error(result.error.message)
      return
    }
    case 'collaboration_enquiries': {
      if (!id) throw new Error('Enquiries are created by public form submissions.')
      const values = {
        organization: formString(form, 'organization'),
        name: formString(form, 'name'),
        email: formString(form, 'email'),
        collaboration_type: formString(form, 'collaboration_type'),
        message: formString(form, 'message'),
        status: formEnum(form, 'status', enquiryStatusValues),
      } satisfies TablesUpdate<'collaboration_enquiries'>
      const result = await client.from('collaboration_enquiries').update(values).eq('id', id)
      if (result.error) throw new Error(result.error.message)
    }
  }
}

export async function deleteAdminRecord(
  resource: Exclude<AdminResource, 'overview' | 'settings' | 'members'>,
  id: string,
) {
  const client = getSupabaseClient()
  const result = await client.from(resource).delete().eq('id', id)
  if (result.error) throw new Error(result.error.message)
}
