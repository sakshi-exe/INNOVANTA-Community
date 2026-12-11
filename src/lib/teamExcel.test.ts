import { describe, expect, it } from 'vitest'
import { strToU8, unzipSync, zipSync } from 'fflate'
import {
  buildCoreTeamExcelTemplateRows,
  CORE_TEAM_TEMPLATE_HEADERS,
  createTeamExcelWorkbook,
  memberIdentityKeys,
  mergeTeamMembers,
  parseTeamExcelFile,
} from './teamExcel'
import type { ClubTeamMember } from './clubStore'

function member(overrides: Partial<ClubTeamMember>): ClubTeamMember {
  return {
    id: overrides.id ?? 'member-1',
    name: overrides.name ?? 'Test Member',
    email: overrides.email ?? 'test@innovanta.org',
    team: overrides.team ?? 'Technology & AI',
    roleTitle: overrides.roleTitle ?? 'Developer',
    isLeader: overrides.isLeader ?? false,
    status: overrides.status ?? 'Active',
  }
}

function workbookFile(rows: string[][]): File {
  return new File([createTeamExcelWorkbook(rows)], 'roster.xlsx')
}

describe('teamExcel merge identities', () => {
  it('matches normalized emails and updates existing records', () => {
    const existing = [member({ id: 'existing', email: 'Lead@Innovanta.org' })]
    const incoming = [member({ id: 'incoming', name: 'Updated Name', email: 'lead@innovanta.org' })]

    const result = mergeTeamMembers(existing, incoming)

    expect(result.added).toBe(0)
    expect(result.updated).toBe(1)
    expect(result.merged).toHaveLength(1)
    expect(result.merged[0].id).toBe('existing')
    expect(result.merged[0].name).toBe('Updated Name')
  })

  it('adds newly imported identities to the merge index immediately', () => {
    const incoming = [
      member({ id: 'one', name: 'New Person', email: 'new@innovanta.org' }),
      member({ id: 'two', name: 'New Person Two', email: 'new-two@innovanta.org' }),
      member({ id: 'duplicate', name: 'New Person', email: 'new@innovanta.org' }),
    ]

    const result = mergeTeamMembers([], incoming)

    expect(result.added).toBe(2)
    expect(result.updated).toBe(1)
    expect(result.merged).toHaveLength(2)
  })

  it('does not generate an email identity for an empty email', () => {
    expect(memberIdentityKeys(member({ email: '   ', name: 'No Email', team: 'Operations' }))).toContain(
      'name:no email::operations',
    )
  })

  it('preserves an existing email when a merge row omits it', () => {
    const existing = [member({ id: 'existing', name: 'Same Person', email: 'private@example.org' })]
    const incoming = [member({ id: 'incoming', name: 'Same Person', email: '' })]

    const result = mergeTeamMembers(existing, incoming)

    expect(result.merged[0].email).toBe('private@example.org')
  })
})

describe('teamExcel workbook import', () => {
  it('parses aliases, skips invalid values, and counts duplicate rows', async () => {
    const result = await parseTeamExcelFile(
      workbookFile([
        ['Full Name', 'Pod', 'Position', 'Email', 'Leader', 'Status'],
        ['Alex One', 'Technology & AI', 'Engineer', 'alex@example.org', 'Yes', 'Active'],
        ['Alex Duplicate', 'Technology & AI', 'Engineer', 'ALEX@example.org', 'No', 'Active'],
        ['Invalid Email', 'Technology & AI', 'Engineer', 'not-an-email', 'No', 'Active'],
        ['Invalid Status', 'Technology & AI', 'Engineer', 'status@example.org', 'No', 'Mystery'],
      ]),
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.members).toHaveLength(1)
    expect(result.members[0].isLeader).toBe(true)
    expect(result.duplicateRows).toBe(1)
    expect(result.skippedRows).toBe(2)
  })

  it('rejects workbooks over the 5,000-row limit', async () => {
    const rows = [
      ['Name', 'Department', 'Designation'],
      ...Array.from({ length: 5001 }, (_, index) => [
        `Member ${index}`,
        'Technology & AI',
        'Engineer',
      ]),
    ]

    await expect(parseTeamExcelFile(workbookFile(rows))).resolves.toMatchObject({
      ok: false,
      error: 'Excel file exceeds the 5,000-row limit.',
    })
  })

  it('rejects malformed, oversized, formula-bearing, and externally linked workbooks', async () => {
    const malformed = await parseTeamExcelFile(new File(['not a zip'], 'broken.xlsx'))
    expect(malformed).toMatchObject({ ok: false })

    const oversizedFile = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'large.xlsx')
    const oversized = await parseTeamExcelFile(oversizedFile)
    expect(oversized).toMatchObject({ ok: false, error: 'Excel file exceeds the 10 MB size limit.' })

    const base = createTeamExcelWorkbook([
      ['Name', 'Department', 'Designation'],
      ['Formula Name', 'Technology & AI', 'Engineer'],
    ])
    const formulaEntries = unzipSync(base)
    const worksheet = new TextDecoder().decode(formulaEntries['xl/worksheets/sheet1.xml'])
    formulaEntries['xl/worksheets/sheet1.xml'] = strToU8(
      worksheet.replace(
        /<c r="A2"[^>]*>.*?<\/c>/,
        '<c r="A2"><f>1+1</f><v>2</v></c>',
      ),
    )
    const formulaWorkbook = await parseTeamExcelFile(
      new File([zipSync(formulaEntries)], 'formula.xlsx'),
    )
    expect(formulaWorkbook).toMatchObject({
      ok: false,
      error: 'Workbooks with formulas are not supported. Replace formulas with values and try again.',
    })

    const externalEntries = unzipSync(base)
    externalEntries['xl/externalLinks/externalLink1.xml'] = strToU8('<externalLink/>')
    const externalWorkbook = await parseTeamExcelFile(
      new File([zipSync(externalEntries)], 'external.xlsx'),
    )
    expect(externalWorkbook).toMatchObject({
      ok: false,
      error: 'Workbooks with external links are not supported.',
    })
  })

  it('uses the 9-column Community Members template and parses LinkedIn, Github, and Instagram', async () => {
    const templateRows = buildCoreTeamExcelTemplateRows([])
    expect(templateRows[0]).toEqual([...CORE_TEAM_TEMPLATE_HEADERS])
    expect(templateRows[1]).toEqual([
      'Monish Oswal',
      'Lead',
      'Innovation & Projects',
      'Yes',
      'monishoswal52@gmail.com',
      'Active',
      '',
      '',
      '',
    ])

    const parsed = await parseTeamExcelFile(
      workbookFile([
        [...CORE_TEAM_TEMPLATE_HEADERS],
        [
          'Monish Oswal',
          'Lead',
          'Innovation & Projects',
          'Yes',
          'monishoswal52@gmail.com',
          'Active',
          'https://www.linkedin.com/in/monish-oswal-75485a369',
          'https://github.com/Monishoswal',
          'https://instagram.com/monishoswal',
        ],
      ]),
    )
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.sheetName).toBe('Community Members')
    expect(parsed.members[0]).toMatchObject({
      name: 'Monish Oswal',
      roleTitle: 'Lead',
      isLeader: true,
      email: 'monishoswal52@gmail.com',
      status: 'Active',
      linkedin: 'https://www.linkedin.com/in/monish-oswal-75485a369',
      github: 'https://github.com/Monishoswal',
      instagram: 'https://instagram.com/monishoswal',
    })
  })
})
