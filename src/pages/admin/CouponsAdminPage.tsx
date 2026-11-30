import { AdminPageHeader } from '@/components/layout/AdminLayout'
import CouponsManager from '@/components/commerce/CouponsManager'

/** Admin > Coupons (needs promotions.manage: sign in again after running Phase4_Deploy.sql). */
export default function CouponsAdminPage() {
  return (
    <>
      <AdminPageHeader
        title="Coupons"
        description="Platform coupons (VIENTO pays the discount) and seller-funded coupons (only that seller's products). Limits and validity are checked at every checkout."
      />
      <CouponsManager scope="admin" />
    </>
  )
}
