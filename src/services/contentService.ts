// Real API (Phase 6): admin-managed storefront content.
//   Public: GET /home, /banners?placement=, /pages?group=, /pages/{slug}, /settings
//   Admin:  /admin/banners (+ POST /admin/banners/images), /admin/home-sections (+ PUT order), /admin/pages  (content.manage)
//           /admin/settings (settings.manage)
import { apiClient } from '@/lib/apiClient'
import type {
  Banner,
  CmsPage,
  HomePage,
  HomeSection,
  PageGroup,
  PlatformSetting,
  SaveBannerInput,
  SaveHomeSectionInput,
  SavePageInput,
  SettingValueInput,
} from '@/types/content'

export const contentService = {
  home: (signal?: AbortSignal) => apiClient.get<HomePage>('/home', { signal }),
  banners: (placement?: string) => apiClient.get<Banner[]>('/banners', { query: { placement } }),
  pages: (group?: PageGroup) => apiClient.get<CmsPage[]>('/pages', { query: { group } }),
  page: (slug: string) => apiClient.get<CmsPage>(`/pages/${encodeURIComponent(slug)}`),
  settings: () => apiClient.get<Record<string, string>>('/settings'),
}

export const adminContentService = {
  banners: (placement?: string) => apiClient.get<Banner[]>('/admin/banners', { query: { placement } }),
  banner: (id: number) => apiClient.get<Banner>(`/admin/banners/${id}`),
  createBanner: (input: SaveBannerInput) => apiClient.post<Banner>('/admin/banners', input),
  updateBanner: (id: number, input: SaveBannerInput) => apiClient.put<Banner>(`/admin/banners/${id}`, input),
  deleteBanner: (id: number) => apiClient.delete(`/admin/banners/${id}`),
  uploadImage: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return apiClient.post<{ url: string; key: string }>('/admin/banners/images', form)
  },

  sections: () => apiClient.get<HomeSection[]>('/admin/home-sections'),
  section: (id: number) => apiClient.get<HomeSection>(`/admin/home-sections/${id}`),
  createSection: (input: SaveHomeSectionInput) => apiClient.post<HomeSection>('/admin/home-sections', input),
  updateSection: (id: number, input: SaveHomeSectionInput) => apiClient.put<HomeSection>(`/admin/home-sections/${id}`, input),
  deleteSection: (id: number) => apiClient.delete(`/admin/home-sections/${id}`),
  reorderSections: (sectionIds: number[]) => apiClient.put<HomeSection[]>('/admin/home-sections/order', { sectionIds }),

  pages: () => apiClient.get<CmsPage[]>('/admin/pages'),
  page: (id: number) => apiClient.get<CmsPage>(`/admin/pages/${id}`),
  createPage: (input: SavePageInput) => apiClient.post<CmsPage>('/admin/pages', input),
  updatePage: (id: number, input: SavePageInput) => apiClient.put<CmsPage>(`/admin/pages/${id}`, input),
  deletePage: (id: number) => apiClient.delete(`/admin/pages/${id}`),

  settings: () => apiClient.get<PlatformSetting[]>('/admin/settings'),
  updateSettings: (settings: SettingValueInput[]) => apiClient.put<PlatformSetting[]>('/admin/settings', { settings }),
}
