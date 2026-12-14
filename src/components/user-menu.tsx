import Link from "next/link";
import { signOutAction } from "@/app/(auth)/actions";
import { getCurrentUser } from "@/lib/session";

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <nav aria-label="Account" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <Link href="/sign-in">Sign in</Link>
        <Link href="/sign-up" className="btn-secondary">
          Sign up
        </Link>
      </nav>
    );
  }
  return (
    <nav aria-label="Account" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      {user.role === "agent" ? (
        <>
          <Link href="/agent">Queue</Link>
          <Link href="/agent/articles">Articles</Link>
        </>
      ) : (
        <Link href="/tickets">My tickets</Link>
      )}
      <span className="max-w-40 truncate text-muted" data-testid="current-user">
        {user.name} · {user.role}
      </span>
      <form action={signOutAction}>
        <button type="submit" className="btn-secondary">
          Sign out
        </button>
      </form>
    </nav>
  );
}
