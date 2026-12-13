import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '@/components/ui'

export function NotFoundPage() {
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
