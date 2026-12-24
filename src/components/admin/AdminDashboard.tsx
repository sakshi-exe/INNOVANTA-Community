import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Briefcase,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Handshake,
  ImageOff,
  ImagePlus,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { endAuthenticatedSession } from '../../auth/identity'
import { isValidImageUrl, probeImageLoad, uploadEventImage } from '../../lib/imageUpload'
import {
  adminResources,
  deleteAdminRecord,
  emptyAdminCounts,
  fetchAdminCounts,
  fetchAdminRows,
  saveAdminRecord,
  type AdminField,
  type AdminResource,
  type AdminRow,
} from '../../lib/adminData'
import './admin.css'

const navigation: { id: AdminResource; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'events', label: 'Events', icon: CalendarDays },
  { id: 'projects', label: 'Projects', icon: BarChart3 },
  { id: 'opportunities', label: 'Opportunities', icon: Briefcase },
  { id: 'applications', label: 'Applications', icon: FileText },
  { id: 'contact_enquiries', label: 'Contact enquiries', icon: Mail },
  { id: 'collaboration_enquiries', label: 'Collaborations', icon: Handshake },
  { id: 'settings', label: 'Settings', icon: Settings },
]

function currentSection(pathname: string): AdminResource {
  const section = pathname.replace(/^\/admin\/?/, '').split('/')[0] as AdminResource
  return navigation.some((item) => item.id === section) ? section : 'overview'
}

function displayValue(value: string | number | boolean | null | undefined, key?: string) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (key?.endsWith('_at')) {
    const date = new Date(String(value))
    if (!Number.isNaN(date.getTime())) return date.toLocaleString()
  }
  return String(value)
}

