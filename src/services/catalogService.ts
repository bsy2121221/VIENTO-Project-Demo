// Real API (Phase 3). Public catalogue, the seller's products and inventory, and admin catalogue management.
//   Public:  GET /categories, /categories/{id}/attributes, /brands, /products, /products/{slug}, /variants?ids=, /sellers, /sellers/{slug}
//   Seller:  /seller/products (CRUD, submit, pause, resume, withdraw, images), /seller/inventory (list, summary, bulk update)
//   Admin:   /admin/categories, /admin/brands, /admin/attributes, /admin/products (moderation), /admin/inventory
import { apiClient, type PagedResult } from '@/lib/apiClient'
import type {
  ApiCategory,
  Attribute,
  AttributeInputType,
  Brand,
  CategoryAttribute,
  InventoryUpdateItem,
  ProductDetail,
  ProductListItem,
  ProductSearchParams,
  ProductSearchResult,
  ProductStatus,
  PublicShop,
  SaveCategoryRequest,
  SaveProductRequest,
  StockItem,
  StockSummary,
  VariantLookup,
} from '@/types/catalog'

export const catalogService = {
  categories: () => apiClient.get<ApiCategory[]>('/categories'),

  categoryAttributes: (categoryId: number) => apiClient.get<CategoryAttribute[]>(`/categories/${categoryId}/attributes`),

  brands: (search?: string) => apiClient.get<Brand[]>('/brands', { query: { search } }),

  search: (p: ProductSearchParams, signal?: AbortSignal) =>
    apiClient.get<ProductSearchResult>('/products', {
      signal,
      query: {
        q: p.q,
        category: p.category,
        seller: p.seller,
        brands: p.brands?.length ? p.brands.join(',') : undefined,
        values: p.values?.length ? p.values.join(',') : undefined,
        minPrice: p.minPrice,
        maxPrice: p.maxPrice,
        minDiscount: p.minDiscount,
        minRating: p.minRating,
        inStock: p.inStock || undefined,
        featured: p.featured || undefined,
        sort: p.sort,
        page: p.page,
        pageSize: p.pageSize,
      },
    }),

  product: (slug: string) => apiClient.get<ProductDetail>(`/products/${encodeURIComponent(slug)}`),

  variants: (ids: number[]) => (ids.length ? apiClient.get<VariantLookup[]>('/variants', { query: { ids } }) : Promise.resolve([] as VariantLookup[])),

  shops: (top = 24) => apiClient.get<PublicShop[]>('/sellers', { query: { top } }),

  shop: (slug: string) => apiClient.get<PublicShop>(`/sellers/${encodeURIComponent(slug)}`),
}

export interface SellerProductListParams {
  status?: ProductStatus
  categoryId?: number
  search?: string
  lowStock?: boolean
  pageNumber?: number
  pageSize?: number
  sortBy?: 'updatedAt' | 'createdAt' | 'name' | 'price' | 'stock'
  sortDir?: 'asc' | 'desc'
}

export interface StockListParams {
  search?: string
  filter?: 'low' | 'out'
  sellerId?: number
  pageNumber?: number
  pageSize?: number
  sortBy?: 'available' | 'name' | 'sku' | 'updatedAt'
  sortDir?: 'asc' | 'desc'
}

export const sellerCatalogService = {
  list: (params: SellerProductListParams) => apiClient.get<PagedResult<ProductListItem>>('/seller/products', { query: { ...params } }),
  counts: () => apiClient.get<Record<ProductStatus, number>>('/seller/products/counts'),
  get: (id: number) => apiClient.get<ProductDetail>(`/seller/products/${id}`),
  create: (body: SaveProductRequest) => apiClient.post<ProductDetail>('/seller/products', body),
  update: (id: number, body: SaveProductRequest) => apiClient.put<ProductDetail>(`/seller/products/${id}`, body),
  remove: (id: number) => apiClient.delete(`/seller/products/${id}`),
  submit: (id: number) => apiClient.post<ProductDetail>(`/seller/products/${id}/submit`),
  pause: (id: number) => apiClient.post<ProductDetail>(`/seller/products/${id}/pause`),
  resume: (id: number) => apiClient.post<ProductDetail>(`/seller/products/${id}/resume`),
  withdraw: (id: number) => apiClient.post<ProductDetail>(`/seller/products/${id}/withdraw`),
  addImage: (id: number, file: File, attributeValueId?: number) => {
    const form = new FormData()
    form.append('file', file)
    if (attributeValueId) form.append('attributeValueId', String(attributeValueId))
    return apiClient.post<ProductDetail>(`/seller/products/${id}/images`, form)
  },
  deleteImage: (id: number, imageId: number) => apiClient.delete<ProductDetail>(`/seller/products/${id}/images/${imageId}`),
  reorderImages: (id: number, imageIds: number[]) => apiClient.put<ProductDetail>(`/seller/products/${id}/images/order`, { imageIds }),

  inventory: (params: StockListParams) => apiClient.get<PagedResult<StockItem>>('/seller/inventory', { query: { ...params } }),
  inventorySummary: () => apiClient.get<StockSummary>('/seller/inventory/summary'),
  updateInventory: (items: InventoryUpdateItem[], reason: 'restock' | 'adjustment' = 'adjustment', note?: string) =>
    apiClient.put<StockSummary>('/seller/inventory', { items, reason, note }),
}

