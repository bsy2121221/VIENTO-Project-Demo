import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import SellerNav, { NotApprovedPanel, errorMessage, isNotApproved } from '@/components/seller/SellerNav'
import { Breadcrumbs, ErrorState, PageLoader, ProductImage, Spinner } from '@/components/ui'
import { ReviewPhotos, ReviewStatusBadge, StarRating } from '@/components/reviews/ReviewUi'
import { useToast } from '@/context/ToastContext'
import { sellerReviewService } from '@/services/reviewService'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDate } from '@/lib/format'
import type { Question, Review } from '@/types/reviews'

function Pager<T>({ page, onPage }: { page: PagedResult<T>; onPage: (n: number) => void }) {
  if (page.totalPages <= 1) return null
  return (
    <div className="mt-4 flex justify-center gap-3">
      <button className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => onPage(page.pageNumber - 1)}>
        Previous
      </button>
      <span className="self-center text-sm text-slate-500">
        Page {page.pageNumber} of {page.totalPages}
      </span>
      <button className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => onPage(page.pageNumber + 1)}>
        Next
      </button>
    </div>
  )
}

/** Seller > Reviews: what customers say about your products (published reviews; hidden ones are marked). */
export function SellerReviewsPage() {
  const [page, setPage] = useState<PagedResult<Review> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [rating, setRating] = useState<number>()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState<string>()
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(await sellerReviewService.reviews({ rating, search: query, pageNumber, pageSize: 20 }))
    } catch (e) {
      setError(e)
    }
  }, [rating, query, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Seller panel', to: '/seller/dashboard' }, { label: 'Reviews' }]} />
      <h1 className="mt-4 mb-6 text-3xl font-extrabold">Reviews</h1>
      <SellerNav />
      {isNotApproved(error) ? (
        <NotApprovedPanel />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by rating">
              {[undefined, 5, 4, 3, 2, 1].map((r) => (
                <button
                  key={r ?? 'all'}
                  aria-pressed={rating === r}
                  onClick={() => {
                    setRating(r)
                    setPageNumber(1)
                  }}
                  className={cn('rounded-full px-4 py-1.5 text-sm font-semibold', rating === r ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}
                >
                  {r ? `${r}★` : 'All'}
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
          {error !== null && <ErrorState message={errorMessage(error, 'Could not load reviews.')} onRetry={load} />}
          {!page && error === null && <PageLoader label="Loading reviews…" />}
          {page && (
            <div className="card divide-y divide-slate-100">
              {page.items.length === 0 && <p className="p-10 text-center text-sm text-slate-500">No reviews yet.</p>}
              {page.items.map((r) => (
                <div key={r.id} className="flex flex-wrap gap-4 p-4">
                  <ProductImage src={r.imageUrl} alt="" className="h-12 w-12 rounded-lg" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold text-navy-900">{r.productName}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <StarRating value={r.rating} />
                      {r.status !== 'published' && <ReviewStatusBadge status={r.status} />}
                      <span className="text-xs text-slate-500">
                        {r.reviewerName} · {formatDate(r.publishedAt ?? r.createdAt)}
                        {r.variantText && ` · ${r.variantText}`}
                        {r.helpfulCount > 0 && ` · ${r.helpfulCount} found helpful`}
                      </span>
                    </div>
                    {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
                    {r.body && <p className="mt-1 whitespace-pre-line text-slate-700">{r.body}</p>}
                    <ReviewPhotos images={r.images} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {page && <Pager page={page} onPage={setPageNumber} />}
        </>
      )}
    </div>
  )
}

/** Answer box under a question (seller or admin). */
export function AnswerBox({ onAnswer }: { onAnswer: (text: string) => Promise<void> }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="mt-3 flex flex-col gap-2 sm:flex-row"
      onSubmit={async (e) => {
        e.preventDefault()
        if (text.trim().length < 2) return
        setBusy(true)
        try {
          await onAnswer(text.trim())
          setText('')
        } finally {
          setBusy(false)
        }
      }}
    >
      <input className="input flex-1" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write an answer" aria-label="Answer" />
      <button type="submit" className="btn btn-primary btn-sm" disabled={busy || text.trim().length < 2}>
        {busy && <Spinner className="h-4 w-4" />} Answer
      </button>
    </form>
  )
}

/** Seller > Questions: customer questions about your products. */
export function SellerQuestionsPage() {
  const toast = useToast()
  const [unanswered, setUnanswered] = useState(true)
  const [page, setPage] = useState<PagedResult<Question> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(await sellerReviewService.questions({ unanswered, pageNumber, pageSize: 20 }))
    } catch (e) {
      setError(e)
    }
  }, [unanswered, pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  const answer = async (q: Question, text: string) => {
    try {
      const updated = await sellerReviewService.answer(q.id, text)
      toast.success('Answer posted', 'The customer has been told.')
      setPage((p) => (p ? { ...p, items: unanswered ? p.items.filter((x) => x.id !== q.id) : p.items.map((x) => (x.id === q.id ? updated : x)) } : p))
    } catch (e) {
      toast.error('Could not post the answer', errorMessage(e, ''))
      throw e
    }
  }

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Seller panel', to: '/seller/dashboard' }, { label: 'Questions' }]} />
      <h1 className="mt-4 mb-6 text-3xl font-extrabold">Customer questions</h1>
      <SellerNav />
      {isNotApproved(error) ? (
        <NotApprovedPanel />
      ) : (
        <>
          <div className="mb-4 flex gap-1" role="tablist" aria-label="Question filter">
            {[
              { key: true, label: 'Waiting for an answer' },
              { key: false, label: 'All questions' },
            ].map((t) => (
              <button
                key={String(t.key)}
                role="tab"
                aria-selected={unanswered === t.key}
                onClick={() => {
                  setUnanswered(t.key)
                  setPageNumber(1)
                }}
                className={cn('rounded-full px-4 py-1.5 text-sm font-semibold', unanswered === t.key ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}
              >
                {t.label}
              </button>
            ))}
          </div>
          {error !== null && <ErrorState message={errorMessage(error, 'Could not load questions.')} onRetry={load} />}
          {!page && error === null && <PageLoader label="Loading questions…" />}
          {page && (
            <div className="space-y-3">
              {page.items.length === 0 && <p className="card p-10 text-center text-sm text-slate-500">{unanswered ? 'All questions are answered.' : 'No questions yet.'}</p>}
              {page.items.map((q) => (
                <div key={q.id} className="card p-4 text-sm">
                  <p className="text-xs text-slate-500">
                    {q.productSlug ? (
                      <Link to={`/products/${q.productSlug}#questions`} className="font-semibold text-navy-700 hover:underline">
                        {q.productName}
                      </Link>
                    ) : (
                      q.productName
                    )}{' '}
                    · {q.askerName} · {formatDate(q.createdAt)}
                  </p>
                  <p className="mt-1 font-semibold text-navy-900">Q: {q.question}</p>
                  {q.answers.map((a) => (
                    <p key={a.id} className={cn('mt-2 border-l-2 border-gold-300 pl-3 text-slate-700', a.status === 'hidden' && 'opacity-50')}>
                      A: {a.answer} <span className="text-xs text-slate-500">({a.authorName}{a.status === 'hidden' ? ', hidden' : ''})</span>
                    </p>
                  ))}
                  <AnswerBox onAnswer={(text) => answer(q, text)} />
                </div>
              ))}
            </div>
          )}
          {page && <Pager page={page} onPage={setPageNumber} />}
        </>
      )}
    </div>
  )
}
