import { communityDepartments } from '../data/communityDepartments'
import type { ClubTeamMember } from './clubStore'

export interface TeamExcelParseSuccess {
  ok: true
  members: ClubTeamMember[]
  teamsDiscovered: string[]
  skippedRows: number
  duplicateRows: number
  sheetName: string
}

export interface TeamExcelParseError {
  ok: false
  error: string
}

export type TeamExcelParseResult = TeamExcelParseSuccess | TeamExcelParseError

type CanonicalField =
  | 'name'
  | 'team'
  | 'roleTitle'
  | 'email'
  | 'leader'
  | 'leadershipRole'
  | 'status'
  | 'bio'
  | 'skills'
  | 'cohort'
  | 'linkedin'
  | 'phone'

const HEADER_ALIASES: Record<string, CanonicalField> = {
  name: 'name',
  fullname: 'name',
  membername: 'name',
  studentname: 'name',
  department: 'team',
  dept: 'team',
  team: 'team',
  pod: 'team',
  vertical: 'team',
  wing: 'team',
  designation: 'roleTitle',
  position: 'roleTitle',
  role: 'roleTitle',
  roletitle: 'roleTitle',
  title: 'roleTitle',
  jobtitle: 'roleTitle',
  email: 'email',
  emailaddress: 'email',
  officialemail: 'email',
  mail: 'email',
  leader: 'leader',
  isleader: 'leader',
  lead: 'leader',
  teamleader: 'leader',
  leadership: 'leadershipRole',
  leadershiprole: 'leadershipRole',
  status: 'status',
  memberstatus: 'status',
  state: 'status',
  bio: 'bio',
  about: 'bio',
  description: 'bio',
  notes: 'bio',
  summary: 'bio',
  skills: 'skills',
  skill: 'skills',
  expertise: 'skills',
  focus: 'skills',
  cohort: 'cohort',
  year: 'cohort',
  batch: 'cohort',
  semester: 'cohort',
  linkedin: 'linkedin',
  linkedinurl: 'linkedin',
  linkedinprofile: 'linkedin',
  profileurl: 'linkedin',
  phone: 'phone',
  phonenumber: 'phone',
  contact: 'phone',
  mobile: 'phone',
}

function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

function normalizeText(raw: unknown): string {
  return String(raw ?? '').trim()
}

function normalizeDepartment(raw: string, knownTeams: string[]): string {
  const clean = raw.trim()
  if (!clean) return ''

  const simplify = (value: string) =>
    value
      .toLowerCase()
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()

  const target = simplify(clean)
  const exact = knownTeams.find((title) => simplify(title) === target)
  if (exact) return exact

  const partial = knownTeams.find(
    (title) => simplify(title).includes(target) || target.includes(simplify(title)),
  )
  return partial ?? clean
}

function parseLeadership(
  leaderCell: string,
  leadershipRoleCell: string,
  roleTitle: string,
  hasLeaderColumn: boolean,
): { isLeader: boolean; leadershipRole?: string } {
  const rawLeader = leaderCell.trim()
  const rawLeadershipRole = leadershipRoleCell.trim()
  const lowerLeader = rawLeader.toLowerCase()
  const lowerLeadershipRole = rawLeadershipRole.toLowerCase()

  const truthyTokens = new Set(['yes', 'true', '1', 'y', 'leader', 'lead', 'head', 'core'])
  const falsyTokens = new Set(['no', 'false', '0', 'n', 'none', 'member', '-', 'na', 'n/a'])

  if (rawLeadershipRole && !falsyTokens.has(lowerLeadershipRole)) {
    return {
      isLeader: true,
      leadershipRole: truthyTokens.has(lowerLeadershipRole) ? undefined : rawLeadershipRole,
    }
  }

  if (rawLeader) {
    if (falsyTokens.has(lowerLeader)) return { isLeader: false }
    if (truthyTokens.has(lowerLeader)) return { isLeader: true }
    return { isLeader: true, leadershipRole: rawLeader }
  }

  if (!hasLeaderColumn && /\b(lead|leader|head|president|director|chair)\b/i.test(roleTitle)) {
    return { isLeader: true }
  }

  return { isLeader: false }
}

function parseMemberStatus(raw: string): ClubTeamMember['status'] {
  const lower = raw.trim().toLowerCase()
  if (lower === 'onboarding' || lower === 'pending') return 'Onboarding'
  if (lower === 'alumni' || lower === 'inactive' || lower === 'former') return 'Alumni'
  return 'Active'
}

