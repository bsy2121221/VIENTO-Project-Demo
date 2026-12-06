import { Link } from 'react-router-dom'
import { ArrowRight, ShoppingCart, Star } from 'lucide-react'
import type { ProductCardItem } from '@/types/catalog'
import { CategoryLabel } from '@/components/marketplace'
import { useLookups } from '@/context/StoreContext'
import { formatPrice } from '@/lib/format'
import { ProductImage } from '@/components/ui'
import { useCart, type AddToCartInput } from '@/context/CartContext'
import { useToast } from '@/context/ToastContext'
import { WishlistButton } from '@/context/WishlistContext'

export function useAddToCart() {
  const cart = useCart()
  const toast = useToast()
  return async (input: AddToCartInput, quantity = 1) => {
    const result = await cart.add(input, quantity)
    if (result.ok) toast.success('Added to cart', `${quantity} × ${input.name}`)
    else toast.error('Could not add to cart', result.message)
    return result.ok
  }
}

/** The category accent shown on a card: the product's top-level category, so colours stay consistent. */
export function useCardCategory(product: Pick<ProductCardItem, 'categorySlug' | 'categoryName'>) {
  const lookups = useLookups()
  const root = lookups.rootCategory(product.categorySlug)
  return root ? { name: product.categoryName, color: root.color } : undefined
}

/** True when the card can add to cart directly (a single variant); otherwise the shopper picks options first. */
export const canQuickAdd = (p: ProductCardItem) => p.variantCount === 1 && !!p.defaultVariantId

/** `showShopNow` adds a full-width "Shop Now" link to the product page below the price row. */
export default function ProductCard({ product, showShopNow = false }: { product: ProductCardItem; showShopNow?: boolean }) {
  const addToCart = useAddToCart()
  const category = useCardCategory(product)
  const out = !product.inStock
  const quick = canQuickAdd(product)

  return (
    <article className="group card relative flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:border-slate-300 hover:shadow-xl hover:shadow-navy-900/[0.07]">
      <Link to={`/products/${product.slug}`} className="relative block overflow-hidden bg-slate-50" aria-label={`View ${product.name}`}>
        <ProductImage src={product.imageUrl} alt={product.name} className="aspect-square w-full transition duration-500 group-hover:scale-[1.04]" />
        {product.discountPercent > 0 && (
          <span className="absolute top-2 left-2 rounded-md bg-navy-900 px-1.5 py-0.5 text-[10px] font-bold text-white sm:top-3 sm:left-3 sm:px-2 sm:py-1 sm:text-[11px]">{product.discountPercent}% OFF</span>
        )}
        {out && <span className="absolute inset-0 flex items-center justify-center bg-white/55 text-sm font-semibold text-navy-900 backdrop-blur-[1px]">Out of stock</span>}
      </Link>
      <WishlistButton productId={product.id} name={product.name} size="sm" className="absolute top-2 right-2 z-10 sm:top-3 sm:right-3" />
      <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-5">
        <CategoryLabel category={category} />
        <h3 className="mt-1 line-clamp-2 text-[13px] leading-snug font-bold sm:mt-1.5 sm:text-[15px]">
          <Link to={`/products/${product.slug}`} className="hover:text-navy-600">
            {product.name}
          </Link>
        </h3>
        {product.seller.name && <p className="mt-1 hidden truncate text-xs text-slate-500 sm:block">by {product.seller.name}</p>}
        {product.ratingCount > 0 && (
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-600" aria-label={`Rated ${product.avgRating.toFixed(1)} out of 5 by ${product.ratingCount} customers`}>
            <Star className="h-3.5 w-3.5 fill-current text-gold-400" aria-hidden />
            <span className="font-semibold text-navy-900">{product.avgRating.toFixed(1)}</span>
            <span>({product.ratingCount})</span>
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3 sm:gap-3 sm:pt-5">
          <div>
            {product.variantCount > 1 && <p className="hidden text-[10px] font-semibold tracking-wider text-slate-400 uppercase sm:block">From</p>}
            <p className="flex flex-wrap items-baseline gap-x-1.5 sm:gap-x-2">
              <span className="font-display text-base font-extrabold text-navy-900 sm:text-xl">{formatPrice(product.price)}</span>
              {product.mrp > product.price && <span className="text-xs text-slate-400 line-through">{formatPrice(product.mrp)}</span>}
            </p>
          </div>
          {quick ? (
            <button
              className="btn btn-primary w-full px-3 py-2 sm:w-auto sm:px-3.5 sm:py-2.5"
              onClick={() => addToCart({ variantId: product.defaultVariantId!, name: product.name, available: out ? 0 : undefined })}
              disabled={out}
              aria-label={`Add ${product.name} to cart`}
            >
              <ShoppingCart className="h-4 w-4" aria-hidden />
              <span>Add</span>
            </button>
          ) : (
            <Link to={`/products/${product.slug}`} className="btn btn-outline w-full px-3 py-2 sm:w-auto sm:px-3.5 sm:py-2.5" aria-label={`Choose options for ${product.name}`}>
              Options
            </Link>
          )}
        </div>
        {showShopNow && (
          <Link to={`/products/${product.slug}`} className="btn btn-outline group/shop mt-2 w-full px-3 py-2 sm:mt-4 sm:py-2.5" aria-label={`Shop now: ${product.name}`}>
            Shop Now <ArrowRight className="h-4 w-4 transition group-hover/shop:translate-x-1" aria-hidden />
          </Link>
        )}
      </div>
    </article>
  )
}
