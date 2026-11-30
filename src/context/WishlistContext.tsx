import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { hasRole, useSession } from '@/lib/tokenStore'
import { wishlistService } from '@/services/commerceService'
import { useToast } from './ToastContext'
import { cn } from '@/lib/format'

/** Wishlist product ids of the signed-in customer (the heart buttons). Guests are asked to sign in. */
interface WishlistState {
  ids: ReadonlySet<number>
  isSignedIn: boolean
  has: (productId: number) => boolean
  /** Adds or removes; returns false when the visitor must sign in first. */
  toggle: (productId: number, name?: string) => Promise<boolean>
}

const WishlistContext = createContext<WishlistState | null>(null)

export function WishlistProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const toast = useToast()
  const isCustomer = hasRole(session.user, 'Customer')
  const [ids, setIds] = useState<Set<number>>(new Set())

  useEffect(() => {
    if (!isCustomer) {
      setIds(new Set())
      return
    }
    wishlistService
      .ids()
      .then((list) => setIds(new Set(list)))
      .catch(() => setIds(new Set()))
  }, [isCustomer, session.user?.id])

  const toggle = useCallback(
    async (productId: number, name?: string) => {
      if (!isCustomer) return false
      const adding = !ids.has(productId)
      try {
        const list = adding ? await wishlistService.add(productId) : await wishlistService.remove(productId)
        setIds(new Set(list))
        if (adding) toast.success('Saved to wishlist', name)
        else toast.info('Removed from wishlist', name)
      } catch (e) {
        toast.error('Wishlist not updated', e instanceof Error ? e.message : undefined)
      }
      return true
    },
    [ids, isCustomer, toast],
  )

  const value = useMemo<WishlistState>(() => ({ ids, isSignedIn: isCustomer, has: (id) => ids.has(id), toggle }), [ids, isCustomer, toggle])
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}

export const useWishlist = () => {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider')
  return ctx
}

/** Heart button. Guests are sent to the login page and brought back. */
export function WishlistButton({ productId, name, className, size = 'md' }: { productId: number; name: string; className?: string; size?: 'sm' | 'md' }) {
  const wishlist = useWishlist()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const on = wishlist.has(productId)

  const click = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!(await wishlist.toggle(productId, name))) {
      toast.info('Sign in to save items', 'Your wishlist is kept in your account.')
      navigate('/login', { state: { from: location.pathname + location.search } })
    }
  }

  return (
    <button
      type="button"
      onClick={click}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      className={cn(
        'inline-flex items-center justify-center rounded-full bg-white/90 shadow-sm ring-1 ring-slate-200 transition hover:scale-105 hover:bg-white',
        size === 'sm' ? 'h-8 w-8' : 'h-10 w-10',
        className,
      )}
    >
      <Heart className={cn(size === 'sm' ? 'h-4 w-4' : 'h-5 w-5', on ? 'fill-rose-500 text-rose-500' : 'text-slate-500')} aria-hidden />
    </button>
  )
}
