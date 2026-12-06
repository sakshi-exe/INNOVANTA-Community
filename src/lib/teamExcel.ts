import { communityDepartments } from '../data/communityDepartments'
import type { ClubTeamMember } from './clubStore'
import { strToU8, unzipSync, zipSync } from 'fflate'

const MAX_FILE_SIZE = 10 * 1024 * 1024
const MAX_UNCOMPRESSED_SIZE = 50 * 1024 * 1024
const MAX_ROWS = 5000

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
  const value =
    typeof raw === 'string' ||
    typeof raw === 'boolean' ||
    (typeof raw === 'number' && Number.isFinite(raw))
      ? String(raw)
      : raw instanceof Date && !Number.isNaN(raw.getTime())
        ? raw.toISOString().slice(0, 10)
        : ''

  return Array.from(value)
    .filter((char) => {
      const code = char.charCodeAt(0)
      return !((code >= 0 && code <= 8) || code === 11 || code === 12 || (code >= 14 && code <= 31) || code === 127)
    })
    .join('')
    .trim()
}

function normalizeEmail(raw: string): string {
  return normalizeText(raw).toLowerCase()
}

function normalizePhone(raw: string): string {
  const clean = normalizeText(raw)
  const plus = clean.trim().startsWith('+') ? '+' : ''
  return `${plus}${clean.replace(/\D/g, '')}`.slice(0, 60)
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

function parseMemberStatus(raw: string): ClubTeamMember['status'] | null {
  const lower = raw.trim().toLowerCase()
  if (!lower || lower === 'active') return 'Active'
  if (lower === 'onboarding' || lower === 'pending') return 'Onboarding'
  if (lower === 'alumni' || lower === 'inactive' || lower === 'former') return 'Alumni'
  return null
}

function sanitizeSafeUrl(raw: string): string | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  try {
    const parsed = new URL(/^(https?:\/\/)/i.test(trimmed) ? trimmed : `https://${trimmed}`)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500)
    }
  } catch {
    // ignore invalid URLs
  }
  return undefined
}

