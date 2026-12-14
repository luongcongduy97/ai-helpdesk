import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Category, type Status, tickets } from "@/db/schema";
import { AuthorizationError } from "@/lib/errors";
import { listQueue } from "@/lib/tickets/service";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

type Agent = Awaited<ReturnType<typeof createUser>>;
let agent: Agent;

const rows: { subject: string; status: Status; category: Category | null }[] = [
  { subject: "open billing", status: "open", category: "billing" },
  { subject: "answered billing", status: "answered", category: "billing" },
  { subject: "open bug", status: "open", category: "bug" },
  { subject: "closed account", status: "closed", category: "account" },
  { subject: "open unclassified", status: "open", category: null },
];

beforeAll(async () => {
  await resetDb();
  agent = await createUser({ role: "agent" });
  const customer = await createUser({ name: "Queue Customer" });
  await testDb()
    .insert(tickets)
    .values(rows.map((r) => ({ ...r, customerId: customer.id, body: "b" })));
});
afterAll(closeTestDb);

const subjects = (list: { subject: string }[]) => list.map((t) => t.subject).sort();

describe("listQueue", () => {
  it("returns every ticket with the customer's name when there is no filter", async () => {
    const list = await listQueue(testDb(), agent);
    expect(list).toHaveLength(rows.length);
    expect(list[0].customerName).toBe("Queue Customer");
  });

  it("filters by status", async () => {
    expect(subjects(await listQueue(testDb(), agent, { status: "open" }))).toEqual([
      "open billing",
      "open bug",
      "open unclassified",
    ]);
  });

  it("filters by category", async () => {
    expect(subjects(await listQueue(testDb(), agent, { category: "billing" }))).toEqual([
      "answered billing",
      "open billing",
    ]);
  });

  it("combines status and category", async () => {
    expect(
      subjects(await listQueue(testDb(), agent, { status: "open", category: "billing" })),
    ).toEqual(["open billing"]);
  });

  it("finds unclassified tickets", async () => {
    expect(subjects(await listQueue(testDb(), agent, { category: "unclassified" }))).toEqual([
      "open unclassified",
    ]);
  });

  it("returns nothing when no ticket matches", async () => {
    expect(await listQueue(testDb(), agent, { status: "drafted" })).toEqual([]);
  });

  it("is only for agents", async () => {
    const customer = await createUser();
    await expect(listQueue(testDb(), customer)).rejects.toThrow(AuthorizationError);
  });
});
