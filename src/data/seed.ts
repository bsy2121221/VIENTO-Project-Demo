import type { Order, OrderItem, OrderStatus, PaymentMethod, PaymentStatus, ShippingAddress, StatusEvent } from '@/types'
import { ORDER_STATUSES } from '@/types'
import { addDays, calcShipping } from '@/lib/format'

// Demo data that still lives in the browser until Phase 4 (orders, checkout and payments).
// The catalogue (categories, sellers, products, stock) moved to the database in Phase 3:
// see Viento.Databases/Seed/catalog.*.sql and sellers.OfficialStore.sql.

/** Snapshot of the products used by the sample orders (an order keeps its own copy of name and price). */
const DEMO_ORDER_PRODUCTS: Record<string, Omit<OrderItem, 'productId' | 'quantity'>> = {
  "p-1001": { name: "VIENTo Poly Sealing Machine 12\" (Orange)", sku: "VNT-HS12-OR", image: "/images/products/sealer-orange-studio.jpeg", unitPrice: 1499, productSlug: "viento-poly-sealing-machine-12-orange" },
  "p-1002": { name: "VIENTo Poly Sealing Machine 12\" (Royal Blue)", sku: "VNT-HS12-BL", image: "/images/products/sealer-blue-studio.jpeg", unitPrice: 1499, productSlug: "viento-poly-sealing-machine-12-royal-blue" },
  "p-1003": { name: "VIENTo Heavy Duty Impulse Sealer 16\"", sku: "VNT-IS16-HD", image: "/images/products/sealer-orange-why.jpeg", unitPrice: 2899, productSlug: "viento-heavy-duty-impulse-sealer-16" },
  "p-1004": { name: "VIENTo Continuous Band Sealer FR-900", sku: "VNT-BS900", image: "/images/products/sealer-blue-features.jpeg", unitPrice: 14500, productSlug: "viento-continuous-band-sealer-fr900" },
  "p-1006": { name: "VIENTo Packaging Machine Accessories Kit", sku: "VNT-ACC-KIT12", image: "/images/products/sealer-blue-kit.jpeg", unitPrice: 349, productSlug: "viento-sealing-machine-accessories-kit" },
  "p-1007": { name: "VIENTo Replacement Heating Element 12\" (Pack of 2)", sku: "VNT-SP-HE12", image: "/images/products/sealer-blue-guide.jpeg", unitPrice: 199, productSlug: "viento-replacement-heating-element-12" },
  "p-1008": { name: "VIENTo Teflon Cloth Tape Roll (10 m)", sku: "VNT-ACC-PTFE10", image: "/images/products/sealer-orange-kit.jpeg", unitPrice: 249, productSlug: "viento-teflon-cloth-tape-roll" },
}

/** Demo-only baseline monthly revenue used to give the sales chart history. */
export const MOCK_MONTHLY_REVENUE = [38400, 45200, 41800, 52600, 58900, 31200]

type SeedOrderSpec = {
  daysAgo: number
  customer: ShippingAddress
  items: Array<[productId: string, qty: number]>
  status: OrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
}