function validateWorkbookArchive(bytes: Uint8Array): string | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let endOfDirectory = -1
  for (let offset = bytes.byteLength - 22; offset >= Math.max(0, bytes.byteLength - 65557); offset -= 1) {
    if (
      offset >= 0 &&
      offset + 22 <= bytes.byteLength &&
      view.getUint32(offset, true) === 0x06054b50 &&
      offset + 22 + view.getUint16(offset + 20, true) === bytes.byteLength
    ) {
      endOfDirectory = offset
      break
    }
  }
  if (endOfDirectory === -1) return 'The uploaded file is not a valid .xlsx workbook.'

  const diskNumber = view.getUint16(endOfDirectory + 4, true)
  const centralDirectoryDisk = view.getUint16(endOfDirectory + 6, true)
  const entriesOnDisk = view.getUint16(endOfDirectory + 8, true)
  const entryCount = view.getUint16(endOfDirectory + 10, true)
  const centralDirectorySize = view.getUint32(endOfDirectory + 12, true)
  const centralDirectoryOffset = view.getUint32(endOfDirectory + 16, true)
  const centralDirectoryEnd = centralDirectoryOffset + centralDirectorySize

  if (
    diskNumber !== 0 ||
    centralDirectoryDisk !== 0 ||
    entriesOnDisk !== entryCount ||
    entryCount === 0 ||
    entryCount > 1000 ||
    centralDirectorySize === 0xffffffff ||
    centralDirectoryOffset === 0xffffffff ||
    centralDirectoryEnd > endOfDirectory
  ) {
    return 'The uploaded workbook has an unsupported or invalid ZIP structure.'
  }

  const archiveDecoder = new TextDecoder()
  let declaredExpandedSize = 0
  let cursor = centralDirectoryOffset
  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > centralDirectoryEnd || view.getUint32(cursor, true) !== 0x02014b50) {
      return 'The uploaded workbook has an unsupported or invalid ZIP structure.'
    }
    const expandedSize = view.getUint32(cursor + 24, true)
    const filenameLength = view.getUint16(cursor + 28, true)
    const extraLength = view.getUint16(cursor + 30, true)
    const commentLength = view.getUint16(cursor + 32, true)
    const entryEnd = cursor + 46 + filenameLength + extraLength + commentLength
    if (
      expandedSize === 0xffffffff ||
      entryEnd > centralDirectoryEnd
    ) {
      return 'The uploaded workbook has an unsupported or invalid ZIP structure.'
    }

    const entryName = archiveDecoder.decode(bytes.subarray(cursor + 46, cursor + 46 + filenameLength))
    if (entryName.split(/[\\/]/).some((part) => ['__proto__', 'constructor', 'prototype'].includes(part))) {
      return 'The uploaded workbook contains an invalid archive path.'
    }
    declaredExpandedSize += expandedSize
    if (declaredExpandedSize > MAX_UNCOMPRESSED_SIZE) {
      return 'The workbook expands beyond the 50 MB processing limit.'
    }
    cursor = entryEnd
  }

  if (cursor !== centralDirectoryEnd) {
    return 'The uploaded workbook has an unsupported or invalid ZIP structure.'
  }

  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes)
  } catch {
    return 'The uploaded file is not a valid .xlsx workbook.'
  }

  const names = Object.keys(entries)
  if (!names.includes('[Content_Types].xml') || !names.includes('xl/workbook.xml')) {
    return 'The uploaded file is not a valid .xlsx workbook.'
  }
  if (names.some((name) => /^xl\/externalLinks\//i.test(name))) {
    return 'Workbooks with external links are not supported.'
  }

  const expandedSize = Object.values(entries).reduce((total, entry) => total + entry.byteLength, 0)
  if (expandedSize > MAX_UNCOMPRESSED_SIZE) {
    return 'The workbook expands beyond the 50 MB processing limit.'
  }

  const decoder = new TextDecoder()
  for (const [name, content] of Object.entries(entries)) {
    if (/\.rels$/i.test(name) && /TargetMode\s*=\s*["']External["']/i.test(decoder.decode(content))) {
      return 'Workbooks with external links are not supported.'
    }
    if (
      /^xl\/.*\.xml$/i.test(name) &&
      /<(?:[A-Za-z_][\w.-]*:)?f(?:\s|>)/.test(decoder.decode(content))
    ) {
      return 'Workbooks with formulas are not supported. Replace formulas with values and try again.'
    }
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
        email: item.email.trim() ? item.email : prev.email,
      }
      memberIdentityKeys(next[matchedIdx]).forEach((key) => {
        if (!indexByKey.has(key)) indexByKey.set(key, matchedIdx)
      })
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
 * Parses an uploaded `.xlsx` workbook into deduplicated, validated `ClubTeamMember[]` records.
 */
export async function parseTeamExcelFile(
  file: File,
  options?: { knownTeams?: string[] },
): Promise<TeamExcelParseResult> {
  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: 'Excel file exceeds the 10 MB size limit.' }
  }
  const lowerName = file.name.toLowerCase()
  if (!lowerName.endsWith('.xlsx')) {
    return {
      ok: false,
      error: 'Unsupported file format. Please save the workbook as .xlsx and upload it again.',
    }
  }

  const knownTeams = Array.from(
    new Set([
      ...(options?.knownTeams ?? []),
      ...communityDepartments.map((d) => d.title),
    ]),
  )

  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const archiveError = validateWorkbookArchive(bytes)
    if (archiveError) return { ok: false, error: archiveError }

    const { default: readXlsxFile } = await import('read-excel-file/browser')
    const workbook = await readXlsxFile(file)
    const firstSheet = workbook.find((sheet) =>
      sheet.data.some((row) => row.some((cell) => normalizeText(cell).length > 0)),
    )

    if (!firstSheet) {
      return { ok: false, error: 'The uploaded Excel file has no readable worksheets.' }
    }

    const rows = firstSheet.data

    const headerRowIndex = rows.findIndex(
      (row) => Array.isArray(row) && row.some((cell) => normalizeText(cell).length > 0),
    )

    if (headerRowIndex === -1) {
      return { ok: false, error: 'The uploaded Excel sheet is empty.' }
    }

    const rawHeaders = rows[headerRowIndex].map((cell) => normalizeText(cell))
    if (rawHeaders.length > 100) {
      return { ok: false, error: 'The worksheet exceeds the 100-column limit.' }
    }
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

    const dataRows = rows.slice(headerRowIndex + 1, headerRowIndex + 1 + MAX_ROWS)
    if (rows.length - headerRowIndex - 1 > MAX_ROWS) {
      return { ok: false, error: 'Excel file exceeds the 5,000-row limit.' }
    }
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
      let invalidRow = row.length > rawHeaders.length

      rawHeaders.forEach((headerLabel, colIndex) => {
        const value = normalizeText(row[colIndex])
        if (!value) return

        const canonical = mappedColumns[colIndex]
        if (canonical) {
          if (!fields[canonical]) fields[canonical] = value
        } else if (headerLabel) {
          if (headerLabel.length > 80 || value.length > 500) {
            invalidRow = true
          } else if (headerLabel && value) {
            extraFields.push({ label: headerLabel, value })
          }
        }
      })

      const limits: Partial<Record<CanonicalField, number>> = {
        name: 160,
        team: 160,
        roleTitle: 160,
        email: 320,
        leadershipRole: 160,
        bio: 1000,
        skills: 500,
        cohort: 100,
        linkedin: 500,
        phone: 60,
      }
      if (
        invalidRow ||
        Object.entries(fields).some(
          ([field, value]) => value.length > (limits[field as CanonicalField] ?? 500),
        ) ||
        extraFields.length > 50
      ) {
        skippedRows += 1
        return
      }

      const name = normalizeText(fields.name ?? '')
      const team = normalizeDepartment(normalizeText(fields.team ?? ''), knownTeams)
      const status = parseMemberStatus(fields.status ?? '')
      const linkedin = sanitizeSafeUrl(fields.linkedin ?? '')
      const phone = normalizePhone(fields.phone ?? '')
      if (
        !name ||
        !team ||
        status === null ||
        (fields.linkedin && !linkedin) ||
        (fields.phone && !/\d/.test(phone))
      ) {
        skippedRows += 1
        return
      }

      const email = normalizeEmail(fields.email ?? '')
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        skippedRows += 1
        return
      }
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
        roleTitle: normalizeText(roleTitle) || 'Member',
        isLeader: leadership.isLeader,
        status,
        ...(leadership.leadershipRole ? { leadershipRole: leadership.leadershipRole } : {}),
        ...(fields.bio ? { bio: normalizeText(fields.bio) } : {}),
        ...(fields.skills ? { skills: normalizeText(fields.skills) } : {}),
        ...(fields.cohort ? { cohort: normalizeText(fields.cohort) } : {}),
        ...(linkedin ? { linkedin } : {}),
        ...(phone ? { phone } : {}),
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
      sheetName: firstSheet.sheet,
    }
  } catch (caught) {
    return {
      ok: false,
      error:
        caught instanceof Error
          ? `Could not read the Excel workbook: ${caught.message}`
          : 'Could not read the Excel workbook. Please ensure it is a valid .xlsx file.',
    }
  }
}

