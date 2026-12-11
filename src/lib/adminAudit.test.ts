import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  appendAuditLog,
  AUDIT_RETENTION_MS,
  CLUB_KEYS,
  loadAuditLog,
  pruneExpiredAuditLogs,
  saveAuditLog,
} from './clubStore'

function createStorageMock(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
  }
}

describe('7-day admin audit log deduplication and lock', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorageMock())
    localStorage.removeItem(CLUB_KEYS.auditLog)
    saveAuditLog([])
  })

  it('writes each unique admin change once and ignores repeated entries', () => {
    const t0 = Date.UTC(2026, 11, 12, 10, 0, 0)
    appendAuditLog(
      { actor: 'Monish Oswal', actorEmail: 'monishoswal52@gmail.com', area: 'Events', action: 'Deleted event: Test' },
      t0,
    )
    appendAuditLog(
      { actor: 'Monish Oswal', actorEmail: 'monishoswal52@gmail.com', area: 'Events', action: 'Deleted   event: Test' },
      t0 + 1000,
    )
    const entries = loadAuditLog(t0 + 2000)
    expect(entries).toHaveLength(1)
    expect(Object.isFrozen(entries[0])).toBe(true)
  })

  it('deduplicates synced entries by signature and prunes entries older than 7 days', () => {
    const now = Date.UTC(2026, 11, 12, 10, 0, 0)
    const { active, removedCount } = pruneExpiredAuditLogs(
      [
        {
          id: 'remote-uuid-1',
          timestamp: new Date(now - 1000).toISOString(),
          actor: 'Monish Oswal',
          actorEmail: 'monishoswal52@gmail.com',
          area: 'Projects',
          action: 'Deleted project: Demo',
        },
        {
          id: 'audit-local-1',
          timestamp: new Date(now - 2000).toISOString(),
          actor: 'Monish Oswal',
          actorEmail: 'monishoswal52@gmail.com',
          area: 'Projects',
          action: 'Deleted project: Demo',
        },
        {
          id: 'expired-1',
          timestamp: new Date(now - AUDIT_RETENTION_MS - 1000).toISOString(),
          actor: 'Monish Oswal',
          area: 'Club',
          action: 'Old action',
        },
      ],
      now,
    )
    expect(active).toHaveLength(1)
    expect(active[0].id).toBe('remote-uuid-1')
    expect(removedCount).toBe(2)
  })
})
