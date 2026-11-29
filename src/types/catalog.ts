// Catalogue and inventory types. These mirror the VIENTO API DTOs (Viento.Models.Catalog) one to one.

export type ProductStatus = 'draft' | 'pending' | 'live' | 'rejected' | 'disabled' | 'paused'
export const PRODUCT_STATUSES: ProductStatus[] = ['draft', 'pending', 'live', 'rejected', 'disabled', 'paused']

export type AttributeInputType = 'text' | 'colour'

export interface ApiCategory {
  id: number
  parentId?: number
  name: string
  slug: string
  description?: string
  iconKey?: string
  imageUrl?: string
  colour?: string
  depth: number
  sortOrder: number
  isActive: boolean
  /** Products can only be listed in leaf categories. */
  isLeaf: boolean
  /** Live products in this category and its sub-categories. */
  liveProductCount: number
  // Admin only
  productCount?: number
  commissionPercent?: number
  defaultHsnCode?: string
  defaultGstRate?: number
  rowVersion?: string
}

export interface AttributeValue {
  id: number
  value: string
  slug: string
  colourHex?: string
  sortOrder: number
  isActive: boolean
}

export interface Attribute {
  id: number
  code: string
  name: string
  inputType: AttributeInputType
  isVariantAxis: boolean
  isFilterable: boolean
  sortOrder: number
  isActive: boolean
  categoryCount?: number
  rowVersion?: string
  values: AttributeValue[]
}

/** An attribute as it applies to one category (own or inherited). */
export interface CategoryAttribute {
  id: number
  code: string
  name: string
  inputType: AttributeInputType
  isVariantAxis: boolean
  isFilterable: boolean
  isRequired: boolean
  sortOrder: number
  inheritedFromCategoryId?: number
  values: AttributeValue[]
}

export interface Brand {
  id: number
  name: string
  slug: string
  logoUrl?: string
  isActive: boolean
  productCount?: number
  rowVersion?: string
}

export interface SellerRef {
  id: number
  name?: string
  slug?: string
  isOfficialStore: boolean
}

/** Product tile on listings and search results. */
export interface ProductCardItem {
  id: number
  productCode: string
  slug: string
  name: string
  shortDescription?: string
  categoryId: number
  categoryName: string
  categorySlug: string
  brandName?: string
  seller: SellerRef
  price: number
  mrp: number
  discountPercent: number
  variantCount: number
  /** Add to cart directly when variantCount is 1. */
  defaultVariantId?: number
  imageUrl?: string
  imageNote?: string
  avgRating: number
  ratingCount: number
  isFeatured: boolean
  inStock: boolean
}

export interface FacetValue {
  id: number
  name: string
  slug?: string
  colourHex?: string
  count: number
}

export interface AttributeFacet {
  attributeId: number
  code: string
  name: string
  inputType: AttributeInputType
  values: FacetValue[]
}

export interface ProductSearchResult {
  items: ProductCardItem[]
  pageNumber: number
  pageSize: number
  totalCount: number
  totalPages: number
  hasNextPage: boolean
  category?: ApiCategory
  facets: {
    categories: FacetValue[]
    brands: FacetValue[]
    attributes: AttributeFacet[]
    minPrice?: number
    maxPrice?: number
  }
}

export type ProductSort = 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'discount' | 'rating'

export interface ProductSearchParams {
  q?: string
  /** Category slug (includes sub-categories). */
  category?: string
  /** Seller (shop) slug. */
  seller?: string
  brands?: number[]
  /** Attribute value ids (colours, sizes ...). */
  values?: number[]
  minPrice?: number
  maxPrice?: number
  minDiscount?: number
  minRating?: number
  inStock?: boolean
  featured?: boolean
  sort?: ProductSort
  page?: number
  pageSize?: number
}

export interface ProductOption {
  attributeId: number
  code: string
  name: string
  inputType: AttributeInputType
  values: AttributeValue[]
}

export interface ProductVariant {
  id: number
  sku: string
  variantText?: string
  mrp: number
  sellingPrice: number
  discountPercent: number
  optionValueIds: number[]
  inStock: boolean
  /** Storefront: "Only N left" when 5 or fewer. */
  lowStockQuantity?: number
  // Seller panel and admin only
  isActive?: boolean
  weightGrams?: number
  lengthCm?: number
  breadthCm?: number
  heightCm?: number
  onHand?: number
  reserved?: number
  available?: number
  lowStockThreshold?: number
}

export interface ProductImageItem {
  id: number
  url: string
  altText?: string
  /** Colour (attribute value) this photo shows. */
  attributeValueId?: number
}

export interface ProductSpec {
  label: string
  value: string
}

