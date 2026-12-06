import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, EyeOff, Eye, Search, X } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { ErrorState, Field, Modal, PageLoader, ProductImage, Spinner } from '@/components/ui'
import { ReviewPhotos, ReviewStatusBadge, StarRating } from '@/components/reviews/ReviewUi'
import { AnswerBox } from '@/pages/seller/SellerReviewsPages'
import { errorMessage } from '@/components/seller/SellerNav'
import { useToast } from '@/context/ToastContext'
import { adminReviewService } from '@/services/reviewService'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDateTime } from '@/lib/format'
import type { Question, QuestionStatus, Review, ReviewStatus } from '@/types/reviews'

const REVIEW_TABS: Array<{ key: ReviewStatus | 'all'; label: string }> = [
  { key: 'pending', label: 'To moderate' },
  { key: 'published', label: 'Published' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'hidden', label: 'Hidden' },
  { key: 'all', label: 'All' },
]

function Pager<T>({ page, onPage }: { page: PagedResult<T>; onPage: (n: number) => void }) {
  if (page.totalPages <= 1) return null
  return (
    <div className="mt-4 flex justify-center gap-3">
      <button className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => onPage(page.pageNumber - 1)}>
        Previous
      </button>
      <button className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => onPage(page.pageNumber + 1)}>
        Next
      </button>
    </div>
  )
}