export function AdminDashboard() {
  const { clearLocalAuthState, profile, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const activeSection = currentSection(location.pathname)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  async function logout() {
    setLogoutError('')
    try {
      // Local identity is cleared even if server-side revocation fails, so the
      // admin workspace cannot stay reachable after a logout attempt.
      const outcome = await endAuthenticatedSession(signOut, clearLocalAuthState)
      if (!outcome.serverSignedOut) {
        navigate('/', {
          replace: true,
          state: {
            logoutWarning:
              'You have been signed out on this device, but the server could not confirm the session ended. Check your connection before signing in again.',
          },
        })
        return
      }
      navigate('/', { replace: true })
    } catch (caught) {
      setLogoutError(caught instanceof Error ? caught.message : 'Could not sign out. Please try again.')
    }
  }

  return (
    <main className="admin-shell">
      <button
        className="admin-mobile-menu"
        type="button"
        aria-label={sidebarOpen ? 'Close dashboard navigation' : 'Open dashboard navigation'}
        aria-expanded={sidebarOpen}
        onClick={() => setSidebarOpen((open) => !open)}
      >
        {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
        <span>Dashboard menu</span>
      </button>
      {sidebarOpen && <button type="button" className="admin-sidebar-scrim" aria-label="Close dashboard navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`admin-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <Link className="admin-brand" to="/" aria-label="INNOVANTA home">
          <img src="/assets/innovanta-logo.png" alt="INNOVANTA" />
          <span>ADMIN / STUDIO</span>
        </Link>
        <span className="admin-sidebar-label">WORKSPACE</span>
        <nav className="admin-navigation" aria-label="Admin dashboard">
          {navigation.map(({ id, label, icon: Icon }) => (
            <Link
              key={id}
              to={id === 'overview' ? '/admin' : `/admin/${id}`}
              className={activeSection === id ? 'is-active' : ''}
              aria-current={activeSection === id ? 'page' : undefined}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={16} strokeWidth={1.6} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <div className="admin-user">
            <span className="admin-user-mark">{profile?.full_name?.slice(0, 1).toUpperCase() ?? 'A'}</span>
            <span><strong>{profile?.full_name || 'Administrator'}</strong><small>Verified admin</small></span>
          </div>
          {logoutError && <p className="admin-inline-error" role="alert">{logoutError}</p>}
          <button type="button" className="admin-sidebar-link" onClick={logout}><LogOut size={15} /> Log out</button>
          <Link className="admin-back-link" to="/"><ArrowLeft size={14} /> Back to website</Link>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div><span className="eyebrow">INNOVANTA / ADMINISTRATION</span><p>Content, community and enquiries</p></div>
          <Link className="outline-button" to="/">Visit public site <ArrowRight size={14} /></Link>
        </header>
        <div className="admin-content">
          {activeSection === 'overview' ? <Overview /> : null}
          {activeSection === 'settings' ? <SettingsPanel /> : null}
          {activeSection !== 'overview' && activeSection !== 'settings' ? <ResourcePanel resource={activeSection} /> : null}
        </div>
      </div>
    </main>
  )
}

function PageHeading({ eyebrow, title, description, children }: {
  eyebrow: string
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <div className="admin-page-heading">
      <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
      {children}
    </div>
  )
}

function Overview() {
  const [counts, setCounts] = useState(emptyAdminCounts)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    void fetchAdminCounts()
      .then((result) => { if (active) setCounts(result) })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : 'Could not load dashboard totals.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])

  const cards: { key: keyof typeof counts; label: string; icon: typeof Users; route: string }[] = [
    { key: 'members', label: 'Members', icon: Users, route: '/admin/members' },
    { key: 'events', label: 'Events', icon: CalendarDays, route: '/admin/events' },
    { key: 'projects', label: 'Projects', icon: BarChart3, route: '/admin/projects' },
    { key: 'opportunities', label: 'Opportunities', icon: Briefcase, route: '/admin/opportunities' },
    { key: 'applications', label: 'Applications', icon: FileText, route: '/admin/applications' },
    { key: 'contact_enquiries', label: 'Contact enquiries', icon: Mail, route: '/admin/contact_enquiries' },
    { key: 'collaboration_enquiries', label: 'Collaboration enquiries', icon: Handshake, route: '/admin/collaboration_enquiries' },
  ]

  return (
    <>
      <PageHeading eyebrow="OVERVIEW" title="The work in view." description="A live snapshot of content and community activity from Supabase.">
        <button type="button" className="outline-button" onClick={() => setReload((value) => value + 1)}><Check size={14} /> Refresh</button>
      </PageHeading>
      {error && <ErrorBanner message={error} />}
      {loading ? <LoadingState label="Loading overview totals…" /> : (
        <div className="admin-stat-grid">
          {cards.map(({ key, label, icon: Icon, route }, index) => (
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: Math.min(index * 0.04, 0.24), ease: [0.16, 1, 0.3, 1] }}
            >
              <Link className="admin-stat-card" to={route}>
                <span className="admin-stat-icon"><Icon size={17} /></span>
                <span className="admin-stat-label">{label}</span>
                <strong>{counts[key].toLocaleString()}</strong>
                <span className="admin-stat-foot">View records <ArrowRight size={13} /></span>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
      <section className="admin-welcome-panel">
        <span className="eyebrow">A NOTE ON ACCESS</span>
        <h2>Authorization lives in the database.</h2>
        <p>Dashboard pages require an admin profile, and every record request is checked again by Supabase Row Level Security. A hidden link or browser state never grants permission.</p>
        <Link to="/admin/settings">Review setup notes <ArrowRight size={14} /></Link>
      </section>
    </>
  )
}

function ResourcePanel({ resource }: { resource: Exclude<AdminResource, 'overview' | 'settings'> }) {
  const definition = adminResources[resource]
  const { user } = useAuth()
  const [rows, setRows] = useState<AdminRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [selected, setSelected] = useState<AdminRow | null>(null)
  const [editing, setEditing] = useState<AdminRow | null>(null)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)

  const pageCount = Math.max(1, Math.ceil(total / 10))
  const title = definition?.label ?? 'Records'

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    void fetchAdminRows(resource, page, search, filter)
      .then((result) => {
        if (!active) return
        setRows(result.rows)
        setTotal(result.count)
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : `Could not load ${title.toLowerCase()}.`)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filter, page, reload, resource, search, title])

  const startCreate = () => {
    setActionError('')
    setCreating(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user || !definition || resource === 'members') return
    const form = new FormData(event.currentTarget)
    setSaving(true)
    setActionError('')
    try {
      const recordId = typeof editing?.id === 'string' ? editing.id : null
      await saveAdminRecord(resource, recordId, form, user.id)
      setEditing(null)
      setCreating(false)
      setReload((value) => value + 1)
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not save this record.')
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: AdminRow) {
    if (resource === 'members') return
    const recordName = String(row.name ?? row.title ?? row.email ?? definition?.singular ?? 'this record')
    if (!window.confirm(`Permanently delete ${recordName}? This cannot be undone.`)) return
    setActionError('')
    try {
      await deleteAdminRecord(resource, String(row.id))
      setSelected(null)
      setReload((value) => value + 1)
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not delete this record.')
    }
  }

  if (!definition) return <ErrorBanner message={`No dashboard configuration exists for ${resource}.`} />

  const modalFieldValues = editing ?? {}
  const showEditor = creating || Boolean(editing)
  const canCreate = Boolean(definition.canCreate)

  return (
    <>
      <PageHeading eyebrow="RECORDS / MANAGEMENT" title={title} description={definition.description}>
        {canCreate && <button type="button" className="solid-button" onClick={startCreate}><Plus size={15} /> Add {definition.singular}</button>}
      </PageHeading>
      {error && <ErrorBanner message={error} />}
      {actionError && <ErrorBanner message={actionError} />}
      <div className="admin-toolbar">
        <label className="admin-search"><Search size={16} /><input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0) }} placeholder={`Search ${title.toLowerCase()}…`} aria-label={`Search ${title}`} /></label>
        {definition.filterOptions && definition.filterKey && (
          <label className="admin-filter">{definition.filterLabel ?? 'Filter'}
            <select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(0) }}>
              <option value="">All</option>
              {definition.filterOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
          </label>
        )}
        <span className="admin-record-count">{total.toLocaleString()} {total === 1 ? 'record' : 'records'}</span>
      </div>
      {loading ? <LoadingState label={`Loading ${title.toLowerCase()}…`} /> : rows.length === 0 ? (
        <div className="admin-empty-state"><span className="eyebrow">NOTHING TO SHOW</span><h2>{search || filter ? 'No matching records.' : `No ${title.toLowerCase()} yet.`}</h2><p>{search || filter ? 'Adjust the search or filters to see more results.' : 'Records will appear here as they are added or submitted.'}</p>{canCreate && !search && !filter && <button type="button" className="outline-button" onClick={startCreate}><Plus size={14} /> Add the first {definition.singular}</button>}</div>
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr>{definition.columns.map((column) => <th key={column.key}>{column.label}</th>)}<th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={String(row.id)} onDoubleClick={() => setSelected(row)}>
                    {definition.columns.map((column) => (
                      <td key={column.key} className={column.key === 'status' || column.key === 'content_status' || column.key === 'registration_status' || column.key === 'role' ? 'admin-table-status' : ''}>
                        {displayValue(row[column.key], column.key)}
                      </td>
                    ))}
                    <td className="admin-row-actions">
                      <button type="button" onClick={() => setSelected(row)} aria-label={`View ${definition.singular}`}><FileText size={14} /></button>
                      {definition.canEdit && <button type="button" onClick={() => { setActionError(''); setEditing(row) }} aria-label={`Edit ${definition.singular}`}><Pencil size={14} /></button>}
                      {definition.canDelete && <button type="button" onClick={() => void remove(row)} aria-label={`Delete ${definition.singular}`}><Trash2 size={14} /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-pagination">
            <span>Page {page + 1} of {pageCount}</span>
            <div>
              <button type="button" className="outline-button" onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={page === 0}><ChevronLeft size={15} /> Previous</button>
              <button type="button" className="outline-button" onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} disabled={page + 1 >= pageCount}>Next <ChevronRight size={15} /></button>
            </div>
          </div>
        </>
      )}
      {selected && <DetailsDialog row={selected} onClose={() => setSelected(null)} onEdit={definition.canEdit ? () => { setSelected(null); setEditing(selected) } : undefined} />}
      {showEditor && (
        <EditorDialog
          title={`${editing ? 'Edit' : 'Add'} ${definition.singular}`}
          fields={definition.fields}
          values={modalFieldValues}
          saving={saving}
          error={actionError}
          onSubmit={save}
          onClose={() => { setEditing(null); setCreating(false); setActionError('') }}
        />
      )}
    </>
  )
}

const IMAGE_URL_FIELD_KEYS = new Set(['poster_image', 'visual_url'])

function DetailsDialog({ row, onClose, onEdit }: { row: AdminRow; onClose: () => void; onEdit?: () => void }) {
  const detailEntries = useMemo(() => Object.entries(row).filter(([key]) => key !== 'id'), [row])
  return (
    <Dialog onClose={onClose} label="Record details">
      <div className="admin-dialog-heading"><span className="eyebrow">RECORD / DETAILS</span><h2>{String(row.name ?? row.title ?? row.organization ?? 'Details')}</h2></div>
      <dl className="admin-detail-list">
        {detailEntries.map(([key, value]) => {
          const strVal = typeof value === 'string' ? value.trim() : ''
          const showImgPreview = IMAGE_URL_FIELD_KEYS.has(key) && isValidImageUrl(strVal)
          return (
            <div key={key} className={showImgPreview ? 'admin-detail-wide' : undefined}>
              <dt>{key.replaceAll('_', ' ')}</dt>
              <dd>
                {displayValue(value, key)}
                {showImgPreview && (
                  <div className="admin-detail-img-preview">
                    <img src={strVal} alt={key.replaceAll('_', ' ')} />
                  </div>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
      <div className="admin-dialog-actions">
        {onEdit && <button type="button" className="solid-button" onClick={onEdit}><Pencil size={14} /> Edit record</button>}
        <button type="button" className="outline-button" onClick={onClose}>Close</button>
      </div>
    </Dialog>
  )
}

function EditorDialog({
  title,
  fields,
  values,
  saving,
  error,
  onSubmit,
  onClose,
}: {
  title: string
  fields: readonly AdminField[]
  values: AdminRow
  saving: boolean
  error: string
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  return (
    <Dialog onClose={onClose} label={title}>
      <form className="admin-editor-form" onSubmit={onSubmit}>
        <div className="admin-dialog-heading"><span className="eyebrow">CONTENT / EDITOR</span><h2>{title}</h2></div>
        <div className="admin-editor-fields">
          {fields.map((field) => <EditorInput field={field} value={values[field.key]} key={field.key} />)}
        </div>
        {error && <ErrorBanner message={error} />}
        <div className="admin-dialog-actions">
          <button type="button" className="outline-button" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="solid-button" disabled={saving}>{saving ? 'Saving…' : 'Save changes'} <Check size={14} /></button>
        </div>
      </form>
    </Dialog>
  )
}

function EditorInput({ field, value }: { field: AdminField; value: string | number | boolean | null | undefined }) {
  const textValue = typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value)
  const inputValue = field.key === 'entry_fee_paise' && typeof value === 'number' ? String(value / 100) : textValue
  if (IMAGE_URL_FIELD_KEYS.has(field.key)) {
    return <ImageFieldInput field={field} initialValue={textValue} />
  }
  if (field.kind === 'checkbox') {
    return <label className="admin-checkbox-field"><input name={field.key} type="checkbox" defaultChecked={value === true || value === 'true'} /><span>{field.label}</span></label>
  }
  if (field.kind === 'textarea' || field.kind === 'json' || field.kind === 'list') {
    const initial = field.kind === 'list' && textValue
      ? (() => {
          try {
            const parsed: unknown = JSON.parse(textValue)
            return Array.isArray(parsed) ? parsed.join('\n') : textValue
          } catch {
            return textValue
          }
        })()
      : textValue
    return <label className="admin-editor-field admin-editor-wide">{field.label}
      <textarea name={field.key} defaultValue={initial} required={field.required} rows={field.kind === 'textarea' ? 4 : 3} placeholder={field.kind === 'list' ? 'One entry per line' : field.kind === 'json' ? '[]' : ''} />
    </label>
  }
  if (field.kind === 'select') {
    return <label className="admin-editor-field">{field.label}
      <select name={field.key} defaultValue={textValue || field.options?.[0]?.value} required={field.required}>
        {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  }
  return <label className="admin-editor-field">{field.label}
    <input
      name={field.key}
      type={field.kind}
      min={field.kind === 'number' ? '0' : undefined}
      step={field.key === 'entry_fee_paise' ? '0.01' : undefined}
      defaultValue={inputValue}
      required={field.required}
    />
  </label>
}

function ImageFieldInput({ field, initialValue }: { field: AdminField; initialValue: string }) {
  const [urlValue, setUrlValue] = useState(initialValue)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [previewState, setPreviewState] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle')

  useEffect(() => {
    setUrlValue(initialValue)
  }, [initialValue])

  useEffect(() => {
    const trimmed = urlValue.trim()
    if (!trimmed || !isValidImageUrl(trimmed)) {
      setPreviewState('idle')
      return
    }
    let cancelled = false
    setPreviewState('loading')
    probeImageLoad(trimmed, 7000)
      .then(() => { if (!cancelled) setPreviewState('loaded') })
      .catch(() => { if (!cancelled) setPreviewState('error') })
    return () => { cancelled = true }
  }, [urlValue])

  const handleFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setUploadError('')
    setUploading(true)
    try {
      const publicUrl = await uploadEventImage(file, {
        folder: field.key === 'visual_url' ? 'projects' : 'posters',
      })
      setUrlValue(publicUrl)
    } catch (caught) {
      setUploadError(caught instanceof Error ? caught.message : 'Image upload failed.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="admin-editor-field admin-editor-wide">
      <span>{field.label}</span>
      <div className="admin-image-input-row">
        <input
          name={field.key}
          type="url"
          value={urlValue}
          required={field.required}
          placeholder="https://... or upload an image file"
          onChange={(e) => {
            setUploadError('')
            setUrlValue(e.target.value)
          }}
        />
        <label className="outline-button admin-image-upload-btn">
          {uploading ? <Loader2 size={14} className="spin-icon" /> : <ImagePlus size={14} />}
          <span>{uploading ? 'Uploading…' : 'Upload'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            hidden
            onChange={(e) => void handleFile(e.currentTarget)}
          />
        </label>
        {urlValue && (
          <button
            type="button"
            className="outline-button admin-image-clear-btn"
            onClick={() => {
              setUploadError('')
              setUrlValue('')
            }}
          >
            Clear
          </button>
        )}
      </div>
      {uploadError && <span className="admin-inline-error">{uploadError}</span>}
      {urlValue.trim() && (
        <div className="admin-editor-img-preview">
          {!isValidImageUrl(urlValue) || previewState === 'error' ? (
            <div className="admin-editor-img-status is-error">
              <ImageOff size={15} />
              <span>Could not load image preview</span>
            </div>
          ) : previewState === 'loading' ? (
            <div className="admin-editor-img-status">
              <Loader2 size={15} className="spin-icon" />
              <span>Loading preview…</span>
            </div>
          ) : (
            <img src={urlValue.trim()} alt={field.label} />
          )}
        </div>
      )}
    </div>
  )
}

function Dialog({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="admin-dialog" role="dialog" aria-modal="true" aria-label={label}>
        <button className="admin-dialog-close" type="button" onClick={onClose} aria-label="Close dialog"><X size={17} /></button>
        {children}
      </section>
    </div>
  )
}

function SettingsPanel() {
  const { profile, user } = useAuth()
  return (
    <>
      <PageHeading eyebrow="PREFERENCES / ACCESS" title="Settings." description="Account and environment details for the current admin session." />
      <section className="admin-settings-card">
        <span className="eyebrow">CURRENT ACCOUNT</span>
        <dl className="admin-settings-list">
          <div><dt>Name</dt><dd>{profile?.full_name || 'Not provided'}</dd></div>
          <div><dt>Email</dt><dd>{user?.email}</dd></div>
          <div><dt>Role</dt><dd>{profile?.role}</dd></div>
          <div><dt>Theme</dt><dd>Use the theme toggle in the top navigation. Your existing site preference applies here as well.</dd></div>
        </dl>
      </section>
      <section className="admin-settings-card">
        <span className="eyebrow">CONFIGURATION</span>
        <h2>Supabase manages identity and permissions.</h2>
        <p>Set the project URL and anon key in your local or Vercel environment. Email confirmation, password recovery redirect URLs, and the first admin role are configured in trusted Supabase settings.</p>
        <p>See the project README for local setup, Vercel variables, redirect URLs, and the trusted first-admin procedure.</p>
      </section>
    </>
  )
}

function LoadingState({ label }: { label: string }) {
  return <div className="admin-loading" role="status" aria-live="polite"><span className="admin-spinner" />{label}</div>
}

function ErrorBanner({ message }: { message: string }) {
  return <div className="admin-error-banner" role="alert"><span>{message}</span></div>
}