export interface ProductHistoryItem {
  fromStatus?: ProductStatus
  toStatus: ProductStatus
  reason?: string
  at: string
}

export interface ProductDetail {
  id: number
  productCode: string
  slug: string
  name: string
  shortDescription?: string
  description?: string
  categoryId: number
  categoryName: string
  categorySlug: string
  breadcrumb: FacetValue[]
  brandId?: number
  brandName?: string
  seller: SellerRef
  hsnCode?: string
  gstRate: number
  returnPolicyDays: number
  isCodAllowed: boolean
  isFeatured: boolean
  imageNote?: string
  avgRating: number
  ratingCount: number
  price?: number
  mrp?: number
  discountPercent: number
  defaultVariantId?: number
  options: ProductOption[]
  variants: ProductVariant[]
  images: ProductImageItem[]
  specs: ProductSpec[]
  highlights: string[]
  details: Array<{ attributeId: number; code: string; name: string; values: AttributeValue[] }>
  // Seller panel and admin only
  status?: ProductStatus
  reviewNote?: string
  submittedAt?: string
  approvedAt?: string
  updatedAt?: string
  rowVersion?: string
  attributeValueIds?: number[]
  history?: ProductHistoryItem[]
}

export interface ProductListItem {
  id: number
  productCode: string
  name: string
  slug: string
  status: ProductStatus
  categoryId: number
  categoryName: string
  brandName?: string
  seller: SellerRef
  price?: number
  mrp?: number
  discountPercent: number
  variantCount: number
  imageUrl?: string
  isFeatured: boolean
  reviewNote?: string
  totalStock: number
  lowStock: boolean
  submittedAt?: string
  approvedAt?: string
  createdAt: string
  updatedAt?: string
  rowVersion: string
}

/** Current price and availability of a variant (cart lines). */
export interface VariantLookup {
  variantId: number
  productId: number
  productCode: string
  productName: string
  productSlug: string
  sku: string
  variantText?: string
  mrp: number
  sellingPrice: number
  imageUrl?: string
  seller: SellerRef
  available: number
  /** False when the product is no longer live or the variant was removed. */
  isPurchasable: boolean
  isCodAllowed: boolean
  returnPolicyDays: number
}

export interface StockItem {
  variantId: number
  productId: number
  productCode: string
  productName: string
  productStatus: ProductStatus
  imageUrl?: string
  sku: string
  variantText?: string
  mrp: number
  sellingPrice: number
  isActive: boolean
  seller?: SellerRef
  onHand: number
  reserved: number
  available: number
  lowStockThreshold: number
  isLow: boolean
  updatedAt: string
}

export interface StockSummary {
  variantCount: number
  lowStockCount: number
  outOfStockCount: number
  unitsAvailable: number
}

export interface PublicShop {
  id: number
  sellerCode: string
  storeName: string
  slug: string
  logoUrl?: string
  bannerUrl?: string
  description?: string
  isOfficialStore: boolean
  rating?: number
  approvedAt?: string
  city?: string
  state?: string
  liveProductCount?: number
  categorySlugs: string[]
}

// ---- Requests ----

export interface ProductVariantInput {
  id?: number
  sku: string
  mrp: number
  sellingPrice: number
  weightGrams: number
  lengthCm?: number
  breadthCm?: number
  heightCm?: number
  isActive: boolean
  optionValueIds: number[]
  /** Units in stock. Omit to keep the current stock (new variants start at 0). */
  stock?: number
  lowStockThreshold?: number
}

export interface SaveProductRequest {
  categoryId: number
  brandId?: number
  name: string
  slug?: string
  shortDescription?: string
  description?: string
  hsnCode?: string
  gstRate: number
  returnPolicyDays: number
  isCodAllowed: boolean
  imageNote?: string
  specs: ProductSpec[]
  highlights: string[]
  attributeValueIds: number[]
  variants: ProductVariantInput[]
  rowVersion?: string
}

export interface InventoryUpdateItem {
  variantId: number
  onHand?: number
  lowStockThreshold?: number
  mrp?: number
  sellingPrice?: number
}

export interface SaveCategoryRequest {
  parentId?: number
  name: string
  slug?: string
  description?: string
  iconKey?: string
  imageUrl?: string
  colour?: string
  sortOrder: number
  isActive: boolean
  commissionPercent?: number
  defaultHsnCode?: string
  defaultGstRate?: number
  rowVersion?: string
}

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  pending: 'Waiting for approval',
  live: 'Live',
  rejected: 'Rejected',
  disabled: 'Disabled by admin',
  paused: 'Paused',
}

/** GST rates accepted by the API. */
export const GST_RATES = [0, 0.25, 1.5, 3, 5, 12, 18, 28, 40] as const
