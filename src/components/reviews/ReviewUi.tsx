import { useCallback, useEffect, useId, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BadgeCheck, Camera, MessageCircleQuestion, Star, ThumbsUp, Trash2, X } from 'lucide-react'
import { ErrorState, Field, Modal, ProductImage, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { errorMessage } from '@/components/seller/SellerNav'
import { myReviewService, productReviewService } from '@/services/reviewService'
import { hasRole, useSession } from '@/lib/tokenStore'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDate } from '@/lib/format'
import {
  REVIEW_STATUS_LABELS,
  type PublicReview,
  type Question,
  type Review,
  type ReviewImage,
  type ReviewSort,
  type ReviewStatus,
  type ReviewSummary,
} from '@/types/reviews'

/* ------------------------------------------------------------------ Stars */

/** Read-only stars (supports halves by rounding to the nearest half). */
export function StarRating({ value, size = 'sm', className }: { value: number; size?: 'xs' | 'sm' | 'md'; className?: string }) {
  const px = size === 'xs' ? 'h-3 w-3' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'
  const rounded = Math.round(value * 2) / 2
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-gold-400', className)} role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => {
        const fill = rounded >= i + 1 ? 'full' : rounded >= i + 0.5 ? 'half' : 'empty'
        return (
          <span key={i} className={cn('relative inline-block', px)} aria-hidden>
            <Star className={cn(px, 'text-slate-300')} />
            {fill !== 'empty' && (
              <span className={cn('absolute inset-0 overflow-hidden', fill === 'half' && 'w-1/2')}>
                <Star className={cn(px, 'fill-current text-gold-400')} />
              </span>
            )}
          </span>
        )
      })}
    </span>
  )
}

const STAR_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']

/** 1-5 star picker (radio group, keyboard friendly). */
export function StarInput({ value, onChange, label = 'Your rating' }: { value: number; onChange: (v: number) => void; label?: string }) {
  const [hover, setHover] = useState(0)
  const name = useId()
  const shown = hover || value
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-navy-900">{label}</legend>
      <div className="mt-1 flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer" onMouseEnter={() => setHover(n)}>
            <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" />
            <Star className={cn('h-8 w-8 transition', n <= shown ? 'fill-gold-400 text-gold-400' : 'text-slate-300')} aria-hidden />
            <span className="sr-only">
              {n} star{n === 1 ? '' : 's'} ({STAR_WORDS[n]})
            </span>
          </label>
        ))}
        <span className="ml-2 text-sm text-slate-500">{shown ? STAR_WORDS[shown] : 'Tap to rate'}</span>
      </div>
    </fieldset>
  )
}

const STATUS_STYLES: Record<ReviewStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  published: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  rejected: 'bg-red-50 text-red-700 ring-red-600/20',
  hidden: 'bg-slate-100 text-slate-700 ring-slate-400/30',
}

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', STATUS_STYLES[status])}>
      {REVIEW_STATUS_LABELS[status]}
    </span>
  )
}

/** Photo strip that opens a photo in a lightbox. */
export function ReviewPhotos({ images }: { images: ReviewImage[] }) {
  const [open, setOpen] = useState<string | null>(null)
  if (images.length === 0) return null
  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        {images.map((img) => (
          <button key={img.id} type="button" onClick={() => setOpen(img.url)} className="overflow-hidden rounded-lg ring-1 ring-slate-200" aria-label="View photo">
            <img src={img.url} alt="" loading="lazy" className="h-16 w-16 object-cover" />
          </button>
        ))}
      </div>
      <Modal open={open !== null} onClose={() => setOpen(null)} title="Customer photo" size="lg">
        {open && <img src={open} alt="Customer photo" className="mx-auto max-h-[70vh] rounded-lg" />}
      </Modal>
    </>
  )
}

/* ------------------------------------------------------------------ Product page: reviews */

const SORTS: Array<{ value: ReviewSort; label: string }> = [
  { value: 'recent', label: 'Most recent' },
  { value: 'helpful', label: 'Most helpful' },
  { value: 'rating_high', label: 'Highest rating' },
  { value: 'rating_low', label: 'Lowest rating' },
]

