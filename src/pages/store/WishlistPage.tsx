import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import ProductCard from '@/components/product/ProductCard'
import { Breadcrumbs, EmptyState, ErrorState, PageLoader } from '@/components/ui'
import { useWishlist } from '@/context/WishlistContext'
import { wishlistService } from '@/services/commerceService'
import type { ProductCardItem } from '@/types/catalog'

/** The customer's wishlist and recently viewed products (both kept in the account). */
export default function WishlistPage() {
  const wishlist = useWishlist()
  const [items, setItems] = useState<ProductCardItem[] | null>(null)
  const [recent, setRecent] = useState<ProductCardItem[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [w, r] = await Promise.all([wishlistService.list(), wishlistService.recentlyViewed(8)])
      setItems(w)
      setRecent(r)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your wishlist.')
    }
  }, [])

  // Reload when a heart is toggled on this page.
  useEffect(() => {
    void load()
  }, [load, wishlist.ids.size])

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My wishlist' }]} />
      <h1 className="mt-4 text-3xl font-extrabold">My wishlist</h1>
      {error && <ErrorState message={error} onRetry={load} />}
      {!items && !error && <PageLoader label="Loading your wishlist…" />}
      {items && items.length === 0 && (
        <div className="card mt-8">
          <EmptyState
            icon={<Heart className="h-8 w-8" />}
            title="Your wishlist is empty"
            description="Tap the heart on any product to save it for later."
            action={
              <Link to="/products" className="btn btn-primary">
                Browse products
              </Link>
            }
          />
        </div>
      )}
      {items && items.length > 0 && (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
      {recent.length > 0 && (
        <section className="mt-14">
          <h2 className="text-xl font-bold">Recently viewed</h2>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {recent.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
