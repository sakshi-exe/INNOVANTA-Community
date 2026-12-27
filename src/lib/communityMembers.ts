import {
  loadOpenRoles,
  loadRecruitmentConfig,
  loadTeamMembers,
  loadTeams,
  saveOpenRoles,
  saveRecruitmentConfig,
  saveTeamMembers,
  saveTeams,
  TEAM_MEMBERS_UPDATED_EVENT,
  TEAMS_UPDATED_EVENT,
  type ClubTeam,
  type ClubTeamMember,
} from './clubStore'
import type {
  CommunityMemberRecord,
  CommunityTeamRecord,
  Json,
  PublicCommunityMemberRecord,
} from './database.types'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'
import { mergeTeamMembers } from './teamExcel'

function parseExtraFields(raw: Json): { label: string; value: string }[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const items = raw.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return []
    const label = typeof entry.label === 'string' ? entry.label.trim() : ''
    const value = typeof entry.value === 'string' ? entry.value.trim() : ''
    return label && value ? [{ label, value }] : []
  })
  return items.length > 0 ? items : undefined
}

function toClubTeamMember(row: CommunityMemberRecord): ClubTeamMember {
  return {
    id: row.id,
    name: row.name,
    email: row.email ?? '',
    team: row.department,
    roleTitle: row.designation || 'Member',
    isLeader: Boolean(row.is_leader),
    status: row.status,
    ...(row.leadership_role ? { leadershipRole: row.leadership_role } : {}),
    ...(row.bio ? { bio: row.bio } : {}),
    ...(row.skills ? { skills: row.skills } : {}),
    ...(row.cohort ? { cohort: row.cohort } : {}),
    ...(row.linkedin ? { linkedin: row.linkedin } : {}),
    ...(row.phone ? { phone: row.phone } : {}),
    ...(row.photo_url ? { photoUrl: row.photo_url } : {}),
    ...(parseExtraFields(row.extra_fields) ? { extraFields: parseExtraFields(row.extra_fields) } : {}),
  }
}

export function toPublicClubTeamMember(row: PublicCommunityMemberRecord): ClubTeamMember {
  return {
    id: row.id,
    name: row.name,
    email: '',
    team: row.department,
    roleTitle: row.designation || 'Member',
    isLeader: Boolean(row.is_leader),
    status: row.status,
    ...(row.leadership_role ? { leadershipRole: row.leadership_role } : {}),
    ...(row.photo_url ? { photoUrl: row.photo_url } : {}),
  }
}

function toDbPayload(member: Omit<ClubTeamMember, 'id'>) {
  const extraFieldsJson: Json = (member.extraFields ?? []).map((item) => ({
    label: item.label,
    value: item.value,
  }))

  return {
    name: member.name.trim(),
    email: member.email.trim(),
    department: member.team.trim(),
    designation: member.roleTitle.trim() || 'Member',
    is_leader: Boolean(member.isLeader),
    leadership_role: member.leadershipRole?.trim() || null,
    status: member.status,
    bio: member.bio?.trim() || null,
    skills: member.skills?.trim() || null,
    cohort: member.cohort?.trim() || null,
    linkedin: member.linkedin?.trim() || null,
    phone: member.phone?.trim() || null,
    photo_url: member.photoUrl?.trim() || null,
    extra_fields: extraFieldsJson,
  }
}

function throwMemberDbError(
  error: { code?: string; message: string } | null,
  fallbackContext: string,
): never {
  if (error?.code && ['42703', 'PGRST204'].includes(error.code)) {
    throw new Error(
      'The Supabase community_members.photo_url column is missing. Apply supabase/migrations/20261212000000_community_member_photos.sql in Supabase SQL Editor.',
    )
  }
  if (error?.code && ['PGRST202', 'PGRST205', '42P01'].includes(error.code)) {
    throw new Error(
      'The Supabase community_members table or RPC has not been migrated yet. Apply supabase/migrations/20261206000000_community_members.sql first.',
    )
  }
  if (error?.code === '42501') {
    throw new Error(
      'Administrator permissions are required in Supabase (authenticated profile with role = admin and verified email).',
    )
  }
  throw new Error(error?.message || fallbackContext)
}

