import { describe, expect, it } from 'vitest'
import { memberIdentityKeys, mergeTeamMembers } from './teamExcel'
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
})
