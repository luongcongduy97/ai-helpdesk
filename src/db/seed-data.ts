import type { Category, Priority, Role, Status } from "./schema";

/** All seed data is invented. Emails use the reserved example.com domain. */

export const DEMO_CUSTOMER_EMAIL = "demo.customer@example.com";
export const DEMO_AGENT_EMAIL = "demo.agent@example.com";

export type SeedUser = { key: string; name: string; email: string; role: Role; isDemo: boolean };

export const SEED_USERS: SeedUser[] = [
  {
    key: "demoCustomer",
    name: "Casey Demo",
    email: DEMO_CUSTOMER_EMAIL,
    role: "customer",
    isDemo: true,
  },
  { key: "demoAgent", name: "Alex Agent", email: DEMO_AGENT_EMAIL, role: "agent", isDemo: true },
  {
    key: "jordan",
    name: "Jordan Sample",
    email: "jordan.sample@example.com",
    role: "customer",
    isDemo: true,
  },
  {
    key: "riley",
    name: "Riley Placeholder",
    email: "riley.placeholder@example.com",
    role: "customer",
    isDemo: true,
  },
];

export type SeedTicket = {
  customer: string;
  subject: string;
  body: string;
  category: Category | null;
  priority: Priority | null;
  status: Status;
  summary: string | null;
  replies: { author: string; body: string }[];
};

export const SEED_TICKETS: SeedTicket[] = [
  {
    customer: "demoCustomer",
    subject: "Charged twice for my monthly plan",
    body: "Hi, I see two charges of $12 for this month's Pro plan on my card statement. Can you refund the duplicate?",
    category: "billing",
    priority: "high",
    status: "answered",
    summary: "Customer was charged twice for the monthly Pro plan and wants a refund.",
    replies: [
      {
        author: "demoAgent",
        body: "Sorry about that! I can see the duplicate charge. I've issued a refund for the second payment; it should appear within 5–10 business days.",
      },
    ],
  },
  {
    customer: "demoCustomer",
    subject: "Export to CSV button does nothing",
    body: "When I click Export to CSV on the reports page nothing happens. I tried Chrome and Firefox.",
    category: "bug",
    priority: "medium",
    status: "open",
    summary: "CSV export on the reports page does nothing in Chrome and Firefox.",
    replies: [],
  },
  {
    customer: "demoCustomer",
    subject: "Dark mode for the dashboard?",
    body: "Would love a dark mode option for the dashboard. My eyes hurt at night.",
    category: "feature_request",
    priority: "low",
    status: "closed",
    summary: "Customer requests a dark mode for the dashboard.",
    replies: [
      {
        author: "demoAgent",
        body: "Thanks for the suggestion! I've passed it to the product team and added your vote.",
      },
    ],
  },
  {
    customer: "jordan",
    subject: "Can't log in after changing my email",
    body: "I changed my account email yesterday and now the login page says my password is wrong.",
    category: "account",
    priority: "high",
    status: "open",
    summary: "Customer cannot sign in after changing their account email.",
    replies: [],
  },
  {
    customer: "jordan",
    subject: "How do I add a teammate?",
    body: "We just hired someone. How do I invite them to our workspace?",
    category: "account",
    priority: "low",
    status: "open",
    summary: "Customer asks how to invite a teammate to the workspace.",
    replies: [],
  },
  {
    customer: "riley",
    subject: "Invoice shows the wrong company name",
    body: "Our latest invoice still shows our old company name. Can it be updated to the new one?",
    category: "billing",
    priority: "medium",
    status: "open",
    summary: "Invoice shows the customer's old company name.",
    replies: [],
  },
  {
    customer: "riley",
    subject: "App is slow when loading large projects",
    body: "Projects with more than 500 tasks take about 20 seconds to open.",
    category: null,
    priority: null,
    status: "open",
    summary: null,
    replies: [],
  },
  {
    customer: "riley",
    subject: "Question about your API rate limits",
    body: "What are the rate limits on the public API? Our integration sometimes gets errors.",
    category: "other",
    priority: "medium",
    status: "answered",
    summary: "Customer asks about public API rate limits.",
    replies: [
      {
        author: "demoAgent",
        body: "The public API allows 60 requests per minute per key. Errors with status 429 mean the limit was reached; retrying after a short wait will work.",
      },
    ],
  },
];