function xmlEscape(value: string): string {
  const clean = Array.from(value)
    .filter((character) => {
      const code = character.charCodeAt(0)
      return !(
        (code >= 0 && code <= 8) ||
        code === 11 ||
        code === 12 ||
        (code >= 14 && code <= 31) ||
        code === 127
      )
    })
    .join('')
  return clean
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function columnName(index: number): string {
  let value = index + 1
  let name = ''
  while (value > 0) {
    const remainder = (value - 1) % 26
    name = String.fromCharCode(65 + remainder) + name
    value = Math.floor((value - 1) / 26)
  }
  return name
}

export function createTeamExcelWorkbook(rows: string[][]): Uint8Array<ArrayBuffer> {
  const sheetRows = rows
    .map(
      (row, rowIndex) =>
        `<row r="${rowIndex + 1}">${row
          .map(
            (value, columnIndex) =>
              `<c r="${columnName(columnIndex)}${rowIndex + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`,
          )
          .join('')}</row>`,
    )
    .join('')
  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`
  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Community Members" sheetId="1" r:id="rId1"/></sheets></workbook>'
  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
  const rootRelationships = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
  const workbookRelationships = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'

  return zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rootRelationships),
    'xl/workbook.xml': strToU8(workbook),
    'xl/_rels/workbook.xml.rels': strToU8(workbookRelationships),
    'xl/worksheets/sheet1.xml': strToU8(worksheet),
  })
}

/**
 * Exports an `.xlsx` template pre-filled with current members so admins can edit and re-upload.
 */
export async function downloadCoreTeamExcelTemplate(members: ClubTeamMember[]): Promise<void> {
  const memberRows =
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

  const headers = [
    'Name',
    'Designation',
    'Department',
    'Leader',
    'Email',
    'Status',
    'Skills',
    'Cohort',
    'LinkedIn',
    'Bio',
  ]
  const rows = [
    headers,
    ...memberRows.map((member) => [
      member.Name,
      member.Designation,
      member.Department,
      member.Leader,
      member.Email,
      member.Status,
      member.Skills,
      member.Cohort,
      member.LinkedIn,
      member.Bio,
    ]),
  ]
  const blob = new Blob([createTeamExcelWorkbook(rows)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'innovanta-community-members-template.xlsx'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
