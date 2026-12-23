import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useSeo } from '@/lib/seo'
import { ArrowRight, CreditCard, LifeBuoy, MessageSquarePlus, Package, RotateCcw, Store, Truck, UserRound } from 'lucide-react'
import { Breadcrumbs } from '@/components/ui'
import { NewTicketForm, RequesterTicketList, RequesterTicketView } from '@/components/support/TicketUi'
import { useCustomerAuth } from '@/context/CustomerAuthContext'

/** Help topics: each points to the policy page that answers most questions, and to raising a ticket. */
const TOPICS = [
  { icon: Package, title: 'Orders', text: 'Order status, changing or cancelling an order before it ships.', to: '/pages/faq', cta: 'Order FAQs' },
  { icon: Truck, title: 'Delivery', text: 'Delivery times, tracking your parcel and failed delivery attempts.', to: '/policies/shipping', cta: 'Shipping policy' },
  { icon: RotateCcw, title: 'Returns & refunds', text: 'Return windows, exchanges, pickups and when your refund arrives.', to: '/policies/returns', cta: 'Return policy' },
  { icon: CreditCard, title: 'Payments', text: 'UPI, cards, net banking, cash on delivery and payment failures.', to: '/pages/faq', cta: 'Payment FAQs' },
  { icon: UserRound, title: 'My account', text: 'Signing in with OTP, your profile and saved addresses.', to: '/account/profile', cta: 'My profile' },
  { icon: Store, title: 'Selling on VIENTo', text: 'Seller registration, approval, listing products and payouts.', to: '/sell', cta: 'Sell on VIENTo' },
]

/** Help centre: topics, the FAQ, and the way to reach the support team. */
export function HelpCentrePage() {
  useSeo({ title: 'Help centre', description: 'Answers about orders, delivery, returns, refunds and payments on Vientobazar.' })
  const { user } = useCustomerAuth()
  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Help centre' }]} />
      <section className="bg-rainbow relative mt-6 overflow-hidden rounded-[2rem] px-7 py-10 text-white sm:px-12">
        <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-white/10" aria-hidden />
        <div className="relative max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-bold tracking-wider uppercase">
            <LifeBuoy className="h-3.5 w-3.5" aria-hidden /> Help centre
          </p>
          <h1 className="mt-4 text-3xl font-extrabold text-white sm:text-4xl">How can we help?</h1>
          <p className="mt-3 text-white/85">Find quick answers below, or raise a ticket and our support team will reply within 24 hours.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/account/tickets/new" className="btn rounded-full bg-white font-bold text-navy-900 hover:bg-white/90">
              <MessageSquarePlus className="h-4 w-4" aria-hidden /> Raise a ticket
            </Link>
            {user && (
              <Link to="/account/tickets" className="btn rounded-full border border-white/40 text-white hover:bg-white/10">
                My tickets
              </Link>
            )}
            <Link to="/pages/faq" className="btn rounded-full border border-white/40 text-white hover:bg-white/10">
              Read the FAQ
            </Link>
          </div>
        </div>
      </section>

      <h2 className="mt-12 text-2xl font-extrabold">Browse help topics</h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TOPICS.map(({ icon: Icon, title, text, to, cta }) => (
          <li key={title} className="card flex flex-col p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <h3 className="mt-4 font-bold text-navy-900">{title}</h3>
            <p className="mt-1 flex-1 text-sm text-slate-600">{text}</p>
            <Link to={to} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
              {cta} <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <section className="card mt-12 flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="flex-1">
          <h2 className="text-xl font-extrabold">Still need help?</h2>
          <p className="mt-1 text-sm text-slate-600">
            Raise a ticket about an order, a delivery, a return or your account. Attach photos if something arrived damaged. You can also find our phone and
            email on the{' '}
            <Link to="/contact" className="font-semibold text-navy-700 hover:underline">
              contact page
            </Link>
            .
          </p>
        </div>
        <Link to="/account/tickets/new" className="btn btn-primary">
          <MessageSquarePlus className="h-4 w-4" aria-hidden /> Raise a ticket
        </Link>
      </section>
    </div>
  )
}

/** My tickets (signed-in customer). */
export function MyTicketsPage() {
  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Help centre', to: '/help' }, { label: 'My tickets' }]} />
      <div className="mt-4 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">My tickets</h1>
          <p className="mt-1 text-sm text-slate-600">Your conversations with VIENTo support.</p>
        </div>
        <Link to="/account/tickets/new" className="btn btn-primary">
          <MessageSquarePlus className="h-4 w-4" aria-hidden /> Raise a ticket
        </Link>
      </div>
      <RequesterTicketList scope="me" />
    </div>
  )
}

/** Raise a ticket. /account/tickets/new?order=VN2612010001 links the order. */
export function NewTicketPage() {
  const [params] = useSearchParams()
  const order = params.get('order')?.trim().toUpperCase() || undefined
  return (
    <div className="container-page max-w-3xl py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My tickets', to: '/account/tickets' }, { label: 'Raise a ticket' }]} />
      <h1 className="mt-4 text-3xl font-extrabold">Raise a ticket</h1>
      <p className="mt-1 mb-6 text-sm text-slate-600">Tell us what went wrong. Our support team replies within 24 hours, and you will get an SMS when they do.</p>
      <NewTicketForm scope="me" presetOrder={order} />
    </div>
  )
}

export function TicketDetailPage() {
  const { ticketNumber = '' } = useParams()
  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My tickets', to: '/account/tickets' }, { label: ticketNumber }]} />
      <h1 className="mt-4 mb-6 text-2xl font-extrabold sm:text-3xl">Ticket {ticketNumber}</h1>
      <RequesterTicketView scope="me" ticketNumber={ticketNumber} />
    </div>
  )
}
