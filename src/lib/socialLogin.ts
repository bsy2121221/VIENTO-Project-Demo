/**
 * Google Identity Services and the Facebook JavaScript SDK, loaded only when the admin has switched them on
 * (settings auth.googleEnabled + auth.googleClientId, auth.facebookEnabled + auth.facebookAppId).
 * The browser only collects a token; the API verifies it with Google / Facebook before signing anyone in.
 */

declare global {
  interface Window {
    google?: any
    FB?: any
    fbAsyncInit?: () => void
  }
}

const scripts = new Map<string, Promise<void>>()

function loadScript(src: string): Promise<void> {
  const existing = scripts.get(src)
  if (existing) return existing
  const p = new Promise<void>((resolve, reject) => {
    const el = document.createElement('script')
    el.src = src
    el.async = true
    el.defer = true
    el.onload = () => resolve()
    el.onerror = () => {
      scripts.delete(src)
      reject(new Error('Could not load the sign-in service. Check your connection and try again.'))
    }
    document.head.appendChild(el)
  })
  scripts.set(src, p)
  return p
}

/* ------------------------------------------------------------------ Google */

let googleClientId: string | null = null
let googleCallback: ((credential: string) => void) | null = null

/**
 * Draws Google's own "Sign in with Google" button into `container`. `onCredential` receives the ID token.
 * Google requires its button (or One Tap); a custom button cannot open the account chooser.
 */
export async function renderGoogleButton(container: HTMLElement, clientId: string, onCredential: (credential: string) => void) {
  await loadScript('https://accounts.google.com/gsi/client')
  const id = window.google?.accounts?.id
  if (!id) throw new Error('Google sign-in is not available right now.')
  googleCallback = onCredential
  if (googleClientId !== clientId) {
    id.initialize({
      client_id: clientId,
      callback: (r: { credential?: string }) => r.credential && googleCallback?.(r.credential),
      ux_mode: 'popup',
      auto_select: false,
      cancel_on_tap_outside: true,
    })
    googleClientId = clientId
  }
  container.innerHTML = ''
  id.renderButton(container, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    shape: 'pill',
    text: 'continue_with',
    logo_alignment: 'left',
    width: Math.min(400, Math.max(200, container.clientWidth || 320)),
  })
}

/* ------------------------------------------------------------------ Facebook */

let facebookAppId: string | null = null

async function initFacebook(appId: string) {
  if (facebookAppId === appId && window.FB) return
  await new Promise<void>((resolve, reject) => {
    window.fbAsyncInit = () => {
      window.FB.init({ appId, cookie: false, xfbml: false, version: 'v21.0' })
      resolve()
    }
    loadScript('https://connect.facebook.net/en_US/sdk.js').then(() => {
      // The SDK was already on the page from an earlier visit to the login page.
      if (window.FB && facebookAppId !== appId) window.fbAsyncInit?.()
    }, reject)
  })
  facebookAppId = appId
}

/** Loads the Facebook SDK ahead of the click (call when the login page opens), so the popup is not blocked. */
export const prepareFacebook = (appId: string) => initFacebook(appId)

/**
 * Opens the Facebook login popup. Call straight from a click handler after `prepareFacebook` has finished:
 * browsers block popups that open after an await. Resolves with the user access token, or null if closed.
 */
export function facebookLogin(appId: string): Promise<string | null> {
  if (!window.FB || facebookAppId !== appId) return Promise.reject(new Error('Facebook sign-in is still loading. Please try again.'))
  return new Promise((resolve) => {
    window.FB.login(
      (r: { authResponse?: { accessToken?: string } }) => resolve(r.authResponse?.accessToken ?? null),
      { scope: 'public_profile,email' },
    )
  })
}
