// Storefront domain models. Catalogue types that mirror the API one to one are in ./catalog.ts.
// Cart, checkout and order types (Phase 4) are in ./commerce.ts.

/**
 * Category ids are data, not a fixed union: the marketplace admin can add categories at any time.
 * The original three ranges keep their ids ('home-decor-gifts', 'power-tools', 'home-kitchen').
 */
export type CategoryId = string

/** Icon keys a category can use. Mapped to Lucide icons in `lib/categoryIcons.tsx`. */
export const CATEGORY_ICONS = ['shirt', 'sparkles', 'baby', 'gem', 'heart-pulse', 'house', 'cooking-pot', 'wrench', 'smartphone', 'footprints', 'dumbbell', 'gift', 'book', 'car', 'paw', 'shopping-bag'] as const
export type CategoryIcon = (typeof CATEGORY_ICONS)[number]

export interface Category {
  /** The category slug (used in /collections/{slug} links). */
  id: CategoryId
  /** Numeric id in the API (catalog.Categories.Id). */
  apiId: number
  /** Slug of the parent category; empty for top-level categories. */
  parentId?: CategoryId
  name: string
  description: string
  /** Accent colour (hex) used for the category chip, icon bubble and tiles. */
  color: string
  icon: CategoryIcon
  /** Cover image for collection tiles; a coloured icon tile is shown when omitted. */
  image?: string
  isActive: boolean
  sortOrder: number
  /** 0 = top level, 1, 2. */
  depth: number
  /** Products are listed in leaf categories only. */
  isLeaf: boolean
  /** Live products in this category and its sub-categories. */
  liveProductCount: number
}

/** An approved shop on the marketplace (public profile from GET /sellers). */
export interface Shop {
  id: number
  slug: string
  shopName: string
  description: string
  logoUrl?: string
  city?: string
  state?: string
  /** The platform official store. */
  isOfficial: boolean
  /** Brand colour for the shop avatar. */
  color: string
  /** Top-level category slugs the shop sells in. */
  categoryIds: CategoryId[]
  liveProductCount: number
  approvedAt?: string
}
