import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MessageSquareText, PenLine, Star, Trash2 } from 'lucide-react'
import { Breadcrumbs, ConfirmDialog, EmptyState, ErrorState, PageLoader, ProductImage, Spinner } from '@/components/ui'
import { ReviewEditor, ReviewPhotos, ReviewStatusBadge, StarInput, StarRating, type ReviewTarget } from '@/components/reviews/ReviewUi'
import { errorMessage } from '@/components/seller/SellerNav'
import { useToast } from '@/context/ToastContext'
import { myReviewService } from '@/services/reviewService'
import type { PagedResult } from '@/lib/apiClient'
import { formatDate } from '@/lib/format'
import type { PendingReviews, Review, SellerToRate } from '@/types/reviews'

/** Rate a seller order inline (1-5 stars plus an optional comment). */
function SellerRatingRow({ seller, onSaved }: { seller: SellerToRate; onSaved: (s: SellerToRate) => void }) {
  const toast = useToast()
  const [rating, setRating] = useState(seller.rating ?? 0)
  const [comment, setComment] = useState(seller.comment ?? '')
  const [saving, setSaving] = useState(false)
  const changed = rating !== (seller.rating ?? 0) || comment !== (seller.comment ?? '')

  const save = async () => {
    if (rating < 1) return
    setSaving(true)
    try {
      const r = await myReviewService.rateSeller(seller.subOrderNumber, rating, comment.trim() || undefined)
      onSaved({ ...seller, rating: r.rating, comment: r.comment })
      toast.success('Thanks for rating the seller')
    } catch (e) {
      toast.error('Could not save the rating', errorMessage(e, ''))
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-navy-900">
          Order {seller.subOrderNumber}
          {seller.deliveredAt && <span className="ml-2 text-xs font-normal text-slate-500">delivered {formatDate(seller.deliveredAt)}</span>}
        </p>
        <StarInput value={rating} onChange={setRating} label="How was the seller (packing, delivery)?" />
        <input className="input mt-2" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comment (optional)" aria-label="Comment for the seller" />
      </div>
      <button className="btn btn-outline btn-sm" disabled={rating < 1 || !changed || saving} onClick={() => void save()}>
        {saving && <Spinner className="h-4 w-4" />} {seller.rating ? 'Update rating' : 'Rate seller'}
      </button>
    </li>
  )
}

/** My Reviews: delivered items to review, sellers to rate and the reviews I have written. */
export default function MyReviewsPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [pending, setPending] = useState<PendingReviews | null>(null)
  const [mine, setMine] = useState<PagedResult<Review> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ target: ReviewTarget; existing: Review | null } | null>(null)
  const [deleting, setDeleting] = useState<Review | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [p, m] = await Promise.all([myReviewService.pending(), myReviewService.list({ pageNumber, pageSize: 10 })])
      setPending(p)
      setMine(m)
    } catch (e) {
      setError(errorMessage(e, 'Could not load your reviews.'))
    }
  }, [pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  // Deep link from My Orders: /account/reviews?item=123 opens the editor for that line.
  const itemParam = Number(params.get('item')) || null
  useEffect(() => {
    if (!itemParam || !pending || !mine) return
    const line = pending.items.find((i) => i.orderItemId === itemParam)
    const review = mine.items.find((r) => r.orderItemId === itemParam)
    if (line) setEditor({ target: line, existing: null })
    else if (review) setEditor({ target: { orderItemId: review.orderItemId, productName: review.productName, variantText: review.variantText, imageUrl: review.imageUrl }, existing: review })
    else {
      // The review may be on another page of "My reviews": fetch it by line.
      void myReviewService.list({ pageSize: 100 }).then((all) => {
        const r = all.items.find((x) => x.orderItemId === itemParam)
        if (r) setEditor({ target: { orderItemId: r.orderItemId, productName: r.productName, variantText: r.variantText, imageUrl: r.imageUrl }, existing: r })
        else toast.info('Nothing to review here', 'This item can be reviewed once it is delivered.')
      })
    }
    params.delete('item')
    setParams(params, { replace: true })
  }, [itemParam, pending, mine, params, setParams, toast])

  const sellers = useMemo(() => pending?.sellers ?? [], [pending])

  const remove = async () => {
    if (!deleting) return
    try {
      await myReviewService.remove(deleting.id)
      toast.success('Review deleted')
      setDeleting(null)
      void load()
    } catch (e) {
      toast.error('Could not delete the review', errorMessage(e, ''))
    }
  }

  if (error) {
    return (
      <div className="container-page py-8">
        <ErrorState message={error} onRetry={load} />
      </div>
    )
  }
  if (!pending || !mine) return <PageLoader label="Loading your reviews…" />

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My reviews' }]} />
      <h1 className="mt-4 text-3xl font-extrabold">My reviews</h1>
      <p className="mt-1 text-sm text-slate-500">Review the products you received and rate the sellers. Reviews appear on the product page after a quick check.</p>

      <section className="mt-8" aria-labelledby="to-review-heading">
        <h2 id="to-review-heading" className="text-lg font-bold">
          Waiting for your review ({pending.items.length})
        </h2>
        {pending.items.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Nothing to review right now. Delivered items show up here.</p>
        ) : (
          <ul className="card mt-3 divide-y divide-slate-100">
            {pending.items.map((i) => (
              <li key={i.orderItemId} className="flex flex-wrap items-center gap-4 p-4">
                <ProductImage src={i.imageUrl} alt="" className="h-14 w-14 rounded-lg" />
                <div className="min-w-0 flex-1 text-sm">
                  {i.productSlug ? (
                    <Link to={`/products/${i.productSlug}`} className="font-semibold text-navy-900 hover:underline">
                      {i.productName}
                    </Link>
                  ) : (
                    <p className="font-semibold text-navy-900">{i.productName}</p>
                  )}
                  <p className="text-xs text-slate-500">
                    {i.variantText && `${i.variantText} · `}Order {i.orderNumber}
                    {i.deliveredAt && ` · delivered ${formatDate(i.deliveredAt)}`}
                  </p>
                </div>
                <button className="btn btn-primary btn-sm" onClick={() => setEditor({ target: i, existing: null })}>
                  <Star className="h-4 w-4" aria-hidden /> Rate &amp; review
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {sellers.length > 0 && (
        <section className="mt-8" aria-labelledby="sellers-heading">
          <h2 id="sellers-heading" className="text-lg font-bold">
            Rate your sellers
          </h2>
          <ul className="card mt-3 divide-y divide-slate-100">
            {sellers.map((s) => (
              <SellerRatingRow
                key={s.subOrderNumber}
                seller={s}
                onSaved={(updated) => setPending((p) => (p ? { ...p, sellers: p.sellers.map((x) => (x.subOrderNumber === updated.subOrderNumber ? updated : x)) } : p))}
              />
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8" aria-labelledby="mine-heading">
        <h2 id="mine-heading" className="text-lg font-bold">
          Reviews you wrote ({mine.totalCount})
        </h2>
        {mine.items.length === 0 ? (
          <div className="mt-3">
            <EmptyState icon={<MessageSquareText className="h-7 w-7" />} title="No reviews yet" description="Your reviews will be listed here." />
          </div>
        ) : (
          <ul className="card mt-3 divide-y divide-slate-100">
            {mine.items.map((r) => (
              <li key={r.id} className="p-4">
                <div className="flex flex-wrap items-start gap-4">
                  <ProductImage src={r.imageUrl} alt="" className="h-14 w-14 rounded-lg" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold text-navy-900">
                      {r.productSlug ? (
                        <Link to={`/products/${r.productSlug}#reviews`} className="hover:underline">
                          {r.productName}
                        </Link>
                      ) : (
                        r.productName
                      )}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <StarRating value={r.rating} />
                      <ReviewStatusBadge status={r.status} />
                      <span className="text-xs text-slate-500">{formatDate(r.updatedAt ?? r.createdAt)}</span>
                    </div>
                    {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
                    {r.body && <p className="mt-1 whitespace-pre-line text-slate-700">{r.body}</p>}
                    <ReviewPhotos images={r.images} />
                    {(r.status === 'rejected' || r.status === 'hidden') && r.rejectReason && (
                      <p className="mt-2 text-xs text-red-700">Reason: {r.rejectReason}. Edit the review to submit it again.</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => setEditor({ target: { orderItemId: r.orderItemId, productName: r.productName, variantText: r.variantText, imageUrl: r.imageUrl }, existing: r })}
                    >
                      <PenLine className="h-4 w-4" aria-hidden /> Edit
                    </button>
                    <button className="btn btn-outline btn-sm text-red-700" onClick={() => setDeleting(r)} aria-label={`Delete review of ${r.productName}`}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {mine.totalPages > 1 && (
          <div className="mt-4 flex justify-center gap-3">
            <button className="btn btn-outline btn-sm" disabled={!mine.hasPreviousPage} onClick={() => setPageNumber((n) => n - 1)}>
              Previous
            </button>
            <button className="btn btn-outline btn-sm" disabled={!mine.hasNextPage} onClick={() => setPageNumber((n) => n + 1)}>
              Next
            </button>
          </div>
        )}
      </section>

      <ReviewEditor
        open={editor !== null}
        target={editor?.target ?? null}
        existing={editor?.existing}
        onClose={() => setEditor(null)}
        onSaved={() => {
          setEditor(null)
          void load()
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this review?"
        message="The review and its photos will be removed. You can write a new one later."
        confirmLabel="Delete"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