const COMMUNITY_CACHE_TTL_MS = 45_000
let cachedPublicMembers: ClubTeamMember[] | null = null
let cachedPublicMembersAt = 0
let inflightPublicMembers: Promise<ClubTeamMember[]> | null = null
let cachedCommunityTeams: ClubTeam[] | null = null
let cachedCommunityTeamsAt = 0
let inflightCommunityTeams: Promise<ClubTeam[]> | null = null

export function invalidateCommunityCache(): void {
  cachedPublicMembers = null
  cachedPublicMembersAt = 0
  cachedCommunityTeams = null
  cachedCommunityTeamsAt = 0
}

export async function fetchPublicCommunityMembers(): Promise<ClubTeamMember[]> {
  if (!isSupabaseConfigured()) {
    return loadTeamMembers()
      .filter((m) => m.status !== 'Alumni')
      .map((member) => ({
        id: member.id,
        name: member.name,
        email: '',
        team: member.team,
        roleTitle: member.roleTitle,
        isLeader: member.isLeader,
        status: member.status,
        ...(member.leadershipRole ? { leadershipRole: member.leadershipRole } : {}),
        ...(member.bio ? { bio: member.bio } : {}),
        ...(member.skills ? { skills: member.skills } : {}),
        ...(member.github ? { github: member.github } : {}),
        ...(member.linkedin ? { linkedin: member.linkedin } : {}),
        ...(member.photoUrl ? { photoUrl: member.photoUrl } : {}),
      }))
  }

  if (cachedPublicMembers && Date.now() - cachedPublicMembersAt < COMMUNITY_CACHE_TTL_MS) {
    return cachedPublicMembers
  }
  if (inflightPublicMembers) {
    return inflightPublicMembers
  }

  inflightPublicMembers = (async () => {
    try {
      const { data, error } = await getSupabaseClient()
        .from('community_members_public')
        .select('*')
        .order('name', { ascending: true })

      if (error) {
        throwMemberDbError(error, 'Failed to load community members from Supabase.')
      }

      const mapped = (data ?? []).map(toPublicClubTeamMember)
      cachedPublicMembers = mapped
      cachedPublicMembersAt = Date.now()
      return mapped
    } finally {
      inflightPublicMembers = null
    }
  })()

  return inflightPublicMembers
}

export async function fetchAdminCommunityMembers(): Promise<ClubTeamMember[]> {
  if (!isSupabaseConfigured()) {
    return loadTeamMembers()
  }

  const { data, error } = await getSupabaseClient()
    .from('community_members')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    throwMemberDbError(error, 'Failed to load community members from Supabase.')
  }

  return (data ?? []).map(toClubTeamMember)
}