function sanitizeSafeUrl(raw: string): string | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString()
    }
  } catch {
    // ignore invalid URLs
  }
  return undefined
}

export function memberIdentityKeys(member: Pick<ClubTeamMember, 'name' | 'email' | 'team'>): string[] {
  const keys: string[] = []
  const cleanEmail = member.email.trim().toLowerCase()
  if (cleanEmail) {
    keys.push(`email:${cleanEmail}`)
  }
  const cleanName = member.name.trim().toLowerCase()
  const cleanTeam = member.team.trim().toLowerCase()
  if (cleanName) {
    keys.push(`name:${cleanName}::${cleanTeam}`)
  }
  return keys
}

/**
 * Merges incoming Excel members into an existing roster without creating duplicates.
 * Matches existing records by email (when present) or normalized name + department.
 */
export function mergeTeamMembers(
  existing: ClubTeamMember[],
  incoming: ClubTeamMember[],
): { merged: ClubTeamMember[]; added: number; updated: number } {
  const next = [...existing]
  const indexByKey = new Map<string, number>()

  next.forEach((member, idx) => {
    memberIdentityKeys(member).forEach((key) => {
      if (!indexByKey.has(key)) indexByKey.set(key, idx)
    })
  })

  let added = 0
  let updated = 0

  incoming.forEach((item) => {
    const keys = memberIdentityKeys(item)
    const matchedIdx = keys.map((k) => indexByKey.get(k)).find((idx) => idx !== undefined)

    if (matchedIdx !== undefined) {
      const prev = next[matchedIdx]
      next[matchedIdx] = {
        ...prev,
        ...item,
        id: prev.id,
      }
      updated += 1
    } else {
      const insertIdx = next.length
      next.push(item)
      keys.forEach((key) => indexByKey.set(key, insertIdx))
      added += 1
    }
  })

  return { merged: next, added, updated }
}

/**
 * Parses an uploaded `.xlsx` or `.xls` workbook into deduplicated, validated `ClubTeamMember[]` records.
 */
