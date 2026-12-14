import { DemoButtons } from "./_demo/demo-buttons";

const steps = [
  { title: "Customer asks", text: "A customer sends a support request from the app." },
  {
    title: "AI prepares",
    text: "AI classifies the request and drafts a reply from help articles.",
  },
  { title: "Agent decides", text: "A support agent approves, edits or rejects the draft." },
  { title: "Customer gets the answer", text: "Only approved replies reach the customer." },
];

export default function Home() {
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <h1 className="text-4xl font-semibold tracking-tight">AI Helpdesk</h1>
        <p className="max-w-2xl text-lg text-muted">
          Customers send support requests, AI classifies them and drafts replies from help articles,
          and a support agent approves every answer before the customer sees it.
        </p>
        <DemoButtons />
        <p className="text-sm text-muted">
          Demo project with shared demo accounts. Do not enter real personal data.
        </p>
      </section>
      <section aria-labelledby="how-it-works" className="flex flex-col gap-4">
        <h2 id="how-it-works" className="text-xl font-semibold">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step.title} className="rounded-lg border border-border p-4">
              <p className="text-sm text-muted">Step {index + 1}</p>
              <p className="font-medium">{step.title}</p>
              <p className="text-sm text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
