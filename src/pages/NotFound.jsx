import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center p-8 text-center">
      <h1 className="text-3xl font-extrabold">404</h1>
      <p className="mt-2 text-sm opacity-70">We couldn&apos;t find the page you&apos;re looking for.</p>
      <Link to="/" className="btn mt-4">
        Back to home
      </Link>
    </main>
  )
}