export async function parseTeamExcelFile(
  file: File,
  options?: { knownTeams?: string[] },
): Promise<TeamExcelParseResult> {
  const lowerName = file.name.toLowerCase()
  if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) {
    return {
      ok: false,
      error: 'Unsupported file format. Please upload an Excel file (.xlsx or .xls).',
    }
  }

  const knownTeams = Array.from(
    new Set([
      ...(options?.knownTeams ?? []),
      ...communityDepartments.map((d) => d.title),
    ]),
  )

  try {
    const XLSX = await import('xlsx')
    const buffer = await file.arrayBuffer()
    const workbook = XLSX.read(buffer, { type: 'array' })

    const firstSheetName = workbook.SheetNames.find((name) => {
      const ws = workbook.Sheets[name]
      return ws && ws['!ref']
    })

    if (!firstSheetName) {
      return { ok: false, error: 'The uploaded Excel file has no readable worksheets.' }
    }

    const sheet = workbook.Sheets[firstSheetName]
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })

    const headerRowIndex = rows.findIndex(
      (row) => Array.isArray(row) && row.some((cell) => normalizeText(cell).length > 0),
    )

    if (headerRowIndex === -1) {
      return { ok: false, error: 'The uploaded Excel sheet is empty.' }
    }

    const rawHeaders = rows[headerRowIndex].map((cell) => normalizeText(cell))
    const mappedColumns = rawHeaders.map((header) => HEADER_ALIASES[normalizeHeader(header)] ?? null)

    const missingRequired: string[] = []
    if (!mappedColumns.includes('name')) missingRequired.push('Name')
    if (!mappedColumns.includes('team')) missingRequired.push('Department / Team')
    if (!mappedColumns.includes('roleTitle')) missingRequired.push('Designation / Position')

    if (missingRequired.length > 0) {
      return {
        ok: false,
        error: `Missing required column(s): ${missingRequired.join(', ')}. Ensure the header row includes Name, Department, and Designation.`,
      }
    }

    const hasLeaderColumn =
      mappedColumns.includes('leader') || mappedColumns.includes('leadershipRole')

    const dataRows = rows.slice(headerRowIndex + 1)
    const members: ClubTeamMember[] = []
    const seenKeys = new Set<string>()
    let skippedRows = 0
    let duplicateRows = 0
    const batchStamp = Date.now()

    dataRows.forEach((row, idx) => {
      if (!Array.isArray(row) || row.every((cell) => normalizeText(cell).length === 0)) {
        return
      }

      const fields: Partial<Record<CanonicalField, string>> = {}
      const extraFields: { label: string; value: string }[] = []

      rawHeaders.forEach((headerLabel, colIndex) => {
        const value = normalizeText(row[colIndex])
        if (!value) return

        const canonical = mappedColumns[colIndex]
        if (canonical) {
          if (!fields[canonical]) fields[canonical] = value
        } else if (headerLabel) {
          extraFields.push({ label: headerLabel, value })
        }
      })

      const name = fields.name ?? ''
      const team = normalizeDepartment(fields.team ?? '', knownTeams)
      if (!name || !team) {
        skippedRows += 1
        return
      }

      const email = fields.email ?? ''
      const identityKeys = memberIdentityKeys({ name, email, team })
      if (identityKeys.some((k) => seenKeys.has(k))) {
        duplicateRows += 1
        return
      }
      identityKeys.forEach((k) => seenKeys.add(k))

      const roleTitle = fields.roleTitle || 'Member'
      const leadership = parseLeadership(
        fields.leader ?? '',
        fields.leadershipRole ?? '',
        roleTitle,
        hasLeaderColumn,
      )

      const member: ClubTeamMember = {
        id: `tm-xlsx-${batchStamp}-${idx}`,
        name,
        email,
        team,
        roleTitle,
        isLeader: leadership.isLeader,
        status: parseMemberStatus(fields.status ?? ''),
        ...(leadership.leadershipRole ? { leadershipRole: leadership.leadershipRole } : {}),
        ...(fields.bio ? { bio: fields.bio } : {}),
        ...(fields.skills ? { skills: fields.skills } : {}),
        ...(fields.cohort ? { cohort: fields.cohort } : {}),
        ...(sanitizeSafeUrl(fields.linkedin ?? '')
          ? { linkedin: sanitizeSafeUrl(fields.linkedin ?? '') }
          : {}),
        ...(fields.phone ? { phone: fields.phone } : {}),
        ...(extraFields.length > 0 ? { extraFields } : {}),
      }

      members.push(member)
    })

    if (members.length === 0) {
      return {
        ok: false,
        error:
          'No valid member rows were found. Each row must include at least a Name and Department.',
      }
    }

    return {
      ok: true,
      members,
      teamsDiscovered: Array.from(new Set(members.map((m) => m.team))),
      skippedRows,
      duplicateRows,
      sheetName: firstSheetName,
    }
  } catch {
    return {
      ok: false,
      error: 'Could not read the Excel file. Please ensure it is a valid .xlsx or .xls workbook.',
    }
  }
}

/**
 * Exports an `.xlsx` template pre-filled with current members so admins can edit and re-upload.
 */
export async function downloadCoreTeamExcelTemplate(members: ClubTeamMember[]): Promise<void> {
  const XLSX = await import('xlsx')
  const rows =
    members.length > 0
      ? members.map((m) => ({
          Name: m.name,
          Designation: m.roleTitle,
          Department: m.team,
          Leader: m.leadershipRole || (m.isLeader ? 'Yes' : 'No'),
          Email: m.email,
          Status: m.status,
          Skills: m.skills ?? '',
          Cohort: m.cohort ?? '',
          LinkedIn: m.linkedin ?? '',
          Bio: m.bio ?? '',
        }))
      : [
          {
            Name: 'Sample Leader',
            Designation: 'Team Lead',
            Department: 'Technology & AI',
            Leader: 'Yes',
            Email: 'lead@innovanta.org',
            Status: 'Active',
            Skills: 'TypeScript, React',
            Cohort: 'Cohort 2026',
            LinkedIn: '',
            Bio: '',
          },
          {
            Name: 'Sample Member',
            Designation: 'Full-Stack Developer',
            Department: 'Technology & AI',
            Leader: 'No',
            Email: 'member@innovanta.org',
            Status: 'Active',
            Skills: 'Node.js, Python',
            Cohort: 'Cohort 2026',
            LinkedIn: '',
            Bio: '',
          },
        ]

  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Community Members')
  XLSX.writeFile(workbook, 'innovanta-community-members-template.xlsx')
}
