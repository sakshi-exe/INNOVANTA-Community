import { describe, expect, it } from 'vitest'
import { toPublicClubTeamMember } from './communityMembers'
import type { PublicCommunityMemberRecord } from './database.types'

describe('public community member mapping', () => {
  it('does not pass private member fields into the public directory model', () => {
    const safeRow: PublicCommunityMemberRecord = {
      id: 'member-1',
      name: 'Public Member',
      department: 'Technology & AI',
      designation: 'Engineer',
      is_leader: false,
      leadership_role: null,
      status: 'Active',
      photo_url: 'https://example.org/avatar.jpg',
    }
    const row = {
      ...safeRow,
      email: 'private@example.org',
      phone: '+123456789',
      bio: 'Private bio',
      skills: 'Private skills',
      cohort: 'Private cohort',
      linkedin: 'https://linkedin.com/in/private-member',
      extra_fields: [{ label: 'Private', value: 'private value' }],
    }

    const member = toPublicClubTeamMember(row)

    expect(member.email).toBe('')
    expect(member).not.toHaveProperty('phone')
    expect(member).not.toHaveProperty('extraFields')
    expect(member).not.toHaveProperty('bio')
    expect(member).not.toHaveProperty('skills')
    expect(member).not.toHaveProperty('cohort')
    expect(member).not.toHaveProperty('linkedin')
    expect(member.name).toBe('Public Member')
    expect(member.photoUrl).toBe('https://example.org/avatar.jpg')
  })
})