export function ProductReviewsSection({ productId, productName }: { productId: number; productName: string }) {
  const session = useSession()
  const toast = useToast()
  const location = useLocation()
  const signedIn = !!session.user
  const [summary, setSummary] = useState<ReviewSummary | null>(null)
  const [page, setPage] = useState<PagedResult<PublicReview> | null>(null)
  const [items, setItems] = useState<PublicReview[]>([])
  const [sort, setSort] = useState<ReviewSort>('recent')
  const [rating, setRating] = useState<number>()
  const [withPhotos, setWithPhotos] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    productReviewService.summary(productId).then(setSummary, () => setSummary(null))
  }, [productId])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await productReviewService.list(productId, { sortBy: sort, rating, withPhotos: withPhotos || undefined, pageNumber, pageSize: 5 })
      setPage(result)
      setItems((prev) => (pageNumber === 1 ? result.items : [...prev, ...result.items]))
    } catch (e) {
      setError(errorMessage(e, 'Could not load reviews.'))
    } finally {
      setLoading(false)
    }
  }, [productId, sort, rating, withPhotos, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  const filter = (next: { sort?: ReviewSort; rating?: number | null; withPhotos?: boolean }) => {
    if (next.sort !== undefined) setSort(next.sort)
    if (next.rating !== undefined) setRating(next.rating ?? undefined)
    if (next.withPhotos !== undefined) setWithPhotos(next.withPhotos)
    setPageNumber(1)
  }

  const vote = async (r: PublicReview) => {
    if (!signedIn) {
      toast.info('Sign in to vote', 'Sign in to mark reviews as helpful.')
      return
    }
    try {
      const v = await productReviewService.vote(r.id, !r.votedByMe)
      setItems((list) => list.map((x) => (x.id === r.id ? { ...x, helpfulCount: v.helpfulCount, votedByMe: v.votedByMe } : x)))
    } catch (e) {
      toast.error('Could not save your vote', errorMessage(e, ''))
    }
  }

  const total = summary?.ratingCount ?? 0
  return (
    <section id="reviews" className="mt-16 scroll-mt-24" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading" className="text-2xl font-extrabold">
        Ratings &amp; reviews
      </h2>
      <div className="mt-6 grid gap-8 lg:grid-cols-[300px_1fr]">
        <div>
          {summary && total > 0 ? (
            <div className="card p-6">
              <p className="font-display text-5xl font-extrabold text-navy-900">{summary.avgRating.toFixed(1)}</p>
              <StarRating value={summary.avgRating} size="md" className="mt-2" />
              <p className="mt-1 text-sm text-slate-500">
                {total} verified review{total === 1 ? '' : 's'}
              </p>
              <ul className="mt-5 space-y-1.5">
                {summary.distribution.map((d) => (
                  <li key={d.stars}>
                    <button
                      type="button"
                      onClick={() => filter({ rating: rating === d.stars ? null : d.stars })}
                      aria-pressed={rating === d.stars}
                      className={cn('flex w-full items-center gap-2 rounded px-1 text-xs hover:bg-slate-50', rating === d.stars && 'bg-slate-100')}
                    >
                      <span className="w-6 text-right font-semibold text-slate-600">{d.stars}★</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <span className="block h-full rounded-full bg-gold-400" style={{ width: `${total ? (d.count / total) * 100 : 0}%` }} />
                      </span>
                      <span className="w-8 text-right text-slate-500">{d.count}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="card p-6 text-sm text-slate-600">
              <p className="font-semibold text-navy-900">No reviews yet</p>
              <p className="mt-1">Bought {productName}? Share what you think once it is delivered.</p>
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Only customers who received this product can review it.{' '}
            {signedIn ? (
              <Link to="/account/reviews" className="font-semibold text-navy-700 underline">
                Write a review
              </Link>
            ) : (
              <Link to="/login" state={{ from: location.pathname }} className="font-semibold text-navy-700 underline">
                Sign in to review
              </Link>
            )}
          </p>
        </div>

        <div>
          {total > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="review-sort">
                Sort reviews
              </label>
              <select id="review-sort" className="input w-auto py-1.5 text-sm" value={sort} onChange={(e) => filter({ sort: e.target.value as ReviewSort })}>
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              {summary && summary.withPhotosCount > 0 && (
                <button
                  type="button"
                  aria-pressed={withPhotos}
                  onClick={() => filter({ withPhotos: !withPhotos })}
                  className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1', withPhotos ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200')}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden /> With photos ({summary.withPhotosCount})
                </button>
              )}
              {rating && (
                <button type="button" onClick={() => filter({ rating: null })} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
                  {rating}★ only <X className="h-3 w-3" aria-hidden />
                  <span className="sr-only">Clear star filter</span>
                </button>
              )}
            </div>
          )}
          {error && <ErrorState message={error} onRetry={load} />}
          {!error && items.length === 0 && !loading && total > 0 && <p className="text-sm text-slate-500">No reviews match these filters.</p>}
          <ul className="divide-y divide-slate-100">
            {items.map((r) => (
              <li key={r.id} className="py-5 first:pt-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StarRating value={r.rating} />
                  {r.title && <h3 className="font-bold text-navy-900">{r.title}</h3>}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {r.reviewerName}
                  {r.isVerifiedPurchase && (
                    <span className="ml-2 inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Verified purchase
                    </span>
                  )}
                  {r.variantText && ` · ${r.variantText}`}
                  {r.publishedAt && ` · ${formatDate(r.publishedAt)}`}
                  {r.isEdited && ' · edited'}
                </p>
                {r.body && <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-slate-700">{r.body}</p>}
                <ReviewPhotos images={r.images} />
                {!r.isMine && (
                  <button
                    type="button"
                    onClick={() => void vote(r)}
                    aria-pressed={r.votedByMe}
                    className={cn('mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1', r.votedByMe ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/30' : 'text-slate-600 ring-slate-200 hover:bg-slate-50')}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" aria-hidden /> Helpful{r.helpfulCount > 0 && ` (${r.helpfulCount})`}
                  </button>
                )}
                {r.isMine && <p className="mt-3 text-xs font-semibold text-slate-500">Your review</p>}
              </li>
            ))}
          </ul>
          {loading && (
            <div className="py-4">
              <Spinner className="mx-auto h-5 w-5" />
            </div>
          )}
          {page?.hasNextPage && !loading && (
            <button type="button" className="btn btn-outline btn-sm mt-2" onClick={() => setPageNumber((n) => n + 1)}>
              Show more reviews
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Product page: questions */

export function ProductQuestionsSection({ productId }: { productId: number }) {
  const session = useSession()
  const toast = useToast()
  const location = useLocation()
  const isCustomer = hasRole(session.user, 'Customer')
  const [items, setItems] = useState<Question[]>([])
  const [page, setPage] = useState<PagedResult<Question> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const result = await productReviewService.questions(productId, pageNumber, 5)
      setPage(result)
      setItems((prev) => (pageNumber === 1 ? result.items : [...prev, ...result.items]))
    } catch (e) {
      setError(errorMessage(e, 'Could not load questions.'))
    }
  }, [productId, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 10) {
      toast.error('Question too short', 'Write your question in at least 10 characters.')
      return
    }
    setBusy(true)
    try {
      const q = await productReviewService.ask(productId, text.trim())
      setItems((list) => [q, ...list])
      setText('')
      setAsking(false)
      toast.success('Question posted', 'The seller has been told. You will get a message when it is answered.')
    } catch (err) {
      toast.error('Could not post your question', errorMessage(err, ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="questions" className="mt-12 scroll-mt-24" aria-labelledby="questions-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="questions-heading" className="text-2xl font-extrabold">
          Questions &amp; answers
        </h2>
        {isCustomer ? (
          !asking && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setAsking(true)}>
              <MessageCircleQuestion className="h-4 w-4" aria-hidden /> Ask a question
            </button>
          )
        ) : (
          <Link to="/login" state={{ from: location.pathname }} className="btn btn-outline btn-sm">
            Sign in to ask a question
          </Link>
        )}
      </div>
      {asking && (
        <form onSubmit={submit} className="card mt-4 p-4">
          <label htmlFor="question-text" className="text-sm font-semibold text-navy-900">
            Your question
          </label>
          <textarea
            id="question-text"
            className="input mt-1 min-h-[80px]"
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. Is the cover machine washable?"
            data-autofocus
          />
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />} Post question
            </button>
          </div>
        </form>
      )}
      {error && <ErrorState message={error} onRetry={load} />}
      {!error && page && items.length === 0 && <p className="mt-4 text-sm text-slate-500">No questions yet. Ask the seller anything about this product.</p>}
      <ul className="mt-4 space-y-4">
        {items.map((q) => (
          <li key={q.id} className="card p-4">
            <p className="text-sm font-semibold text-navy-900">Q: {q.question}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {q.askerName} · {formatDate(q.createdAt)}
            </p>
            {q.answers.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">Not answered yet.</p>
            ) : (
              q.answers.map((a) => (
                <div key={a.id} className="mt-3 border-l-2 border-gold-300 pl-3">
                  <p className="text-sm text-slate-700">A: {a.answer}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span className="font-semibold">{a.authorName}</span> {a.authorType === 'seller' ? '(seller)' : '(VIENTO team)'} · {formatDate(a.createdAt)}
                  </p>
                </div>
              ))
            )}
          </li>
        ))}
      </ul>
      {page?.hasNextPage && (
        <button type="button" className="btn btn-outline btn-sm mt-3" onClick={() => setPageNumber((n) => n + 1)}>
          More questions
        </button>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ Review editor (My Reviews) */

export interface ReviewTarget {
  orderItemId: number
  productName: string
  variantText?: string
  imageUrl?: string
}

interface Photo {
  key: string
  url: string
}

const MAX_PHOTOS = 5

/** Write or edit a review of one delivered order line, with up to 5 photos. */
export function ReviewEditor({
  open,
  target,
  existing,
  onClose,
  onSaved,
}: {
  open: boolean
  target: ReviewTarget | null
  existing?: Review | null
  onClose: () => void
  onSaved: (r: Review) => void
}) {
  const toast = useToast()
  const [rating, setRating] = useState(0)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setRating(existing?.rating ?? 0)
    setTitle(existing?.title ?? '')
    setBody(existing?.body ?? '')
    setPhotos((existing?.images ?? []).filter((i) => i.key).map((i) => ({ key: i.key!, url: i.url })))
    setError(null)
  }, [open, existing])

  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    const room = MAX_PHOTOS - photos.length
    const chosen = Array.from(files).slice(0, room)
    if (chosen.length < files.length) toast.info(`Up to ${MAX_PHOTOS} photos`, 'Some photos were not added.')
    setUploading(true)
    try {
      for (const f of chosen) {
        const p = await myReviewService.uploadPhoto(f)
        setPhotos((list) => [...list, { key: p.key, url: p.url }])
      }
    } catch (e) {
      toast.error('Could not upload the photo', errorMessage(e, 'Use a JPG, PNG or WebP photo up to 5 MB.'))
    } finally {
      setUploading(false)
    }
  }

  const save = async () => {
    if (!target) return
    if (rating < 1) {
      setError('Choose a star rating.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const input = {
        orderItemId: target.orderItemId,
        rating,
        title: title.trim() || undefined,
        body: body.trim() || undefined,
        imageKeys: photos.map((p) => p.key),
        rowVersion: existing?.rowVersion,
      }
      const saved = existing ? await myReviewService.update(existing.id, input) : await myReviewService.create(input)
      toast.success(saved.status === 'published' ? 'Review published' : 'Review submitted', saved.status === 'published' ? 'Thank you!' : 'We will publish it after a quick check.')
      onSaved(saved)
    } catch (e) {
      setError(errorMessage(e, 'Could not save your review.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? 'Edit your review' : 'Write a review'}
      size="lg"
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={() => void save()} disabled={saving || uploading}>
            {saving && <Spinner className="h-4 w-4" />} {existing ? 'Save changes' : 'Submit review'}
          </button>
        </>
      }
    >
      {target && (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <ProductImage src={target.imageUrl} alt="" className="h-14 w-14 rounded-lg" />
            <div className="text-sm">
              <p className="font-semibold text-navy-900">{target.productName}</p>
              {target.variantText && <p className="text-xs text-slate-500">{target.variantText}</p>}
            </div>
          </div>
          <StarInput value={rating} onChange={setRating} />
          <Field label="Title (optional)" htmlFor="review-title">
            <input id="review-title" className="input" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sum it up in a few words" />
          </Field>
          <Field label="Your review (optional)" htmlFor="review-body" hint="What did you like or dislike? How did you use it?">
            <textarea id="review-body" className="input min-h-[120px]" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <div>
            <p className="text-sm font-semibold text-navy-900">Photos (optional, up to {MAX_PHOTOS})</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {photos.map((p) => (
                <div key={p.key} className="relative">
                  <img src={p.url} alt="" className="h-20 w-20 rounded-lg object-cover ring-1 ring-slate-200" />
                  <button
                    type="button"
                    onClick={() => setPhotos((list) => list.filter((x) => x.key !== p.key))}
                    className="absolute -top-2 -right-2 rounded-full bg-white p-1 text-red-600 shadow ring-1 ring-slate-200"
                    aria-label="Remove photo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-500 hover:border-navy-500">
                  {uploading ? <Spinner className="h-5 w-5" /> : <Camera className="h-5 w-5" aria-hidden />}
                  Add
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => void upload(e.target.files)} disabled={uploading} />
                </label>
              )}
            </div>
          </div>
          {existing?.status === 'published' && <p className="text-xs text-amber-700">Editing a published review sends it for a quick check again before it reappears.</p>}
          {error && <p className="text-sm font-medium text-red-700">{error}</p>}
        </div>
      )}
    </Modal>
  )
}
