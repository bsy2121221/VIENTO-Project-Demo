import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, MessageSquarePlus } from 'lucide-react'
import SellerNav from '@/components/seller/SellerNav'
import { Breadcrumbs } from '@/components/ui'
import { NewTicketForm, RequesterTicketList, RequesterTicketView } from '@/components/support/TicketUi'

/** Seller > Support: tickets with the VIENTo seller support team (payouts, account, orders). */
export function SellerTicketsPage() {
  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Seller panel', to: '/seller/dashboard' }, { label: 'Support' }]} />
      <div className="mt-4 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Seller support</h1>
          <p className="mt-1 text-sm text-slate-600">Questions about orders, returns, payouts or your seller account.</p>
        </div>
        <Link to="/seller/tickets/new" className="btn btn-primary">
          <MessageSquarePlus className="h-4 w-4" aria-hidden /> Raise a ticket
        </Link>
      </div>
      <SellerNav />
      <RequesterTicketList scope="seller" />
    </div>
  )
}

/** /seller/tickets/new?order=VN2612010001-1 links one of the seller's orders. */
export function SellerNewTicketPage() {
  const [params] = useSearchParams()
  const order = params.get('order')?.trim().toUpperCase() || undefined
  return (
    <div className="container-page max-w-3xl py-8">
      <Link to="/seller/tickets" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Seller support
      </Link>
      <h1 className="mt-4 text-3xl font-extrabold">Raise a ticket</h1>
      <p className="mt-1 mb-6 text-sm text-slate-600">Our seller support team replies within 24 hours.</p>
      <NewTicketForm scope="seller" presetOrder={order} />
    </div>
  )
}

export function SellerTicketDetailPage() {
  const { ticketNumber = '' } = useParams()
  return (
    <div className="container-page py-8">
      <Link to="/seller/tickets" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Seller support
      </Link>
      <h1 className="mt-4 mb-6 text-2xl font-extrabold sm:text-3xl">Ticket {ticketNumber}</h1>
      <RequesterTicketView scope="seller" ticketNumber={ticketNumber} />
    </div>
  )
}
