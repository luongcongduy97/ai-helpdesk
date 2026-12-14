import Link from "next/link";

export default function NotFound() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-muted">This page does not exist, or you do not have access to it.</p>
      <p>
        <Link href="/">Back to the home page</Link>
      </p>
    </section>
  );
}