const seedSpecs: SeedOrderSpec[] = [
  {
    daysAgo: 1,
    customer: { fullName: 'Ananya Iyer (Demo)', email: 'ananya.demo@example.com', phone: '9876500011', addressLine1: '14, 2nd Cross, Indiranagar', city: 'Bengaluru', state: 'Karnataka', postalCode: '560038' },
    items: [['p-1001', 1], ['p-1007', 2]],
    status: 'Order Placed',
    paymentMethod: 'cod',
    paymentStatus: 'Pending',
  },
  {
    daysAgo: 2,
    customer: { fullName: 'Rahul Mehta (Demo)', email: 'rahul.demo@example.com', phone: '9876500022', addressLine1: 'Shop 7, Crawford Market', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001' },
    items: [['p-1003', 2]],
    status: 'Confirmed',
    paymentMethod: 'demo-upi',
    paymentStatus: 'Paid',
  },
  {
    daysAgo: 4,
    customer: { fullName: 'Sri Lakshmi Sweets (Demo)', email: 'srilakshmi.demo@example.com', phone: '9876500033', addressLine1: '22, Ranganathan Street, T. Nagar', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600017' },
    items: [['p-1002', 3], ['p-1006', 3]],
    status: 'Processing',
    paymentMethod: 'demo-card',
    paymentStatus: 'Paid',
  },
  {
    daysAgo: 6,
    customer: { fullName: 'Karan Spices (Demo)', email: 'karan.demo@example.com', phone: '9876500044', addressLine1: 'Plot 31, Sector 18', city: 'Noida', state: 'Uttar Pradesh', postalCode: '201301' },
    items: [['p-1004', 1]],
    status: 'Shipped',
    paymentMethod: 'demo-card',
    paymentStatus: 'Paid',
  },
  {
    daysAgo: 11,
    customer: { fullName: 'Priya Nair (Demo)', email: 'priya.demo@example.com', phone: '9876500055', addressLine1: 'Flat 3B, Marine Drive Residency', city: 'Kochi', state: 'Kerala', postalCode: '682031' },
    items: [['p-1001', 1], ['p-1008', 1]],
    status: 'Delivered',
    paymentMethod: 'demo-upi',
    paymentStatus: 'Paid',
  },
  {
    daysAgo: 15,
    customer: { fullName: 'Gupta Dry Fruits (Demo)', email: 'gupta.demo@example.com', phone: '9876500066', addressLine1: '5, Khari Baoli', city: 'New Delhi', state: 'Delhi', postalCode: '110006' },
    items: [['p-1002', 2], ['p-1003', 1], ['p-1007', 4]],
    status: 'Delivered',
    paymentMethod: 'cod',
    paymentStatus: 'Paid',
  },
]

const STATUS_NOTES: Record<OrderStatus, string> = {
  'Order Placed': 'Order received and awaiting confirmation.',
  Confirmed: 'Order confirmed by the VIENTo team.',
  Processing: 'Items are being quality-checked and packed.',
  Shipped: 'Handed over to the courier partner.',
  Delivered: 'Delivered to the customer.',
}

export const statusNote = (status: OrderStatus) => STATUS_NOTES[status]

export const buildHistory = (createdAt: string, status: OrderStatus): StatusEvent[] => {
  const upto = ORDER_STATUSES.indexOf(status)
  return ORDER_STATUSES.slice(0, upto + 1).map((s, i) => ({ status: s, at: addDays(createdAt, i), note: STATUS_NOTES[s] }))
}

export const createSeedOrders = (now = new Date()): Order[] =>
  seedSpecs.map((spec, index) => {
    const created = new Date(now)
    created.setDate(created.getDate() - spec.daysAgo)
    created.setHours(10 + index, 15, 0, 0)
    const createdAt = created.toISOString()
    const items: OrderItem[] = spec.items.map(([productId, quantity]) => {
      const p = DEMO_ORDER_PRODUCTS[productId]
      return { productId, ...p, quantity, sellerId: 'viento-official', sellerName: 'VIENTo Official Store' }
    })
    const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
    const shipping = calcShipping(subtotal)
    const seq = String(4821 + index * 37)
    return {
      id: `o-seed-${index + 1}`,
      orderNumber: `VNT-${seq}-DEMO`,
      trackingNumber: `VTRK${seq}0${index + 3}IN`,
      createdAt,
      customer: spec.customer,
      items,
      subtotal,
      shipping,
      total: subtotal + shipping,
      paymentMethod: spec.paymentMethod,
      paymentStatus: spec.paymentStatus,
      status: spec.status,
      statusHistory: buildHistory(createdAt, spec.status),
      estimatedDelivery: addDays(createdAt, 5),
      carrier: 'VIENTo Demo Logistics',
    }
  })

export const DEMO_TESTIMONIALS = [
  { name: 'Meera K.', business: 'Home bakery, Pune', quote: 'Our cookie pouches finally look shop-ready. The seal is neat and the machine heats up in seconds.' },
  { name: 'Imran S.', business: 'Dry fruit wholesaler, Hyderabad', quote: 'We pack close to 400 bags a day. The heavy duty sealer handles thick laminated film without any wrinkles.' },
  { name: 'Lakshmi R.', business: 'Spice exporter, Kochi', quote: 'The spare elements in the box and the simple replacement guide meant zero downtime in our first year.' },
]

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  'demo-card': 'Simulated Card Payment (Demo)',
  'demo-upi': 'Simulated UPI Payment (Demo)',
  cod: 'Cash on Delivery (Demo)',
}
