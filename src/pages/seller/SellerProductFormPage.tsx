import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, ImagePlus, Info, Pause, Play, Plus, Save, Send, Star, Trash2, Undo2, X } from 'lucide-react'
import SellerNav, { NotApprovedPanel, ProductStatusBadge, errorMessage, isNotApproved } from '@/components/seller/SellerNav'
import { ErrorState, Field, PageLoader, ProductImage, Spinner } from '@/components/ui'
import { useCatalog } from '@/context/StoreContext'
import { useToast } from '@/context/ToastContext'
import { isApiError, type ApiError } from '@/lib/apiError'
import { cn, formatDateTime } from '@/lib/format'
import { catalogService, sellerCatalogService as api } from '@/services/catalogService'
import type { Category } from '@/types'
import {
  GST_RATES,
  PRODUCT_STATUS_LABELS,
  type Brand,
  type CategoryAttribute,
  type ProductDetail,
  type ProductVariantInput,
  type SaveProductRequest,
} from '@/types/catalog'

/* ======================================================================
   /seller/products/new and /seller/products/:id: the product form
   ====================================================================== */

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

interface VariantRow {
  /** Sorted option value ids joined with "-" ('' for a product without options). */
  key: string
  id?: number
  optionValueIds: number[]
  sku: string
  skuTouched: boolean
  mrp: string
  sellingPrice: string
  weightGrams: string
  stock: string
  lowStockThreshold: string
  isActive: boolean
}

interface FormState {
  categorySlug: string
  brandId: string
  name: string
  shortDescription: string
  description: string
  hsnCode: string
  gstRate: number
  returnPolicyDays: string
  isCodAllowed: boolean
  imageNote: string
}

const EMPTY_FORM: FormState = {
  categorySlug: '',
  brandId: '',
  name: '',
  shortDescription: '',
  description: '',
  hsnCode: '',
  gstRate: 18,
  returnPolicyDays: '7',
  isCodAllowed: true,
  imageNote: '',
}

const keyOf = (ids: number[]) => [...ids].sort((a, b) => a - b).join('-')

const skuPart = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

const suggestSku = (name: string, valueLabels: string[]) => {
  const base = skuPart(name).split('-').filter(Boolean).slice(0, 3).map((w) => w.slice(0, 4)).join('-') || 'SKU'
  return [base, ...valueLabels.map((v) => skuPart(v).slice(0, 6))].filter(Boolean).join('-').slice(0, 40)
}

const num = (s: string) => (s.trim() === '' ? NaN : Number(s))

/** Every combination of the selected values, one value per axis (axes in attribute order). */
const combinations = (axes: number[][]): number[][] =>
  axes.reduce<number[][]>((acc, values) => acc.flatMap((combo) => values.map((v) => [...combo, v])), [[]])

