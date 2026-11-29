import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Search, SlidersHorizontal, Tag } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { EmptyState, ErrorState, Field, Modal, PageLoader, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { cn, slugify } from '@/lib/format'
import { adminCatalogService as api, type AttributeInput, type AttributeValueInput } from '@/services/catalogService'
import type { Attribute, AttributeValue, Brand } from '@/types/catalog'
import { apiMessage } from './ProductsAdminPage'

/* ======================================================================
   /admin/attributes: attributes with their values, and brands (API, needs catalog.manage)
   ====================================================================== */

const PERMISSION = 'catalog.manage'

export default function AttributesAdminPage() {
  const [tab, setTab] = useState<'attributes' | 'brands'>('attributes')
  return (
    <>
      <AdminPageHeader
        title="Attributes & Brands"
        description="Attributes are the options sellers pick (colour, size, material) and the filters shoppers use. Link them to categories on the Categories page."
      />
      <div className="mb-4 flex gap-1" role="tablist">
        {(['attributes', 'brands'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn('rounded-lg px-4 py-2 text-sm font-semibold transition', tab === t ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
          >
            {t === 'attributes' ? 'Attributes' : 'Brands'}
          </button>
        ))}
      </div>
      {tab === 'attributes' ? <AttributesSection /> : <BrandsSection />}
    </>
  )
}

/* ---------------------------------------------------------------------- attributes */

function AttributesSection() {
  const [attributes, setAttributes] = useState<Attribute[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Attribute | 'new' | null>(null)
  const [valueEdit, setValueEdit] = useState<{ attribute: Attribute; value?: AttributeValue } | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setAttributes(await api.attributes())
    } catch (e) {
      setError(apiMessage(e, 'Could not load attributes.', PERMISSION))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const replace = (a: Attribute) => setAttributes((list) => (list ? (list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : [...list, a]) : [a]))

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!attributes) return <PageLoader label="Loading attributes…" />

  return (
    <>
      <div className="mb-4 flex justify-end">
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          <Plus className="h-4 w-4" aria-hidden /> Add attribute
        </button>
      </div>
      {attributes.length === 0 ? (
        <div className="card">
          <EmptyState icon={<SlidersHorizontal className="h-8 w-8" />} title="No attributes yet" description="Add colour, size and other options sellers can use." />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {attributes.map((a) => (
            <section key={a.id} className={cn('card p-5', !a.isActive && 'opacity-60')}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    {a.name} <span className="font-mono text-xs font-normal text-slate-400">{a.code}</span>
                  </h2>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className={cn('rounded px-1.5 py-0.5', a.isVariantAxis ? 'bg-navy-50 text-navy-700' : 'bg-slate-100 text-slate-600')}>{a.isVariantAxis ? 'Variant option' : 'Product detail'}</span>
                    {a.isFilterable && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">Store filter</span>}
                    {a.inputType === 'colour' && <span className="rounded bg-pink-50 px-1.5 py-0.5 text-pink-700">Colour swatches</span>}
                    {!a.isActive && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-600">Retired</span>}
                    <span className="rounded bg-slate-50 px-1.5 py-0.5 font-normal text-slate-500">{a.categoryCount ?? 0} categories</span>
                  </div>
                </div>
                <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" onClick={() => setEditing(a)} aria-label={`Edit ${a.name}`}>
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {a.values.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setValueEdit({ attribute: a, value: v })}
                    className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition hover:border-navy-400', v.isActive ? 'border-slate-200 text-navy-900' : 'border-dashed border-slate-300 text-slate-400 line-through')}
                    aria-label={`Edit value ${v.value}`}
                  >
                    {v.colourHex && <span className="h-3.5 w-3.5 rounded-full ring-1 ring-slate-300" style={{ backgroundColor: v.colourHex }} aria-hidden />}
                    {v.value}
                  </button>
                ))}
                <button type="button" onClick={() => setValueEdit({ attribute: a })} className="inline-flex items-center gap-1 rounded-full border border-dashed border-navy-300 px-3 py-1 text-sm font-semibold text-navy-700 hover:bg-navy-50">
                  <Plus className="h-3.5 w-3.5" aria-hidden /> Value
                </button>
              </div>
            </section>
          ))}
        </div>
      )}

      {editing && <AttributeFormModal attribute={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={replace} />}
      {valueEdit && <ValueFormModal attribute={valueEdit.attribute} value={valueEdit.value} onClose={() => setValueEdit(null)} onSaved={replace} />}
    </>
  )
}

function AttributeFormModal({ attribute, onClose, onSaved }: { attribute?: Attribute; onClose: () => void; onSaved: (a: Attribute) => void }) {
  const toast = useToast()
  const [v, setV] = useState<AttributeInput>(() => ({
    code: attribute?.code ?? '',
    name: attribute?.name ?? '',
    inputType: attribute?.inputType ?? 'text',
    isVariantAxis: attribute?.isVariantAxis ?? false,
    isFilterable: attribute?.isFilterable ?? true,
    sortOrder: attribute?.sortOrder ?? 0,
    isActive: attribute?.isActive ?? true,
    rowVersion: attribute?.rowVersion,
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof AttributeInput>(k: K) => (value: AttributeInput[K]) => setV((x) => ({ ...x, [k]: value }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (v.name.trim().length < 2) {
      setError('Enter a name of at least 2 characters.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const body = { ...v, name: v.name.trim(), code: v.code?.trim() ? slugify(v.code) : undefined }
      const saved = attribute ? await api.updateAttribute(attribute.id, body) : await api.createAttribute(body)
      onSaved(saved)
      toast.success(attribute ? 'Attribute updated' : 'Attribute added', saved.name)
      onClose()
    } catch (err) {
      setError(apiMessage(err, 'Could not save the attribute.', PERMISSION))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={attribute ? `Edit ${attribute.name}` : 'New attribute'}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="attribute-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </>
      }
    >
      <form id="attribute-form" onSubmit={save} className="space-y-4" noValidate>
        <Field label="Name" htmlFor="attr-name">
          <input id="attr-name" className="input" maxLength={60} value={v.name} onChange={(e) => set('name')(e.target.value)} data-autofocus />
        </Field>
        <Field label="Code" htmlFor="attr-code" hint="Stable key used by the system. Generated from the name when empty.">
          <input id="attr-code" className="input font-mono" maxLength={40} value={v.code ?? ''} onChange={(e) => set('code')(e.target.value)} />
        </Field>
        <Field label="Shown as" htmlFor="attr-type">
          <select id="attr-type" className="input" value={v.inputType} onChange={(e) => set('inputType')(e.target.value as AttributeInput['inputType'])}>
            <option value="text">Text chips (S, M, L / Cotton)</option>
            <option value="colour">Colour swatches</option>
          </select>
        </Field>
        <Field label="Display order" htmlFor="attr-sort">
          <input id="attr-sort" type="number" className="input" value={v.sortOrder} onChange={(e) => set('sortOrder')(Number(e.target.value) || 0)} />
        </Field>
        <div className="space-y-2 text-sm text-navy-900">
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-navy-900" checked={v.isVariantAxis} onChange={(e) => set('isVariantAxis')(e.target.checked)} />
            <span>
              <span className="font-medium">Used for variants</span>
              <span className="block text-xs text-slate-500">Each variant has its own value (colour, size). Cannot change once products use it.</span>
            </span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-navy-900" checked={v.isFilterable} onChange={(e) => set('isFilterable')(e.target.checked)} />
            <span className="font-medium">Show as a filter on the store</span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-navy-900" checked={v.isActive} onChange={(e) => set('isActive')(e.target.checked)} />
            <span className="font-medium">Active</span>
          </label>
        </div>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}

function ValueFormModal({ attribute, value, onClose, onSaved }: { attribute: Attribute; value?: AttributeValue; onClose: () => void; onSaved: (a: Attribute) => void }) {
  const toast = useToast()
  const isColour = attribute.inputType === 'colour'
  const [v, setV] = useState<AttributeValueInput>(() => ({
    value: value?.value ?? '',
    slug: value?.slug ?? '',
    colourHex: value?.colourHex ?? (isColour ? '#000000' : undefined),
    sortOrder: value?.sortOrder ?? (attribute.values.length ? Math.max(...attribute.values.map((x) => x.sortOrder)) + 1 : 1),
    isActive: value?.isActive ?? true,
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof AttributeValueInput>(k: K) => (x: AttributeValueInput[K]) => setV((s) => ({ ...s, [k]: x }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!v.value.trim()) {
      setError('Enter a value.')
      return
    }
    if (isColour && !/^#[0-9a-fA-F]{6}$/.test(v.colourHex ?? '')) {
      setError('Enter the colour as #RRGGBB.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const body: AttributeValueInput = { ...v, value: v.value.trim(), slug: v.slug?.trim() ? slugify(v.slug) : undefined, colourHex: isColour ? v.colourHex : undefined }
      const saved = value ? await api.updateValue(attribute.id, value.id, body) : await api.createValue(attribute.id, body)
      onSaved(saved)
      toast.success(value ? 'Value updated' : 'Value added', `${attribute.name}: ${body.value}`)
      onClose()
    } catch (err) {
      setError(apiMessage(err, 'Could not save the value.', PERMISSION))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={value ? `Edit ${attribute.name}: ${value.value}` : `New ${attribute.name} value`}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="value-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </>
      }
    >
      <form id="value-form" onSubmit={save} className="space-y-4" noValidate>
        <Field label="Value" htmlFor="val-value">
          <input id="val-value" className="input" maxLength={60} value={v.value} onChange={(e) => set('value')(e.target.value)} data-autofocus />
        </Field>
        <Field label="Link (slug)" htmlFor="val-slug" hint="Used in filter links. Generated from the value when empty.">
          <input id="val-slug" className="input font-mono" maxLength={60} value={v.slug ?? ''} onChange={(e) => set('slug')(e.target.value)} />
        </Field>
        {isColour && (
          <Field label="Colour" htmlFor="val-hex">
            <div className="flex items-center gap-2">
              <input type="color" aria-label="Pick colour" className="h-10 w-14 cursor-pointer rounded border border-slate-200" value={v.colourHex ?? '#000000'} onChange={(e) => set('colourHex')(e.target.value)} />
              <input id="val-hex" className="input font-mono" maxLength={7} value={v.colourHex ?? ''} onChange={(e) => set('colourHex')(e.target.value)} />
            </div>
          </Field>
        )}
        <Field label="Display order" htmlFor="val-sort">
          <input id="val-sort" type="number" className="input" value={v.sortOrder} onChange={(e) => set('sortOrder')(Number(e.target.value) || 0)} />
        </Field>
        <label className="flex items-start gap-2 text-sm text-navy-900">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-navy-900" checked={v.isActive} onChange={(e) => set('isActive')(e.target.checked)} />
          <span>
            <span className="font-medium">Active</span>
            <span className="block text-xs text-slate-500">Retired values stay on existing products but cannot be picked for new ones.</span>
          </span>
        </label>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}

/* ---------------------------------------------------------------------- brands */

function BrandsSection() {
  const [brands, setBrands] = useState<Brand[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Brand | 'new' | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setBrands(await api.brands())
    } catch (e) {
      setError(apiMessage(e, 'Could not load brands.', PERMISSION))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!brands) return <PageLoader label="Loading brands…" />

  const term = query.trim().toLowerCase()
  const shown = term ? brands.filter((b) => b.name.toLowerCase().includes(term)) : brands

  return (
    <>
      <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <label htmlFor="brand-search" className="sr-only">
            Search brands
          </label>
          <input id="brand-search" type="search" className="input pl-9" placeholder="Search brands" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          <Plus className="h-4 w-4" aria-hidden /> Add brand
        </button>
      </div>

      <div className="card overflow-hidden">
        {shown.length === 0 ? (
          <EmptyState icon={<Tag className="h-8 w-8" />} title="No brands" description={term ? 'No brand matches your search.' : 'Add the brands sellers can choose. Products can also have no brand.'} />
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Brand</th>
                <th className="px-5 py-3 font-medium">Link</th>
                <th className="px-5 py-3 text-right font-medium">Products</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((b) => (
                <tr key={b.id} className={cn('hover:bg-slate-50/70', !b.isActive && 'text-slate-400')}>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      {b.logoUrl ? <img src={b.logoUrl} alt="" className="h-8 w-8 rounded object-contain" /> : <span className="flex h-8 w-8 items-center justify-center rounded bg-slate-100 text-xs font-bold text-slate-500">{b.name.slice(0, 2).toUpperCase()}</span>}
                      <span className="font-semibold text-navy-900">{b.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-500">{b.slug}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{b.productCount ?? 0}</td>
                  <td className="px-5 py-3">
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1', b.isActive ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-300')}>{b.isActive ? 'Active' : 'Inactive'}</span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" onClick={() => setEditing(b)} aria-label={`Edit ${b.name}`}>
                      <Pencil className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <BrandFormModal
          brand={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => setBrands((list) => (list ? (list.some((x) => x.id === saved.id) ? list.map((x) => (x.id === saved.id ? saved : x)) : [...list, saved].sort((a, b) => a.name.localeCompare(b.name))) : [saved]))}
        />
      )}
    </>
  )
}

function BrandFormModal({ brand, onClose, onSaved }: { brand?: Brand; onClose: () => void; onSaved: (b: Brand) => void }) {
  const toast = useToast()
  const [v, setV] = useState({ name: brand?.name ?? '', slug: brand?.slug ?? '', logoUrl: brand?.logoUrl ?? '', isActive: brand?.isActive ?? true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (v.name.trim().length < 2) {
      setError('Enter a brand name of at least 2 characters.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const body = { name: v.name.trim(), slug: v.slug.trim() ? slugify(v.slug) : undefined, logoUrl: v.logoUrl.trim() || undefined, isActive: v.isActive }
      const saved = brand ? await api.updateBrand(brand.id, { ...body, rowVersion: brand.rowVersion }) : await api.createBrand(body)
      onSaved(saved)
      toast.success(brand ? 'Brand updated' : 'Brand added', saved.name)
      onClose()
    } catch (err) {
      setError(apiMessage(err, 'Could not save the brand.', PERMISSION))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={brand ? `Edit ${brand.name}` : 'New brand'}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="brand-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </>
      }
    >
      <form id="brand-form" onSubmit={save} className="space-y-4" noValidate>
        <Field label="Name" htmlFor="brand-name">
          <input id="brand-name" className="input" maxLength={100} value={v.name} onChange={(e) => setV((x) => ({ ...x, name: e.target.value }))} data-autofocus />
        </Field>
        <Field label="Link (slug)" htmlFor="brand-slug" hint="Generated from the name when empty.">
          <input id="brand-slug" className="input font-mono" maxLength={120} value={v.slug} onChange={(e) => setV((x) => ({ ...x, slug: e.target.value }))} />
        </Field>
        <Field label="Logo URL" htmlFor="brand-logo" hint="Optional.">
          <input id="brand-logo" className="input" maxLength={500} value={v.logoUrl} onChange={(e) => setV((x) => ({ ...x, logoUrl: e.target.value }))} />
        </Field>
        <label className="flex items-center gap-2 text-sm font-medium text-navy-900">
          <input type="checkbox" className="h-4 w-4 accent-navy-900" checked={v.isActive} onChange={(e) => setV((x) => ({ ...x, isActive: e.target.checked }))} />
          Active (sellers can choose it)
        </label>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}
