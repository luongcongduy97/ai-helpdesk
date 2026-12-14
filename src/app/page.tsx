export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">AI Helpdesk</h1>
      <p className="text-lg text-zinc-600 dark:text-zinc-400">
        Customers send support requests, AI classifies them and drafts replies from help articles,
        and a support agent approves every answer before the customer sees it.
      </p>
      <p className="text-sm text-zinc-500">Demo project. Do not enter real personal data.</p>
    </main>
  );
}
