import Link from "next/link";

export default function NotFound() {
  return (
    <section className="panel">
      <h1 className="page-title">Page not found</h1>
      <p className="mt-2 max-w-lg text-sm text-muted">
        That order or case is not in this console. Check the id, or go back to the queue.
      </p>
      <Link href="/queue" className="btn btn-primary mt-4">
        Back to the queue
      </Link>
    </section>
  );
}
