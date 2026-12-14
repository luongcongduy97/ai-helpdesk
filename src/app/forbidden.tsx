import Link from "next/link";

export default function Forbidden() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Access denied</h1>
      <p className="text-muted">Your account does not have permission to open this page.</p>
      <p>
        <Link href="/">Back to the home page</Link>
      </p>
    </section>
  );
}
