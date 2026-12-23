import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '@/components/ui'
import { useSeo } from '@/lib/seo'

export function NotFoundPage() {
  // The SPA answers every URL with 200, so tell crawlers this one is not a real page.
  useSeo({ title: 'Page not found', noindex: true })
  return (
    <div className="container-page py-20">
      <EmptyState
        icon={<Compass className="h-8 w-8" />}
        title="Page not found"
        description="The page you are looking for doesn't exist or has moved."
        action={
          <div className="flex gap-3">
            <Link to="/" className="btn btn-primary">
              Go home
            </Link>
            <Link to="/products" className="btn btn-outline">
              Shop products
            </Link>
          </div>
        }
      />
    </div>
  )
}
