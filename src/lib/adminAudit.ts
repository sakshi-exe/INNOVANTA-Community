import {
  appendAuditLog,
  AUDIT_RETENTION_MS,
  loadAuditLog,
  pruneExpiredAuditLogs,
  saveAuditLog,
  type AdminAuditEntry,
} from './clubStore'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'

function toEntry(row: {
  id: string
  actor: string
  actor_email: string | null
  area: AdminAuditEntry['area']
  action: string
  created_at: string
}): AdminAuditEntry {
  return {
    id: row.id,
    timestamp: row.created_at,
    actor: row.actor,
    ...(row.actor_email ? { actorEmail: row.actor_email } : {}),
    area: row.area,
    action: row.action,
  }
}

const pendingRemoteAuditLocks = new Set<string>()

function buildAuditLockKey(entry: Pick<AdminAuditEntry, 'actor' | 'actorEmail' | 'area' | 'action'>): string {
  const actorKey = (entry.actorEmail || entry.actor || '').trim().toLowerCase()
  const areaKey = (entry.area || '').trim().toLowerCase()
  const actionKey = (entry.action || '').trim().replace(/\s+/g, ' ').toLowerCase()
  return `${actorKey}::${areaKey}::${actionKey}`
}

/**
 * Fetches all shared admin changes from the last 7 continuous days and
 * automatically deletes any expired history (> 7 days old) from both Supabase and local storage.
 */
export async function syncSharedAuditLogs(): Promise<AdminAuditEntry[]> {
  const nowMs = Date.now()
  const localActive = loadAuditLog(nowMs)

  if (!isSupabaseConfigured()) {
    return localActive
  }

  try {
    const supabase = getSupabaseClient()
    const cutoffIso = new Date(nowMs - AUDIT_RETENTION_MS).toISOString()

    // Auto-delete expired audit logs older than 7 continuous days
    await supabase
      .from('admin_audit_logs')
      .delete()
      .or(`expires_at.lte.${new Date(nowMs).toISOString()},created_at.lte.${cutoffIso}`)

    const { data, error } = await supabase
      .from('admin_audit_logs')
      .select('id, actor, actor_email, area, action, created_at')
      .gt('created_at', cutoffIso)
      .order('created_at', { ascending: false })
      .limit(500)

    if (error || !data) {
      return localActive
    }

    const remoteEntries = data.map(toEntry)
    const seenIds = new Set(remoteEntries.map((item) => item.id))
    const seenKeys = new Set(remoteEntries.map(buildAuditLockKey))
    const merged = [
      ...remoteEntries,
      ...localActive.filter((item) => !seenIds.has(item.id) && !seenKeys.has(buildAuditLockKey(item))),
    ]
    return saveAuditLog(merged, nowMs)
  } catch {
    return localActive
  }
}

/**
 * Records an admin change locally and syncs it to Supabase (if configured) with a 7-day expiry.
 * Each unique (actor, area, action) is written once and locked against duplicate inserts.
 */
export function recordSharedAuditLog(
  entry: Omit<AdminAuditEntry, 'id' | 'timestamp'>,
): AdminAuditEntry[] {
  const nowMs = Date.now()
  const before = loadAuditLog(nowMs)
  const lockKey = buildAuditLockKey(entry)
  const nextLocal = appendAuditLog(entry, nowMs)
  const wasInserted = nextLocal.length > before.length

  if (isSupabaseConfigured() && wasInserted && !pendingRemoteAuditLocks.has(lockKey)) {
    pendingRemoteAuditLocks.add(lockKey)
    void (async () => {
      try {
        const supabase = getSupabaseClient()
        const cutoffIso = new Date(nowMs - AUDIT_RETENTION_MS).toISOString()
        const expiresAt = new Date(nowMs + AUDIT_RETENTION_MS).toISOString()

        // Opportunistically clean up expired history (> 7 days)
        await supabase
          .from('admin_audit_logs')
          .delete()
          .or(`expires_at.lte.${new Date(nowMs).toISOString()},created_at.lte.${cutoffIso}`)

        const { data: existing } = await supabase
          .from('admin_audit_logs')
          .select('id')
          .eq('actor', entry.actor)
          .eq('area', entry.area)
          .eq('action', entry.action)
          .gt('created_at', cutoffIso)
          .limit(1)

        if (existing && existing.length > 0) {
          return
        }

        await supabase.from('admin_audit_logs').insert({
          actor: entry.actor,
          actor_email: entry.actorEmail ?? null,
          area: entry.area,
          action: entry.action,
          created_at: new Date(nowMs).toISOString(),
          expires_at: expiresAt,
        })
      } catch {
        // Keep local 7-day history intact even if remote sync is unavailable.
      } finally {
        pendingRemoteAuditLocks.delete(lockKey)
      }
    })()
  }

  return pruneExpiredAuditLogs(nextLocal, nowMs).active
}
