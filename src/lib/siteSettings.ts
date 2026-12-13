import { useSyncExternalStore } from 'react'
import { contentService } from '@/services/contentService'

/**
 * Public platform settings (GET /settings), loaded once and shared by every component without a provider.
 * Until the API answers (or when it fails) the defaults below are used, so the site never shows empty contact details.
 * Admin screens call `refreshSiteSettings()` after saving.
 */

const DEFAULTS: Record<string, string> = {
  'store.announcements': [
    'Free shipping on orders above ₹2,000',
    'Cash on delivery available',
    '7-day easy returns',
    'Now open for sellers: list your products on VIENTo',
    'Shop 10+ categories from trusted sellers',
  ].join('\n'),
  'store.footerAbout': 'A growing marketplace for home, kitchen, fashion, tools and more, from VIENTo and trusted sellers across India.',
  'store.footerNote': '',
  'support.email': 'admin@vientobazar.com',
  'support.phone': '',
  'support.hours': 'Mon–Sat, 10 AM – 7 PM IST',
  'company.address': 'VIENTo Packaging Solutions, Industrial Area Phase II, India',
  'company.legalName': 'VIENTo',
  'whatsapp.chatEnabled': 'false',
  'whatsapp.number': '',
  // Sign-in options (Admin > Settings > Login & sign-in options)
  'auth.passwordEnabled': 'true',
  'auth.googleEnabled': 'false',
  'auth.googleClientId': '',
  'auth.facebookEnabled': 'false',
  'auth.facebookAppId': '',
}

let values: Record<string, string> = DEFAULTS
let loaded = false
let inFlight: Promise<void> | null = null
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((l) => l())

function load(force = false): Promise<void> {
  if (inFlight) return inFlight
  if (loaded && !force) return Promise.resolve()
  inFlight = contentService
    .settings()
    .then((s) => {
      values = { ...DEFAULTS, ...s }
      loaded = true
      emit()
    })
    .catch(() => {
      /* keep the defaults; try again on the next mount */
    })
    .finally(() => {
      inFlight = null
    })
  return inFlight
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  if (!loaded) void load()
  return () => listeners.delete(listener)
}

/** Reloads the public settings (call after an admin saves them). */
export const refreshSiteSettings = () => load(true)

export interface SiteSettings {
  /** Raw value ('' when missing). */
  get: (key: string) => string
  /** 'true' / 'false' settings. */
  flag: (key: string) => boolean
  /** Multi-line settings split into non-empty lines. */
  lines: (key: string) => string[]
  /** Replaces {{key}} placeholders in a text with setting values. */
  fill: (text: string | undefined) => string
  all: Record<string, string>
}

const build = (v: Record<string, string>): SiteSettings => ({
  get: (key) => v[key] ?? '',
  flag: (key) => (v[key] ?? '').toLowerCase() === 'true',
  lines: (key) =>
    (v[key] ?? '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
  fill: (text) => (text ?? '').replace(/\{\{\s*([a-zA-Z0-9._]+)\s*\}\}/g, (_, key: string) => v[key] ?? ''),
  all: v,
})

let snapshot = build(values)
let snapshotOf = values
const getSnapshot = () => {
  if (snapshotOf !== values) {
    snapshotOf = values
    snapshot = build(values)
  }
  return snapshot
}

export function useSiteSettings(): SiteSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/** tel: link for a display number such as "+91 90000 00000"; null when it has no digits. */
export const telHref = (phone: string) => {
  const digits = phone.replace(/\(.*?\)/g, '').replace(/[^\d+]/g, '')
  return digits.length >= 6 ? `tel:${digits}` : null
}