export interface AdminProductListParams {
  status?: ProductStatus
  sellerId?: number
  categoryId?: number
  search?: string
  pageNumber?: number
  pageSize?: number
  sortBy?: 'updatedAt' | 'createdAt' | 'submittedAt' | 'name' | 'price' | 'stock'
  sortDir?: 'asc' | 'desc'
}

export type AdminProductAction = 'approve' | 'reject' | 'disable' | 'reinstate'

export const adminCatalogService = {
  categories: () => apiClient.get<ApiCategory[]>('/admin/categories'),
  createCategory: (body: SaveCategoryRequest) => apiClient.post<ApiCategory>('/admin/categories', body),
  updateCategory: (id: number, body: SaveCategoryRequest) => apiClient.put<ApiCategory>(`/admin/categories/${id}`, body),
  categoryAttributes: (id: number) => apiClient.get<CategoryAttribute[]>(`/admin/categories/${id}/attributes`),
  setCategoryAttributes: (id: number, attributes: Array<{ attributeId: number; isRequired: boolean }>) =>
    apiClient.put<CategoryAttribute[]>(`/admin/categories/${id}/attributes`, { attributes }),

  brands: (search?: string) => apiClient.get<Brand[]>('/admin/brands', { query: { search } }),
  createBrand: (body: { name: string; slug?: string; logoUrl?: string; isActive: boolean }) => apiClient.post<Brand>('/admin/brands', body),
  updateBrand: (id: number, body: { name: string; slug?: string; logoUrl?: string; isActive: boolean; rowVersion?: string }) =>
    apiClient.put<Brand>(`/admin/brands/${id}`, body),

  attributes: () => apiClient.get<Attribute[]>('/admin/attributes'),
  createAttribute: (body: AttributeInput) => apiClient.post<Attribute>('/admin/attributes', body),
  updateAttribute: (id: number, body: AttributeInput) => apiClient.put<Attribute>(`/admin/attributes/${id}`, body),
  createValue: (attributeId: number, body: AttributeValueInput) => apiClient.post<Attribute>(`/admin/attributes/${attributeId}/values`, body),
  updateValue: (attributeId: number, valueId: number, body: AttributeValueInput) =>
    apiClient.put<Attribute>(`/admin/attributes/${attributeId}/values/${valueId}`, body),

  products: (params: AdminProductListParams) => apiClient.get<PagedResult<ProductListItem>>('/admin/products', { query: { ...params } }),
  productCounts: () => apiClient.get<Record<ProductStatus, number>>('/admin/products/counts'),
  product: (id: number) => apiClient.get<ProductDetail>(`/admin/products/${id}`),
  actOnProduct: (id: number, action: AdminProductAction, reason?: string, rowVersion?: string) =>
    apiClient.post<ProductDetail>(`/admin/products/${id}/${action}`, { reason: reason?.trim() || null, rowVersion }),
  setFeatured: (id: number, isFeatured: boolean) => apiClient.put<ProductDetail>(`/admin/products/${id}/featured`, { isFeatured }),

  inventory: (params: StockListParams) => apiClient.get<PagedResult<StockItem>>('/admin/inventory', { query: { ...params } }),
  inventorySummary: () => apiClient.get<StockSummary>('/admin/inventory/summary'),
}

export interface AttributeInput {
  code?: string
  name: string
  inputType: AttributeInputType
  isVariantAxis: boolean
  isFilterable: boolean
  sortOrder: number
  isActive: boolean
  rowVersion?: string
}

export interface AttributeValueInput {
  value: string
  slug?: string
  colourHex?: string
  sortOrder: number
  isActive: boolean
}