export async function createCommunityMember(
  input: Omit<ClubTeamMember, 'id'>,
  currentLocal: ClubTeamMember[],
): Promise<{ members: ClubTeamMember[]; created: ClubTeamMember }> {
  if (!isSupabaseConfigured()) {
    const created: ClubTeamMember = {
      ...input,
      id: `tm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    }
    const next = [created, ...currentLocal]
    if (!saveTeamMembers(next)) {
      throw new Error('Could not save member to browser storage (storage quota exceeded).')
    }
    return { members: next, created }
  }

  const { data, error } = await getSupabaseClient()
    .from('community_members')
    .insert(toDbPayload(input))
    .select('*')
    .single()

  if (error || !data) {
    throwMemberDbError(error, 'Failed to add member to Supabase.')
  }

  const created = toClubTeamMember(data)
  invalidateCommunityCache()
  return { members: [created, ...currentLocal], created }
}

export async function updateCommunityMember(
  id: string,
  patch: Partial<ClubTeamMember>,
  currentLocal: ClubTeamMember[],
): Promise<ClubTeamMember[]> {
  const existing = currentLocal.find((m) => m.id === id)
  if (!existing) {
    throw new Error('Member record was not found.')
  }

  const merged: ClubTeamMember = { ...existing, ...patch }

  if (!isSupabaseConfigured()) {
    const next = currentLocal.map((m) => (m.id === id ? merged : m))
    if (!saveTeamMembers(next)) {
      throw new Error('Could not save member update to browser storage.')
    }
    return next
  }

  const { data, error } = await getSupabaseClient()
    .from('community_members')
    .update(toDbPayload(merged))
    .eq('id', id)
    .select('*')
    .single()

  if (error || !data) {
    throwMemberDbError(error, 'Failed to update member in Supabase.')
  }

  const updated = toClubTeamMember(data)
  invalidateCommunityCache()
  return currentLocal.map((m) => (m.id === id ? updated : m))
}

export async function updateCommunityMemberPhoto(
  id: string,
  photoUrl: string | null,
  currentLocal: ClubTeamMember[],
): Promise<ClubTeamMember[]> {
  if (!isSupabaseConfigured()) {
    const next = currentLocal.map((m) =>
      m.id === id ? { ...m, ...(photoUrl ? { photoUrl } : { photoUrl: undefined }) } : m,
    )
    if (!saveTeamMembers(next)) {
      throw new Error('Could not save member photo to browser storage.')
    }
    return next
  }

  const { data, error } = await getSupabaseClient()
    .from('community_members')
    .update({ photo_url: photoUrl })
    .eq('id', id)
    .select('id, photo_url')
    .single()

  if (error || !data) {
    throwMemberDbError(error, 'Failed to update member photo in Supabase.')
  }

  invalidateCommunityCache()
  return currentLocal.map((m) =>
    m.id === id
      ? { ...m, ...(data.photo_url ? { photoUrl: data.photo_url } : { photoUrl: undefined }) }
      : m,
  )
}

export async function deleteCommunityMember(
  id: string,
  currentLocal: ClubTeamMember[],
): Promise<ClubTeamMember[]> {
  if (!isSupabaseConfigured()) {
    const next = currentLocal.filter((m) => m.id !== id)
    if (!saveTeamMembers(next)) {
      throw new Error('Could not persist member deletion to browser storage.')
    }
    return next
  }

  const { error } = await getSupabaseClient()
    .from('community_members')
    .delete()
    .eq('id', id)

  if (error) {
    throwMemberDbError(error, 'Failed to delete member from Supabase.')
  }

  invalidateCommunityCache()
  return currentLocal.filter((m) => m.id !== id)
}

export async function deleteOutdatedCommunityMembers(
  currentLocal: ClubTeamMember[],
): Promise<ClubTeamMember[]> {
  if (!isSupabaseConfigured()) {
    const next = currentLocal.filter((m) => m.status !== 'Alumni')
    if (!saveTeamMembers(next)) {
      throw new Error('Could not persist removal of Alumni members.')
    }
    return next
  }

  const { error } = await getSupabaseClient()
    .from('community_members')
    .delete()
    .eq('status', 'Alumni')

  if (error) {
    throwMemberDbError(error, 'Failed to delete outdated members from Supabase.')
  }

  return currentLocal.filter((m) => m.status !== 'Alumni')
}

export async function replaceAllCommunityMembers(
  incoming: ClubTeamMember[],
): Promise<ClubTeamMember[]> {
  if (!isSupabaseConfigured()) {
    if (!saveTeamMembers(incoming)) {
      throw new Error('Browser storage limit reached. Upload a smaller file or clear old data.')
    }
    return incoming
  }

  const payload: Json = incoming.map((m) => toDbPayload(m))
  const { data, error } = await getSupabaseClient().rpc('replace_community_members', {
    p_members: payload,
  })

  if (error) {
    throwMemberDbError(error, 'Failed to replace community members in Supabase.')
  }

  return (data ?? []).map(toClubTeamMember)
}

export async function mergeImportedCommunityMembers(
  existing: ClubTeamMember[],
  incoming: ClubTeamMember[],
): Promise<{ members: ClubTeamMember[]; added: number; updated: number }> {
  if (!isSupabaseConfigured()) {
    const { merged, added, updated } = mergeTeamMembers(existing, incoming)
    if (!saveTeamMembers(merged)) {
      throw new Error('Browser storage limit reached while merging members.')
    }
    return { members: merged, added, updated }
  }

  const supabase = getSupabaseClient()
  const payload: Json = incoming.map((m) => toDbPayload(m))
  const { error } = await supabase.rpc('merge_community_members', { p_members: payload })
  if (error) throwMemberDbError(error, 'Failed to merge community members in Supabase.')

  const preview = mergeTeamMembers(existing, incoming)
  const refreshed = await fetchAdminCommunityMembers()
  return {
    members: refreshed,
    added: preview.added,
    updated: preview.updated,
  }
}

export function subscribeToCommunityMembers(onUpdate: () => void): () => void {
  if (!isSupabaseConfigured()) {
    window.addEventListener(TEAM_MEMBERS_UPDATED_EVENT, onUpdate)
    window.addEventListener(TEAMS_UPDATED_EVENT, onUpdate)
    window.addEventListener('storage', onUpdate)
    return () => {
      window.removeEventListener(TEAM_MEMBERS_UPDATED_EVENT, onUpdate)
      window.removeEventListener(TEAMS_UPDATED_EVENT, onUpdate)
      window.removeEventListener('storage', onUpdate)
    }
  }

  try {
    let cancelled = false
    let channel: ReturnType<ReturnType<typeof getSupabaseClient>['channel']> | null = null
    let cancelIdle: (() => void) | null = null

    const startRealtime = () => {
      cancelIdle = null
      if (cancelled) return
      channel = getSupabaseClient()
        .channel('public:community_roster')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'community_members' },
          () => {
            invalidateCommunityCache()
            onUpdate()
          },
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'community_teams' },
          () => {
            invalidateCommunityCache()
            onUpdate()
          },
        )
        .subscribe()
    }

    if (typeof window !== 'undefined') {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
        cancelIdleCallback?: (id: number) => void
      }
      if (typeof win.requestIdleCallback === 'function') {
        const id = win.requestIdleCallback(startRealtime, { timeout: 2500 })
        cancelIdle = () => win.cancelIdleCallback?.(id)
      } else {
        const timer = window.setTimeout(startRealtime, 1800)
        cancelIdle = () => window.clearTimeout(timer)
      }
    } else {
      startRealtime()
    }

    return () => {
      cancelled = true
      cancelIdle?.()
      if (channel) {
        void getSupabaseClient().removeChannel(channel)
      }
    }
  } catch {
    return () => {}
  }
}

function toClubTeam(row: CommunityTeamRecord): ClubTeam {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
  }
}

export async function fetchCommunityTeams(): Promise<ClubTeam[]> {
  if (!isSupabaseConfigured()) {
    return loadTeams()
  }

  if (cachedCommunityTeams && Date.now() - cachedCommunityTeamsAt < COMMUNITY_CACHE_TTL_MS) {
    return cachedCommunityTeams
  }
  if (inflightCommunityTeams) {
    return inflightCommunityTeams
  }

  inflightCommunityTeams = (async () => {
    try {
      const { data, error } = await getSupabaseClient()
        .from('community_teams')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('title', { ascending: true })

      if (error) {
        throwMemberDbError(error, 'Failed to load community teams from Supabase.')
      }

      const rows = (data ?? []).map(toClubTeam)
      cachedCommunityTeams = rows
      cachedCommunityTeamsAt = Date.now()
      return rows
    } finally {
      inflightCommunityTeams = null
    }
  })()

  return inflightCommunityTeams
}

export async function createCommunityTeam(
  title: string,
  description: string,
  currentTeams: ClubTeam[],
): Promise<{ teams: ClubTeam[]; created: ClubTeam }> {
  const cleanTitle = title.trim()
  const cleanDesc = description.trim()
  if (!cleanTitle) {
    throw new Error('Team name is required.')
  }
  if (currentTeams.some((t) => t.title.toLowerCase() === cleanTitle.toLowerCase())) {
    throw new Error(`A team named "${cleanTitle}" already exists.`)
  }

  if (!isSupabaseConfigured()) {
    const created: ClubTeam = {
      id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      description: cleanDesc,
    }
    const next = [...currentTeams, created]
    if (!saveTeams(next)) {
      throw new Error('Could not save team to browser storage.')
    }
    const recCfg = loadRecruitmentConfig()
    if (!recCfg.openDepartments.includes(cleanTitle)) {
      saveRecruitmentConfig({
        ...recCfg,
        openDepartments: [...recCfg.openDepartments, cleanTitle],
      })
    }
    return { teams: next, created }
  }

  const { data, error } = await getSupabaseClient()
    .from('community_teams')
    .insert({
      title: cleanTitle,
      description: cleanDesc,
      sort_order: currentTeams.length,
    })
    .select('*')
    .single()

  if (error || !data) {
    throwMemberDbError(error, 'Failed to create team in Supabase.')
  }

  const created = toClubTeam(data)
  const recCfg = loadRecruitmentConfig()
  if (!recCfg.openDepartments.includes(cleanTitle)) {
    saveRecruitmentConfig({
      ...recCfg,
      openDepartments: [...recCfg.openDepartments, cleanTitle],
    })
  }
  return { teams: [...currentTeams, created], created }
}

export async function updateCommunityTeam(
  id: string,
  oldTitle: string,
  newTitle: string,
  newDescription: string,
  currentTeams: ClubTeam[],
  currentMembers: ClubTeamMember[],
): Promise<{ teams: ClubTeam[]; members: ClubTeamMember[] }> {
  const cleanTitle = newTitle.trim()
  const cleanDesc = newDescription.trim()
  if (!cleanTitle) {
    throw new Error('Team name cannot be empty.')
  }
  if (
    currentTeams.some(
      (t) => t.id !== id && t.title.toLowerCase() === cleanTitle.toLowerCase(),
    )
  ) {
    throw new Error(`Another team named "${cleanTitle}" already exists.`)
  }

  const titleChanged = oldTitle !== cleanTitle
  const saveRenamedRecruitmentData = () => {
    if (!titleChanged) return
    const roles = loadOpenRoles()
    saveOpenRoles(
      roles.map((r) =>
        r.department === oldTitle
          ? { ...r, department: cleanTitle as typeof r.department }
          : r,
      ),
    )
    const recCfg = loadRecruitmentConfig()
    saveRecruitmentConfig({
      ...recCfg,
      openDepartments: recCfg.openDepartments.map((d) => (d === oldTitle ? cleanTitle : d)),
    })
  }

  if (!isSupabaseConfigured()) {
    const nextTeams = currentTeams.map((t) =>
      t.id === id ? { ...t, title: cleanTitle, description: cleanDesc } : t,
    )
    if (!saveTeams(nextTeams)) {
      throw new Error('Could not update team in browser storage.')
    }
    const nextMembers = titleChanged
      ? currentMembers.map((m) => (m.team === oldTitle ? { ...m, team: cleanTitle } : m))
      : currentMembers
    if (titleChanged && !saveTeamMembers(nextMembers)) {
      if (!saveTeams(currentTeams)) {
        throw new Error('Could not update team members or restore the original team.')
      }
      throw new Error('Could not update team members after renaming team.')
    }
    saveRenamedRecruitmentData()
    return { teams: nextTeams, members: nextMembers }
  }

  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('rename_community_team', {
    p_team_id: id,
    p_new_title: cleanTitle,
    p_description: cleanDesc,
  })
  if (error) throwMemberDbError(error, 'Failed to rename team in Supabase.')
  const updatedTeam = data?.[0] ? toClubTeam(data[0]) : { id, title: cleanTitle, description: cleanDesc }
  const nextTeams = currentTeams.map((t) => (t.id === id ? updatedTeam : t))
  const nextMembers = titleChanged
    ? currentMembers.map((m) => (m.team === oldTitle ? { ...m, team: cleanTitle } : m))
    : currentMembers
  saveRenamedRecruitmentData()
  return { teams: nextTeams, members: nextMembers }
}

export async function deleteCommunityTeam(
  id: string,
  teamTitle: string,
  currentTeams: ClubTeam[],
  currentMembers: ClubTeamMember[],
  reassignToTeam?: string,
): Promise<{ teams: ClubTeam[]; members: ClubTeamMember[] }> {
  if (!reassignToTeam && currentMembers.some((member) => member.team === teamTitle)) {
    throw new Error('Move all members to another team before deleting this team.')
  }

  if (!isSupabaseConfigured()) {
    const nextTeams = currentTeams.filter((t) => t.id !== id)
    const nextMembers = reassignToTeam
      ? currentMembers.map((m) =>
          m.team === teamTitle ? { ...m, team: reassignToTeam, isLeader: false } : m,
        )
      : currentMembers.filter((m) => m.team !== teamTitle)
    if (!saveTeamMembers(nextMembers)) {
      throw new Error('Could not update members after deleting team.')
    }
    if (!saveTeams(nextTeams)) {
      if (!saveTeamMembers(currentMembers)) {
        throw new Error('Could not delete the team or restore its member assignments.')
      }
      throw new Error('Could not remove team from browser storage.')
    }
    const recCfg = loadRecruitmentConfig()
    saveRecruitmentConfig({
      ...recCfg,
      openDepartments: recCfg.openDepartments.filter((d) => d !== teamTitle),
    })
    return { teams: nextTeams, members: nextMembers }
  }

  const supabase = getSupabaseClient()
  const { error } = await supabase.rpc('delete_community_team', {
    p_team_id: id,
    p_reassign_to: reassignToTeam ?? null,
  })
  if (error) throwMemberDbError(error, 'Failed to delete team from Supabase.')

  const nextTeams = currentTeams.filter((t) => t.id !== id)
  const nextMembers = reassignToTeam
    ? currentMembers.map((m) =>
        m.team === teamTitle ? { ...m, team: reassignToTeam, isLeader: false } : m,
      )
    : currentMembers.filter((m) => m.team !== teamTitle)
  const recCfg = loadRecruitmentConfig()
  saveRecruitmentConfig({
    ...recCfg,
    openDepartments: recCfg.openDepartments.filter((d) => d !== teamTitle),
  })
  return { teams: nextTeams, members: nextMembers }
}

export async function ensureCommunityTeamsExist(
  teamTitles: string[],
  currentTeams: ClubTeam[],
): Promise<ClubTeam[]> {
  let actualTeams = currentTeams
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseClient()
      .from('community_teams')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('title', { ascending: true })
    if (error) throwMemberDbError(error, 'Failed to verify existing community teams.')
    actualTeams = (data ?? []).map(toClubTeam)
  }

  const existingLower = new Set(actualTeams.map((t) => t.title.toLowerCase()))
  const missingTitles = Array.from(
    new Set(
      teamTitles
        .map((t) => t.trim())
        .filter((t) => t.length > 0 && !existingLower.has(t.toLowerCase())),
    ),
  )
  if (missingTitles.length === 0) return actualTeams

  if (!isSupabaseConfigured()) {
    const now = Date.now()
    const created: ClubTeam[] = missingTitles.map((title, idx) => ({
      id: `team-${now}-${idx}`,
      title,
      description: `${title} team members and initiatives.`,
    }))
    const next = [...actualTeams, ...created]
    if (!saveTeams(next)) {
      throw new Error('Could not save imported teams to browser storage.')
    }
    const recCfg = loadRecruitmentConfig()
    const updatedOpen = Array.from(new Set([...recCfg.openDepartments, ...missingTitles]))
    if (updatedOpen.length !== recCfg.openDepartments.length) {
      saveRecruitmentConfig({ ...recCfg, openDepartments: updatedOpen })
    }
    return next
  }

  const payload = missingTitles.map((title, idx) => ({
    title,
    description: `${title} team members and initiatives.`,
    sort_order: actualTeams.length + idx,
  }))
  const { error } = await getSupabaseClient()
    .from('community_teams')
    .upsert(payload, { onConflict: 'title', ignoreDuplicates: true })

  if (error) {
    throwMemberDbError(error, 'Imported members, but creating new teams in Supabase failed.')
  }

  const teams = await fetchCommunityTeams()
  const recCfg = loadRecruitmentConfig()
  const updatedOpen = Array.from(new Set([...recCfg.openDepartments, ...missingTitles]))
  if (updatedOpen.length !== recCfg.openDepartments.length) {
    saveRecruitmentConfig({ ...recCfg, openDepartments: updatedOpen })
  }
  return teams
}

export async function assignTeamLeader(
  teamTitle: string,
  leaderMemberId: string,
  currentMembers: ClubTeamMember[],
): Promise<ClubTeamMember[]> {
  if (!isSupabaseConfigured()) {
    const next = currentMembers.map((m) =>
      m.team === teamTitle ? { ...m, isLeader: m.id === leaderMemberId } : m,
    )
    if (!saveTeamMembers(next)) {
      throw new Error('Could not save team leader change to browser storage.')
    }
    return next
  }

  const supabase = getSupabaseClient()
  const { error } = await supabase.rpc('assign_community_team_leader', {
    p_team_title: teamTitle,
    p_member_id: leaderMemberId || null,
  })
  if (error) throwMemberDbError(error, 'Failed to assign team leader in Supabase.')

  return currentMembers.map((m) =>
    m.team === teamTitle ? { ...m, isLeader: m.id === leaderMemberId } : m,
  )
}