/** Admin > Reviews (needs reviews.manage): publish or reject new reviews, hide published ones. */
export function ReviewsAdminPage() {
  const toast = useToast()
  const [tab, setTab] = useState<ReviewStatus | 'all'>('pending')
  const [page, setPage] = useState<PagedResult<Review> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [reasonFor, setReasonFor] = useState<{ review: Review; action: 'reject' | 'hide' } | null>(null)
  const [reason, setReason] = useState('')

  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(
        await adminReviewService.reviews({
          status: tab === 'all' ? undefined : tab,
          search: query,
          // The queue is worked oldest first.
          sortDir: tab === 'pending' ? 'asc' : 'desc',
          pageNumber,
          pageSize: 20,
        }),
      )
    } catch (e) {
      setError(errorMessage(e, 'Could not load reviews.'))
    }
  }, [tab, query, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  const act = async (r: Review, action: 'publish' | 'reject' | 'hide', why?: string) => {
    setBusyId(r.id)
    try {
      if (action === 'publish') await adminReviewService.publish(r.id)
      else if (action === 'reject') await adminReviewService.reject(r.id, why ?? '')
      else await adminReviewService.hide(r.id, why)
      toast.success(action === 'publish' ? 'Review published' : action === 'reject' ? 'Review rejected' : 'Review hidden')
      setReasonFor(null)
      setReason('')
      void load()
    } catch (e) {
      toast.error('Could not update the review', errorMessage(e, ''))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <AdminPageHeader title="Reviews" description="Customer reviews of delivered products. New and edited reviews appear on the product page only after you publish them." />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="no-scrollbar flex gap-1 overflow-x-auto" role="tablist" aria-label="Review status">
          {REVIEW_TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => {
                setTab(t.key)
                setPageNumber(1)
              }}
              className={cn('shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold', tab === t.key ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}
            >
              {t.label}
            </button>
          ))}
        </div>
        <form
          className="relative lg:ml-auto lg:w-80"
          onSubmit={(e) => {
            e.preventDefault()
            setPageNumber(1)
            setQuery(search.trim() || undefined)
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className="input pl-9" placeholder="Product, reviewer or text" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search reviews" />
        </form>
      </div>
      {error && <ErrorState message={error} onRetry={load} />}
      {!page && !error && <PageLoader label="Loading reviews…" />}
      {page && (
        <div className="card divide-y divide-slate-100">
          {page.items.length === 0 && <p className="p-10 text-center text-sm text-slate-500">{tab === 'pending' ? 'No reviews waiting. All caught up!' : 'No reviews here.'}</p>}
          {page.items.map((r) => (
            <div key={r.id} className="flex flex-wrap gap-4 p-4">
              <ProductImage src={r.imageUrl} alt="" className="h-12 w-12 rounded-lg" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold text-navy-900">
                  {r.productSlug ? (
                    <Link to={`/products/${r.productSlug}`} target="_blank" className="hover:underline">
                      {r.productName}
                    </Link>
                  ) : (
                    r.productName
                  )}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <StarRating value={r.rating} />
                  <ReviewStatusBadge status={r.status} />
                  <span className="text-xs text-slate-500">
                    {r.reviewerName} · {formatDateTime(r.updatedAt ?? r.createdAt)}
                    {r.updatedAt && ' (edited)'}
                  </span>
                </div>
                {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
                {r.body ? <p className="mt-1 whitespace-pre-line text-slate-700">{r.body}</p> : <p className="mt-1 text-xs text-slate-400">Rating only, no text.</p>}
                <ReviewPhotos images={r.images} />
                {r.rejectReason && <p className="mt-2 text-xs text-red-700">Reason: {r.rejectReason}</p>}
              </div>
              <div className="flex flex-wrap items-start gap-2">
                {r.status !== 'published' && (
                  <button className="btn btn-primary btn-sm" disabled={busyId === r.id} onClick={() => void act(r, 'publish')}>
                    {busyId === r.id ? <Spinner className="h-4 w-4" /> : <Check className="h-4 w-4" aria-hidden />} Publish
                  </button>
                )}
                {r.status === 'pending' && (
                  <button className="btn btn-outline btn-sm text-red-700" disabled={busyId === r.id} onClick={() => setReasonFor({ review: r, action: 'reject' })}>
                    <X className="h-4 w-4" aria-hidden /> Reject
                  </button>
                )}
                {r.status === 'published' && (
                  <button className="btn btn-outline btn-sm" disabled={busyId === r.id} onClick={() => setReasonFor({ review: r, action: 'hide' })}>
                    <EyeOff className="h-4 w-4" aria-hidden /> Hide
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {page && <Pager page={page} onPage={setPageNumber} />}

      <Modal
        open={reasonFor !== null}
        onClose={() => setReasonFor(null)}
        title={reasonFor?.action === 'reject' ? 'Reject review' : 'Hide review'}
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setReasonFor(null)}>
              Cancel
            </button>
            <button
              className="btn btn-danger"
              disabled={!reasonFor || busyId !== null || (reasonFor.action === 'reject' && reason.trim().length === 0)}
              onClick={() => reasonFor && void act(reasonFor.review, reasonFor.action, reason.trim() || undefined)}
            >
              {reasonFor?.action === 'reject' ? 'Reject' : 'Hide'}
            </button>
          </>
        }
      >
        <Field
          label={reasonFor?.action === 'reject' ? 'Reason (sent to the customer)' : 'Reason (optional, shown to the customer)'}
          htmlFor="moderation-reason"
        >
          <textarea id="moderation-reason" className="input min-h-[90px]" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} data-autofocus />
        </Field>
      </Modal>
    </>
  )
}

/** Admin > Questions (needs reviews.manage): hide questions or answers, and answer as VIENTO. */
export function QuestionsAdminPage() {
  const toast = useToast()
  const [filter, setFilter] = useState<'unanswered' | QuestionStatus | 'all'>('unanswered')
  const [page, setPage] = useState<PagedResult<Question> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(
        await adminReviewService.questions({
          unanswered: filter === 'unanswered' || undefined,
          status: filter === 'published' || filter === 'hidden' ? filter : undefined,
          pageNumber,
          pageSize: 20,
        }),
      )
    } catch (e) {
      setError(errorMessage(e, 'Could not load questions.'))
    }
  }, [filter, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  const run = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work()
      toast.success(done)
      void load()
    } catch (e) {
      toast.error('Could not update', errorMessage(e, ''))
      throw e
    }
  }

  return (
    <>
      <AdminPageHeader title="Questions" description="Customer questions on product pages. Sellers answer their own; you can answer as VIENTO or hide anything inappropriate." />
      <div className="mb-4 flex gap-1" role="tablist" aria-label="Question filter">
        {(
          [
            { key: 'unanswered', label: 'Unanswered' },
            { key: 'published', label: 'Published' },
            { key: 'hidden', label: 'Hidden' },
            { key: 'all', label: 'All' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={filter === t.key}
            onClick={() => {
              setFilter(t.key)
              setPageNumber(1)
            }}
            className={cn('rounded-full px-4 py-1.5 text-sm font-semibold', filter === t.key ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}
          >
            {t.label}
          </button>
        ))}
      </div>
      {error && <ErrorState message={error} onRetry={load} />}
      {!page && !error && <PageLoader label="Loading questions…" />}
      {page && (
        <div className="space-y-3">
          {page.items.length === 0 && <p className="card p-10 text-center text-sm text-slate-500">No questions here.</p>}
          {page.items.map((q) => (
            <div key={q.id} className={cn('card p-4 text-sm', q.status === 'hidden' && 'opacity-70')}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500">
                    {q.productName} · {q.askerName} · {formatDateTime(q.createdAt)}
                    {q.status === 'hidden' && ' · hidden'}
                  </p>
                  <p className="mt-1 font-semibold text-navy-900">Q: {q.question}</p>
                </div>
                {q.status === 'published' ? (
                  <button className="btn btn-outline btn-sm" onClick={() => void run(() => adminReviewService.hideQuestion(q.id), 'Question hidden').catch(() => {})}>
                    <EyeOff className="h-4 w-4" aria-hidden /> Hide
                  </button>
                ) : (
                  <button className="btn btn-outline btn-sm" onClick={() => void run(() => adminReviewService.unhideQuestion(q.id), 'Question published').catch(() => {})}>
                    <Eye className="h-4 w-4" aria-hidden /> Publish
                  </button>
                )}
              </div>
              {q.answers.map((a) => (
                <div key={a.id} className={cn('mt-2 flex items-start justify-between gap-2 border-l-2 border-gold-300 pl-3', a.status === 'hidden' && 'opacity-50')}>
                  <p className="text-slate-700">
                    A: {a.answer}{' '}
                    <span className="text-xs text-slate-500">
                      ({a.authorName}
                      {a.status === 'hidden' ? ', hidden' : ''})
                    </span>
                  </p>
                  <button
                    className="text-xs font-semibold text-navy-700 hover:underline"
                    onClick={() =>
                      void run(
                        () => (a.status === 'hidden' ? adminReviewService.unhideAnswer(a.id) : adminReviewService.hideAnswer(a.id)),
                        a.status === 'hidden' ? 'Answer published' : 'Answer hidden',
                      ).catch(() => {})
                    }
                  >
                    {a.status === 'hidden' ? 'Publish' : 'Hide'}
                  </button>
                </div>
              ))}
              {q.status === 'published' && <AnswerBox onAnswer={(text) => run(() => adminReviewService.answer(q.id, text), 'Answer posted as VIENTO')} />}
            </div>
          ))}
        </div>
      )}
      {page && <Pager page={page} onPage={setPageNumber} />}
    </>
  )
}
