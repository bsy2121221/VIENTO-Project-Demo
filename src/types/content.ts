// Phase 6: admin-managed storefront content (banners, home sections, CMS pages, platform settings).

export type HomeSectionType =
  | 'hero'
  | 'category_strip'
  | 'category_tiles'
  | 'product_row'
  | 'banner_pair'
  | 'product_tabs'
  | 'feature_banner'
  | 'product_feed'
  | 'seller_cta'
  | 'testimonials'
  | 'promise'
  | 'support'
  | 'trust_bar'
  | 'rich_text'

export type HomeSectionItemType = 'tile' | 'scene' | 'testimonial' | 'perk' | 'spec' | 'chip' | 'contact' | 'trust' | 'link'
export type BannerTheme = 'dark' | 'light' | 'photo' | 'cutout'
export type ContentState = 'live' | 'scheduled' | 'expired' | 'inactive'
export type PageGroup = 'info' | 'policy' | 'help'

/** Product rule of product sections. Unknown keys are ignored. */
export interface SourceRule {
  featured?: boolean
  sort?: 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'discount' | 'rating'
  category?: string
  inStock?: boolean
  limit?: number
  pageSize?: number
  showMaxDiscount?: boolean
  demo?: boolean
}

export interface Banner {
  id: number
  placement: string
  eyebrow?: string
  title: string
  altTitle?: string
  subtitle?: string
  imageUrl?: string
  mobileImageUrl?: string
  imageAlt?: string
  linkUrl?: string
  ctaText?: string
  secondaryLinkUrl?: string
  secondaryCtaText?: string
  theme: BannerTheme
  accentColour?: string
  /** 'category:<slug>' or 'product:<slug>'. */
  priceSource?: string
  sortOrder: number
  // Admin only
  name?: string
  isActive?: boolean
  startsAt?: string
  endsAt?: string
  state?: ContentState
  updatedAt?: string
  rowVersion?: string
}

export interface HomeSectionItem {
  id: number
  itemType: HomeSectionItemType
  title?: string
  subtitle?: string
  body?: string
  imageUrl?: string
  imageAlt?: string
  linkUrl?: string
  ctaText?: string
  iconKey?: string
  colour?: string
  variant?: string
  sortOrder: number
  isActive: boolean
}

export interface HomeSection {
  id: number
  type: HomeSectionType
  eyebrow?: string
  title?: string
  subtitle?: string
  body?: string
  linkUrl?: string
  linkText?: string
  placement?: string
  sourceRule?: SourceRule
  sortOrder: number
  items: HomeSectionItem[]
  banners?: Banner[]
  // Admin only
  name?: string
  isActive?: boolean
  startsAt?: string
  endsAt?: string
  state?: ContentState
  itemCount?: number
  updatedAt?: string
  rowVersion?: string
}

export interface HomePage {
  sections: HomeSection[]
  generatedAt: string
}

export interface CmsPage {
  id: number
  slug: string
  title: string
  metaDescription?: string
  /** Markdown; absent in lists. */
  body?: string
  pageGroup: PageGroup
  sortOrder: number
  updatedAt?: string
  // Admin only
  isPublished?: boolean
  isSystem?: boolean
  publishedAt?: string
  rowVersion?: string
}

export type SettingValueType = 'text' | 'multiline' | 'bool' | 'int' | 'url' | 'email' | 'phone'

export interface PlatformSetting {
  key: string
  value: string
  valueType: SettingValueType
  group: string
  label: string
  description?: string
  isPublic: boolean
  sortOrder: number
  updatedAt?: string
  rowVersion: string
}

export interface SaveBannerInput {
  placement: string
  name: string
  eyebrow?: string
  title: string
  altTitle?: string
  subtitle?: string
  imageUrl?: string
  mobileImageUrl?: string
  imageAlt?: string
  linkUrl?: string
  ctaText?: string
  secondaryLinkUrl?: string
  secondaryCtaText?: string
  theme: BannerTheme
  accentColour?: string
  priceSource?: string
  sortOrder: number
  startsAt?: string | null
  endsAt?: string | null
  isActive: boolean
  rowVersion?: string
}

export type HomeSectionItemInput = Omit<HomeSectionItem, 'id' | 'sortOrder'>

export interface SaveHomeSectionInput {
  type: HomeSectionType
  name: string
  eyebrow?: string
  title?: string
  subtitle?: string
  body?: string
  linkUrl?: string
  linkText?: string
  placement?: string
  sourceRule?: SourceRule | null
  sortOrder?: number
  isActive: boolean
  startsAt?: string | null
  endsAt?: string | null
  items: HomeSectionItemInput[]
  rowVersion?: string
}

export interface SavePageInput {
  slug: string
  title: string
  metaDescription?: string
  body: string
  pageGroup: PageGroup
  sortOrder: number
  isPublished: boolean
  rowVersion?: string
}

export interface SettingValueInput {
  key: string
  value: string
  rowVersion?: string
}