export default function SellerProductFormPage() {
  const { id } = useParams()
  const productId = id ? Number(id) : null
  const navigate = useNavigate()
  const toast = useToast()
  const { allCategories, loading: catalogLoading } = useCatalog()

  const [product, setProduct] = useState<ProductDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notApproved, setNotApproved] = useState(false)
  const [brands, setBrands] = useState<Brand[]>([])
  const [attrs, setAttrs] = useState<CategoryAttribute[]>([])
  const [attrsLoading, setAttrsLoading] = useState(false)
  /** Category whose attributes are in `attrs` (the variant matrix waits for it). */
  const [attrsCategory, setAttrsCategory] = useState<number | null>(null)

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [detailIds, setDetailIds] = useState<number[]>([])
  const [axisSel, setAxisSel] = useState<Record<number, number[]>>({})
  const [rows, setRows] = useState<VariantRow[]>([])
  const [specs, setSpecs] = useState<Array<{ label: string; value: string }>>([])
  const [highlights, setHighlights] = useState<string[]>([])

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<ApiError | string | null>(null)
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  // Set right after creating so the route change does not reload what we already have.
  const skipLoadFor = useRef<number | null>(null)

  const leafCategories = useMemo(() => allCategories.filter((c) => c.isLeaf && c.parentId), [allCategories])
  const pathOf = useCallback(
    (c: Category) => {
      const names = [c.name]
      let parent = allCategories.find((x) => x.id === c.parentId)
      while (parent) {
        names.unshift(parent.name)
        parent = allCategories.find((x) => x.id === parent!.parentId)
      }
      return names.join(' › ')
    },
    [allCategories],
  )
  const category = allCategories.find((c) => c.id === form.categorySlug)
  const axes = useMemo(() => attrs.filter((a) => a.isVariantAxis), [attrs])
  const detailAttrs = useMemo(() => attrs.filter((a) => !a.isVariantAxis), [attrs])

  // ---- Load ----
  const hydrate = useCallback(
    (p: ProductDetail) => {
      setProduct(p)
      setForm({
        categorySlug: allCategories.find((c) => c.apiId === p.categoryId)?.id ?? '',
        brandId: p.brandId ? String(p.brandId) : '',
        name: p.name,
        shortDescription: p.shortDescription ?? '',
        description: p.description ?? '',
        hsnCode: p.hsnCode ?? '',
        gstRate: p.gstRate,
        returnPolicyDays: String(p.returnPolicyDays),
        isCodAllowed: p.isCodAllowed,
        imageNote: p.imageNote ?? '',
      })
      setDetailIds(p.attributeValueIds ?? [])
      setAxisSel(Object.fromEntries(p.options.map((o) => [o.attributeId, o.values.map((v) => v.id)])))
      setRows(
        p.variants.map((v) => ({
          key: keyOf(v.optionValueIds),
          id: v.id,
          optionValueIds: v.optionValueIds,
          sku: v.sku,
          skuTouched: true,
          mrp: String(v.mrp),
          sellingPrice: String(v.sellingPrice),
          weightGrams: String(v.weightGrams ?? 500),
          stock: String(v.onHand ?? 0),
          lowStockThreshold: String(v.lowStockThreshold ?? 5),
          isActive: v.isActive ?? true,
        })),
      )
      setSpecs(p.specs.map((s) => ({ ...s })))
      setHighlights([...p.highlights])
    },
    [allCategories],
  )

  useEffect(() => {
    catalogService.brands().then(setBrands).catch(() => setBrands([]))
  }, [])

  useEffect(() => {
    if (catalogLoading) return
    if (productId === null) {
      setProduct(null)
      setForm(EMPTY_FORM)
      setDetailIds([])
      setAxisSel({})
      setRows([])
      setSpecs([])
      setHighlights([])
      // Probe approval so an unapproved seller sees the right message straight away.
      api.counts().catch((e) => isNotApproved(e) && setNotApproved(true))
      return
    }
    if (skipLoadFor.current === productId) {
      skipLoadFor.current = null
      return
    }
    setLoadError(null)
    api
      .get(productId)
      .then(hydrate)
      .catch((e) => {
        if (isNotApproved(e)) setNotApproved(true)
        else setLoadError(errorMessage(e, 'Could not load the product.'))
      })
  }, [productId, catalogLoading, hydrate])

  // Category attributes (own + inherited) whenever the category changes.
  useEffect(() => {
    if (!category) {
      setAttrs([])
      setAttrsCategory(null)
      return
    }
    let cancelled = false
    setAttrsLoading(true)
    catalogService
      .categoryAttributes(category.apiId)
      .then((a) => {
        if (cancelled) return
        setAttrs(a)
        setAttrsCategory(category.apiId)
        // Drop selections that do not belong to the new category.
        const allowed = new Set(a.flatMap((x) => x.values.map((v) => v.id)))
        const axisIds = new Set(a.filter((x) => x.isVariantAxis).map((x) => x.id))
        setDetailIds((ids) => ids.filter((v) => allowed.has(v)))
        setAxisSel((sel) => Object.fromEntries(Object.entries(sel).filter(([k]) => axisIds.has(Number(k)))))
      })
      .catch(() => {
        if (cancelled) return
        setAttrs([])
        setAttrsCategory(category.apiId)
      })
      .finally(() => !cancelled && setAttrsLoading(false))
    return () => {
      cancelled = true
    }
  }, [category?.apiId])

  // ---- Variant matrix ----
  const valueLabel = useCallback(
    (valueId: number) => {
      for (const a of attrs) {
        const v = a.values.find((x) => x.id === valueId)
        if (v) return v.value
      }
      for (const o of product?.options ?? []) {
        const v = o.values.find((x) => x.id === valueId)
        if (v) return v.value
      }
      return `#${valueId}`
    },
    [attrs, product],
  )

  // Rebuild the rows when the selected options change, keeping what the seller already typed for each combination.
  useEffect(() => {
    if (!category || attrsCategory !== category.apiId) return
    const selectedAxes = axes.filter((a) => (axisSel[a.id] ?? []).length > 0)
    const combos = selectedAxes.length ? combinations(selectedAxes.map((a) => a.values.filter((v) => axisSel[a.id]!.includes(v.id)).map((v) => v.id))) : [[]]
    setRows((current) => {
      const template = current[0]
      const next = combos.map((ids) => {
        const key = keyOf(ids)
        const existing = current.find((r) => r.key === key)
        if (existing) return existing
        return {
          key,
          optionValueIds: ids,
          sku: '',
          skuTouched: false,
          mrp: template?.mrp ?? '',
          sellingPrice: template?.sellingPrice ?? '',
          weightGrams: template?.weightGrams ?? '500',
          stock: '0',
          lowStockThreshold: template?.lowStockThreshold ?? '5',
          isActive: true,
        }
      })
      const same = next.length === current.length && next.every((r, i) => r === current[i])
      return same ? current : next
    })
  }, [axisSel, axes, attrsCategory, category])

  // Suggested SKUs follow the name and options until the seller edits them.
  useEffect(() => {
    setRows((current) => {
      let changed = false
      const next = current.map((r) => {
        if (r.skuTouched) return r
        const sku = suggestSku(form.name, r.optionValueIds.map(valueLabel))
        if (sku === r.sku) return r
        changed = true
        return { ...r, sku }
      })
      return changed ? next : current
    })
  }, [form.name, rows.length, valueLabel])

  const setRow = (key: string, patch: Partial<VariantRow>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const applyToAll = (field: 'mrp' | 'sellingPrice' | 'weightGrams' | 'stock') => {
    const first = rows[0]?.[field] ?? ''
    setRows((list) => list.map((r) => ({ ...r, [field]: first })))
  }

  const toggleAxisValue = (attributeId: number, valueId: number) =>
    setAxisSel((sel) => {
      const cur = sel[attributeId] ?? []
      return { ...sel, [attributeId]: cur.includes(valueId) ? cur.filter((v) => v !== valueId) : [...cur, valueId] }
    })

  const toggleDetail = (valueId: number) => setDetailIds((ids) => (ids.includes(valueId) ? ids.filter((v) => v !== valueId) : [...ids, valueId]))

  // ---- Save ----
  const set = <K extends keyof FormState>(k: K) => (v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }))

  const validate = (): string | null => {
    if (!category) return 'Choose a category.'
    if (form.name.trim().length < 3) return 'Enter a product name of at least 3 characters.'
    if (rows.length === 0) return 'Add at least one variant.'
    if (rows.length > 100) return 'A product can have at most 100 variants. Choose fewer options.'
    for (const r of rows) {
      const label = r.optionValueIds.length ? r.optionValueIds.map(valueLabel).join(' / ') : 'the variant'
      const mrp = num(r.mrp)
      const price = num(r.sellingPrice)
      if (!r.sku.trim()) return `Enter a SKU for ${label}.`
      if (!(price > 0)) return `Enter a selling price for ${label}.`
      if (!(mrp > 0)) return `Enter the MRP for ${label}.`
      if (price > mrp) return `The selling price of ${label} is higher than its MRP.`
      const w = num(r.weightGrams)
      if (!(w >= 1 && w <= 100000)) return `Enter the packed weight in grams for ${label}.`
      if (!(num(r.stock) >= 0)) return `Enter the stock for ${label} (0 or more).`
    }
    const skus = rows.map((r) => r.sku.trim().toUpperCase())
    if (new Set(skus).size !== skus.length) return 'Each variant needs its own SKU.'
    const missing = detailAttrs.filter((a) => a.isRequired && !a.values.some((v) => detailIds.includes(v.id)))
    if (missing.length) return `Fill in: ${missing.map((a) => a.name).join(', ')}.`
    if (specs.some((s) => !s.label.trim() !== !s.value.trim())) return 'Each specification needs both a name and a value.'
    return null
  }

  const save = async () => {
    const problem = validate()
    if (problem) {
      setSaveError(problem)
      return
    }
    setSaveError(null)
    setSaving(true)
    const body: SaveProductRequest = {
      categoryId: category!.apiId,
      brandId: form.brandId ? Number(form.brandId) : undefined,
      name: form.name.trim(),
      shortDescription: form.shortDescription.trim() || undefined,
      description: form.description.trim() || undefined,
      hsnCode: form.hsnCode.trim() || undefined,
      gstRate: form.gstRate,
      returnPolicyDays: Number(form.returnPolicyDays) || 0,
      isCodAllowed: form.isCodAllowed,
      imageNote: form.imageNote.trim() || undefined,
      specs: specs.filter((s) => s.label.trim() && s.value.trim()).map((s) => ({ label: s.label.trim(), value: s.value.trim() })),
      highlights: highlights.map((h) => h.trim()).filter(Boolean),
      attributeValueIds: detailIds,
      variants: rows.map<ProductVariantInput>((r) => ({
        id: r.id,
        sku: r.sku.trim(),
        mrp: num(r.mrp),
        sellingPrice: num(r.sellingPrice),
        weightGrams: num(r.weightGrams),
        isActive: r.isActive,
        optionValueIds: r.optionValueIds,
        stock: num(r.stock),
        lowStockThreshold: r.lowStockThreshold.trim() === '' ? undefined : num(r.lowStockThreshold),
      })),
      rowVersion: product?.rowVersion,
    }
    try {
      if (product) {
        const updated = await api.update(product.id, body)
        hydrate(updated)
        toast.success(
          'Product saved',
          updated.status === 'pending' && product.status === 'live' ? 'Your changes were sent to our team for review.' : updated.name,
        )
      } else {
        const created = await api.create(body)
        hydrate(created)
        skipLoadFor.current = created.id
        toast.success('Draft saved', 'Now add photos, then send it for approval.')
        navigate(`/seller/products/${created.id}`, { replace: true })
      }
    } catch (e) {
      setSaveError(isApiError(e) ? e : errorMessage(e, 'Could not save the product.'))
      if (isApiError(e) && e.status === 409) toast.error('Could not save', e.message)
    } finally {
      setSaving(false)
    }
  }

  const act = async (action: 'submit' | 'pause' | 'resume' | 'withdraw') => {
    if (!product) return
    setActionBusy(action)
    try {
      const updated = await api[action](product.id)
      hydrate(updated)
      toast.success(
        { submit: updated.status === 'live' ? 'Product is live' : 'Sent for approval', pause: 'Product paused', resume: 'Product is live again', withdraw: 'Moved back to draft' }[action],
        updated.name,
      )
    } catch (e) {
      toast.error('Could not update the product', errorMessage(e, 'Please try again.'))
    } finally {
      setActionBusy(null)
    }
  }

  // ---- Render ----
  if (notApproved)
    return (
      <div className="container-page py-8 lg:py-10">
        <SellerNav />
        <NotApprovedPanel />
      </div>
    )
  if (loadError) return <ErrorState message={loadError} onRetry={() => navigate(0)} />
  if (catalogLoading || (productId !== null && !product)) return <PageLoader label="Loading the product…" />

  const status = product?.status
  const official = product?.seller.isOfficialStore ?? false
  const colourOption = product?.options.find((o) => o.inputType === 'colour')
  const fieldError = (f: string) => (saveError && typeof saveError !== 'string' ? saveError.fieldError(f) : undefined)

  return (
    <div className="container-page py-8 lg:py-10">
      <SellerNav />
      <Link to="/seller/products" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> My products
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{product ? product.name : 'Add a product'}</h1>
          {product && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <span className="font-mono">{product.productCode}</span>
              {status && <ProductStatusBadge status={status} />}
              {status === 'live' && (
                <Link to={`/products/${product.slug}`} className="font-semibold text-navy-700 hover:underline">
                  View in store
                </Link>
              )}
            </p>
          )}
        </div>
        {product && (
          <div className="flex flex-wrap gap-2">
            {(status === 'draft' || status === 'rejected') && (
              <ActionButton busy={actionBusy === 'submit'} onClick={() => void act('submit')} primary icon={<Send className="h-4 w-4" />}>
                {official ? 'Publish' : 'Submit for approval'}
              </ActionButton>
            )}
            {status === 'live' && (
              <ActionButton busy={actionBusy === 'pause'} onClick={() => void act('pause')} icon={<Pause className="h-4 w-4" />}>
                Pause
              </ActionButton>
            )}
            {status === 'paused' && product.approvedAt && (
              <ActionButton busy={actionBusy === 'resume'} onClick={() => void act('resume')} icon={<Play className="h-4 w-4" />}>
                Resume
              </ActionButton>
            )}
            {status === 'pending' && (
              <ActionButton busy={actionBusy === 'withdraw'} onClick={() => void act('withdraw')} icon={<Undo2 className="h-4 w-4" />}>
                Withdraw
              </ActionButton>
            )}
          </div>
        )}
      </div>

      {product && <StatusBanner product={product} />}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Basics */}
          <Section title="Basic details">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Category" htmlFor="category" error={fieldError('categoryId')} hint="Choose the most specific category. Options and details depend on it.">
                  <select id="category" className="input" value={form.categorySlug} onChange={(e) => set('categorySlug')(e.target.value)}>
                    <option value="">Choose a category…</option>
                    {leafCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {pathOf(c)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Product name" htmlFor="name" error={fieldError('name')}>
                  <input id="name" className="input" maxLength={200} value={form.name} onChange={(e) => set('name')(e.target.value)} placeholder="e.g. Indigo Hand Block Printed Cotton Kurti" />
                </Field>
              </div>
              <Field label="Brand (optional)" htmlFor="brand" hint="Leave empty for unbranded or handmade products.">
                <select id="brand" className="input" value={form.brandId} onChange={(e) => set('brandId')(e.target.value)}>
                  <option value="">No brand</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Short description" htmlFor="short" hint="One line shown on product cards.">
                <input id="short" className="input" maxLength={300} value={form.shortDescription} onChange={(e) => set('shortDescription')(e.target.value)} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Description" htmlFor="description">
                  <textarea id="description" className="input min-h-32" maxLength={4000} value={form.description} onChange={(e) => set('description')(e.target.value)} />
                </Field>
              </div>
            </div>
          </Section>

          {/* Details (non-variant attributes) */}
          {detailAttrs.length > 0 && (
            <Section title="Product details" subtitle="Shoppers can filter by these.">
              <div className="space-y-4">
                {detailAttrs.map((a) => (
                  <div key={a.id}>
                    <p className="label">
                      {a.name}
                      {a.isRequired && <span className="ml-1 text-red-600">*</span>}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {a.values.map((v) => (
                        <Chip key={v.id} active={detailIds.includes(v.id)} onClick={() => toggleDetail(v.id)} colour={a.inputType === 'colour' ? v.colourHex : undefined}>
                          {v.value}
                        </Chip>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Variants */}
          <Section title="Variants, prices and stock" subtitle={axes.length ? 'Pick the options you sell. A variant is created for each combination.' : 'This category has no variant options, so the product has one variant.'}>
            {!category ? (
              <p className="text-sm text-slate-500">Choose a category first.</p>
            ) : attrsLoading ? (
              <Spinner className="h-5 w-5" />
            ) : (
              <>
                {axes.map((a) => (
                  <div key={a.id} className="mb-4">
                    <p className="label">
                      {a.name}
                      {a.isRequired && <span className="ml-1 text-red-600">*</span>}
                      <span className="ml-2 text-xs font-normal text-slate-500">{(axisSel[a.id] ?? []).length} selected</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {a.values.map((v) => (
                        <Chip key={v.id} active={(axisSel[a.id] ?? []).includes(v.id)} onClick={() => toggleAxisValue(a.id, v.id)} colour={a.inputType === 'colour' ? v.colourHex : undefined}>
                          {v.value}
                        </Chip>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="-mx-6 overflow-x-auto px-6">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        <th className="py-2 pr-2">Variant</th>
                        <th className="py-2 pr-2">SKU</th>
                        <th className="py-2 pr-2">
                          MRP ₹ <ApplyAll onClick={() => applyToAll('mrp')} show={rows.length > 1} />
                        </th>
                        <th className="py-2 pr-2">
                          Price ₹ <ApplyAll onClick={() => applyToAll('sellingPrice')} show={rows.length > 1} />
                        </th>
                        <th className="py-2 pr-2">
                          Weight g <ApplyAll onClick={() => applyToAll('weightGrams')} show={rows.length > 1} />
                        </th>
                        <th className="py-2 pr-2">
                          Stock <ApplyAll onClick={() => applyToAll('stock')} show={rows.length > 1} />
                        </th>
                        <th className="py-2 pr-2">Alert at</th>
                        <th className="py-2">Active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((r) => (
                        <tr key={r.key} className={cn(!r.isActive && 'opacity-50')}>
                          <td className="py-2 pr-2 font-semibold whitespace-nowrap text-navy-900">
                            {r.optionValueIds.length ? r.optionValueIds.map(valueLabel).join(' / ') : 'Standard'}
                            {r.id && <span className="ml-1 text-[10px] font-normal text-slate-400">saved</span>}
                          </td>
                          <td className="py-2 pr-2">
                            <input aria-label="SKU" className="input py-1.5 font-mono text-xs" maxLength={40} value={r.sku} onChange={(e) => setRow(r.key, { sku: e.target.value, skuTouched: true })} />
                          </td>
                          <td className="py-2 pr-2">
                            <NumberInput label="MRP" value={r.mrp} onChange={(v) => setRow(r.key, { mrp: v })} />
                          </td>
                          <td className="py-2 pr-2">
                            <NumberInput label="Selling price" value={r.sellingPrice} onChange={(v) => setRow(r.key, { sellingPrice: v })} invalid={num(r.sellingPrice) > num(r.mrp)} />
                          </td>
                          <td className="py-2 pr-2">
                            <NumberInput label="Weight in grams" value={r.weightGrams} onChange={(v) => setRow(r.key, { weightGrams: v })} step={1} />
                          </td>
                          <td className="py-2 pr-2">
                            <NumberInput label="Stock" value={r.stock} onChange={(v) => setRow(r.key, { stock: v })} step={1} />
                          </td>
                          <td className="py-2 pr-2">
                            <NumberInput label="Low stock alert" value={r.lowStockThreshold} onChange={(v) => setRow(r.key, { lowStockThreshold: v })} step={1} />
                          </td>
                          <td className="py-2 text-center">
                            <input type="checkbox" aria-label="Variant active" className="h-4 w-4 accent-navy-900" checked={r.isActive} onChange={(e) => setRow(r.key, { isActive: e.target.checked })} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-slate-500">Prices include GST. Stock here sets the units on hand. Later you can change prices and stock quickly on the Inventory page without a review.</p>
              </>
            )}
          </Section>

          {/* Specs and highlights */}
          <Section title="Specifications" subtitle="Shown in the product's specification table.">
            <div className="space-y-2">
              {specs.map((s, i) => (
                <div key={i} className="flex gap-2">
                  <input aria-label="Specification name" className="input w-1/3" maxLength={60} placeholder="e.g. Fabric" value={s.label} onChange={(e) => setSpecs((l) => l.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                  <input aria-label="Specification value" className="input flex-1" maxLength={300} placeholder="e.g. 100% cotton" value={s.value} onChange={(e) => setSpecs((l) => l.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                  <button type="button" className="btn btn-outline px-3" onClick={() => setSpecs((l) => l.filter((_, j) => j !== i))} aria-label="Remove specification">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {specs.length < 40 && (
                <button type="button" className="btn btn-outline px-3 py-2" onClick={() => setSpecs((l) => [...l, { label: '', value: '' }])}>
                  <Plus className="h-4 w-4" aria-hidden /> Add specification
                </button>
              )}
            </div>
          </Section>

          <Section title="Highlights" subtitle="Up to 10 short bullet points shown near the price.">
            <div className="space-y-2">
              {highlights.map((h, i) => (
                <div key={i} className="flex gap-2">
                  <input aria-label={`Highlight ${i + 1}`} className="input flex-1" maxLength={200} value={h} onChange={(e) => setHighlights((l) => l.map((x, j) => (j === i ? e.target.value : x)))} />
                  <button type="button" className="btn btn-outline px-3" onClick={() => setHighlights((l) => l.filter((_, j) => j !== i))} aria-label="Remove highlight">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {highlights.length < 10 && (
                <button type="button" className="btn btn-outline px-3 py-2" onClick={() => setHighlights((l) => [...l, ''])}>
                  <Plus className="h-4 w-4" aria-hidden /> Add highlight
                </button>
              )}
            </div>
          </Section>
        </div>

        {/* Side column */}
        <div className="space-y-6">
          <Section title="Tax and policies">
            <div className="space-y-4">
              <Field label="HSN code" htmlFor="hsn" error={fieldError('hsnCode')} hint="4, 6 or 8 digits.">
                <input id="hsn" className="input" inputMode="numeric" maxLength={8} value={form.hsnCode} onChange={(e) => set('hsnCode')(e.target.value.replace(/\D/g, ''))} />
              </Field>
              <Field label="GST rate" htmlFor="gst">
                <select id="gst" className="input" value={form.gstRate} onChange={(e) => set('gstRate')(Number(e.target.value))}>
                  {GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Return window (days)" htmlFor="returns" hint="0 means no returns. At most 30.">
                <input id="returns" type="number" min={0} max={30} className="input" value={form.returnPolicyDays} onChange={(e) => set('returnPolicyDays')(e.target.value)} />
              </Field>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" className="h-4 w-4 accent-navy-900" checked={form.isCodAllowed} onChange={(e) => set('isCodAllowed')(e.target.checked)} />
                Allow cash on delivery
              </label>
            </div>
          </Section>

          {product ? (
            <PhotosSection product={product} colourOption={colourOption} onChanged={hydrate} />
          ) : (
            <Section title="Photos">
              <p className="text-sm text-slate-500">Save the product first, then add photos here.</p>
            </Section>
          )}

          {product?.history && product.history.length > 0 && (
            <Section title="History">
              <ol className="space-y-3 text-sm">
                {product.history.map((h, i) => (
                  <li key={i} className="border-l-2 border-slate-200 pl-3">
                    <p className="font-semibold text-navy-900">{PRODUCT_STATUS_LABELS[h.toStatus]}</p>
                    {h.reason && <p className="text-slate-600">{h.reason}</p>}
                    <p className="text-xs text-slate-400">{formatDateTime(h.at)}</p>
                  </li>
                ))}
              </ol>
            </Section>
          )}
        </div>
      </div>

      {/* Save bar */}
      <div className="sticky bottom-0 z-10 mt-8 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        {saveError && (
          <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {typeof saveError === 'string' ? saveError : saveError.message}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-start gap-2 text-xs text-slate-500">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {status === 'live' && !official
              ? 'Saving changes to a live product sends it back to our team for review. To change only prices or stock, use the Inventory page.'
              : official
                ? 'Official store products are published without review.'
                : 'Products are saved as drafts until you send them for approval.'}
          </p>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving}>
            {saving ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" aria-hidden />}
            {product ? 'Save changes' : 'Save draft'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------- pieces */

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="card p-6">
      <h2 className="text-lg font-bold">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Chip({ active, onClick, colour, children }: { active: boolean; onClick: () => void; colour?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition', active ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-navy-400')}
    >
      {colour && <span className="h-3.5 w-3.5 rounded-full border border-slate-300" style={{ backgroundColor: colour }} aria-hidden />}
      {children}
    </button>
  )
}

function NumberInput({ label, value, onChange, step = 0.01, invalid = false }: { label: string; value: string; onChange: (v: string) => void; step?: number; invalid?: boolean }) {
  return (
    <input
      aria-label={label}
      type="number"
      min={0}
      step={step}
      className={cn('input w-24 py-1.5', invalid && 'border-red-400 ring-1 ring-red-200')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

function ApplyAll({ onClick, show }: { onClick: () => void; show: boolean }) {
  if (!show) return null
  return (
    <button type="button" onClick={onClick} className="ml-1 text-[10px] font-semibold text-navy-600 normal-case hover:underline" title="Copy the first row's value to every row">
      all
    </button>
  )
}

function ActionButton({ busy, onClick, primary, icon, children }: { busy: boolean; onClick: () => void; primary?: boolean; icon: ReactNode; children: ReactNode }) {
  return (
    <button type="button" className={cn('btn', primary ? 'btn-primary' : 'btn-outline')} onClick={onClick} disabled={busy}>
      {busy ? <Spinner className="h-4 w-4" /> : icon}
      {children}
    </button>
  )
}

function StatusBanner({ product }: { product: ProductDetail }) {
  const text: Record<string, { cls: string; body: ReactNode } | undefined> = {
    draft: { cls: 'border-slate-200 bg-slate-50 text-slate-700', body: 'This product is a draft. Add at least one photo, then submit it for approval.' },
    pending: { cls: 'border-amber-200 bg-amber-50 text-amber-800', body: 'Waiting for approval by the VIENTO team. You can withdraw it to make changes.' },
    live: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', body: 'This product is live in the store.' },
    rejected: {
      cls: 'border-red-200 bg-red-50 text-red-700',
      body: (
        <>
          Not approved{product.reviewNote ? <>: <strong>{product.reviewNote}</strong></> : '.'} Make the changes, save, and submit it again.
        </>
      ),
    },
    disabled: {
      cls: 'border-red-200 bg-red-50 text-red-700',
      body: (
        <>
          Taken off the store by the VIENTO team{product.reviewNote ? <>: <strong>{product.reviewNote}</strong></> : '.'} Contact seller support to have it reinstated.
        </>
      ),
    },
    paused: { cls: 'border-sky-200 bg-sky-50 text-sky-800', body: 'Paused: hidden from the store until you resume it.' },
  }
  const t = product.status ? text[product.status] : undefined
  if (!t) return null
  return (
    <div className={cn('mt-4 rounded-xl border px-4 py-3 text-sm', t.cls)} role="status">
      {t.body}
    </div>
  )
}

function PhotosSection({
  product,
  colourOption,
  onChanged,
}: {
  product: ProductDetail
  colourOption?: ProductDetail['options'][number]
  onChanged: (p: ProductDetail) => void
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [colour, setColour] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const images = product.images

  const run = async (work: () => Promise<ProductDetail>, done?: string) => {
    setBusy(true)
    try {
      onChanged(await work())
      if (done) toast.success(done)
    } catch (e) {
      toast.error('Could not update photos', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const upload = async (files: FileList | null) => {
    const file = files?.[0]
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) return toast.error('Unsupported file', 'Upload a JPG, PNG or WebP photo.')
    if (file.size > MAX_IMAGE_BYTES) return toast.error('Photo too large', 'The limit is 5 MB.')
    await run(() => api.addImage(product.id, file, colour ? Number(colour) : undefined), 'Photo added')
  }

  const move = (index: number, delta: number) => {
    const order = images.map((i) => i.id)
    const target = index + delta
    if (target < 0 || target >= order.length) return
    ;[order[index], order[target]] = [order[target]!, order[index]!]
    void run(() => api.reorderImages(product.id, order))
  }

  return (
    <Section title="Photos" subtitle="Up to 10. The first photo is the main one.">
      <div className="grid grid-cols-3 gap-2">
        {images.map((img, i) => (
          <div key={img.id} className="group relative overflow-hidden rounded-lg border border-slate-200">
            <ProductImage src={img.url} alt={img.altText ?? product.name} className="aspect-square w-full" />
            {i === 0 && (
              <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded bg-navy-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                <Star className="h-3 w-3" aria-hidden /> Main
              </span>
            )}
            {img.attributeValueId && colourOption && (
              <span className="absolute right-1 bottom-1 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-navy-900">
                {colourOption.values.find((v) => v.id === img.attributeValueId)?.value}
              </span>
            )}
            <div className="absolute inset-x-0 top-0 flex justify-end gap-1 p-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
              <IconBtn label="Move left" disabled={busy || i === 0} onClick={() => move(i, -1)}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </IconBtn>
              <IconBtn label="Move right" disabled={busy || i === images.length - 1} onClick={() => move(i, 1)}>
                <ChevronRight className="h-3.5 w-3.5" />
              </IconBtn>
              <IconBtn label="Delete photo" disabled={busy} onClick={() => void run(() => api.deleteImage(product.id, img.id), 'Photo removed')} danger>
                <Trash2 className="h-3.5 w-3.5" />
              </IconBtn>
            </div>
          </div>
        ))}
      </div>
      {images.length < 10 && (
        <div className="mt-4 space-y-2">
          {colourOption && (
            <Field label="This photo shows (optional)" htmlFor="photo-colour">
              <select id="photo-colour" className="input" value={colour} onChange={(e) => setColour(e.target.value)}>
                <option value="">All colours</option>
                {colourOption.values.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.value}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="photo-file" onChange={(e) => void upload(e.target.files)} />
          <label htmlFor="photo-file" className={cn('btn btn-outline w-full cursor-pointer', busy && 'pointer-events-none opacity-60')}>
            {busy ? <Spinner className="h-4 w-4" /> : <ImagePlus className="h-4 w-4" aria-hidden />} Add photo
          </label>
          <p className="text-xs text-slate-500">JPG, PNG or WebP, up to 5 MB.{product.status === 'live' && !product.seller.isOfficialStore ? ' A new photo on a live product sends it back for review.' : ''}</p>
        </div>
      )}
    </Section>
  )
}

function IconBtn({ label, disabled, onClick, danger, children }: { label: string; disabled?: boolean; onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn('flex h-6 w-6 items-center justify-center rounded bg-white/95 shadow disabled:opacity-40', danger ? 'text-red-600' : 'text-navy-900')}
    >
      {children}
    </button>
  )
}
