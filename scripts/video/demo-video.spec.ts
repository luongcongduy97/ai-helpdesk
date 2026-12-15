import { mkdirSync, writeFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";

/**
 * Records the demo video described in docs/video-script.md. Captions are
 * written from what actually appears on screen (for example the category the
 * AI chose), so the video never claims something that did not happen.
 * scripts/video/make-video.sh turns the recording into MP4 files.
 */
const OUT = "docs/video";
const SIZE = { width: 1280, height: 720 };
const REPO = "https://github.com/luongcongduy97/ai-helpdesk";

type Scene = { start: number; caption: string };

test("demo video", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: SIZE,
    // Playwright records the viewport at its own size (a larger size only adds a grey border).
    recordVideo: { dir: `${OUT}/raw`, size: SIZE },
  });
  // A visible mouse pointer, since screen recordings do not show the real one.
  await context.addInitScript(() => {
    const install = () => {
      const dot = document.createElement("div");
      Object.assign(dot.style, {
        position: "fixed",
        zIndex: "2147483647",
        width: "18px",
        height: "18px",
        marginLeft: "-9px",
        marginTop: "-9px",
        borderRadius: "50%",
        background: "rgba(37, 99, 235, 0.35)",
        border: "2px solid rgba(37, 99, 235, 0.9)",
        pointerEvents: "none",
        left: "-50px",
        top: "-50px",
        transition: "transform 120ms",
      });
      document.body.append(dot);
      const pos = JSON.parse(sessionStorage.getItem("__cursor") ?? "null");
      if (pos) Object.assign(dot.style, { left: `${pos[0]}px`, top: `${pos[1]}px` });
      document.addEventListener(
        "mousemove",
        (e) => {
          dot.style.left = `${e.clientX}px`;
          dot.style.top = `${e.clientY}px`;
          sessionStorage.setItem("__cursor", JSON.stringify([e.clientX, e.clientY]));
        },
        true,
      );
      document.addEventListener("mousedown", () => (dot.style.transform = "scale(0.6)"), true);
      document.addEventListener("mouseup", () => (dot.style.transform = "scale(1)"), true);
    };
    if (document.body) install();
    else document.addEventListener("DOMContentLoaded", install);
  });

  const page = await context.newPage();
  const t0 = performance.now();
  const scenes: Scene[] = [];
  const scene = (caption: string) =>
    scenes.push({ start: (performance.now() - t0) / 1000, caption });
  const wait = (ms: number) => page.waitForTimeout(ms);
  // Stretches spent waiting for the live site; make-video.sh plays them faster.
  const fast: { from: number; to: number; speed: number }[] = [];
  async function quickly(waitFor: () => Promise<unknown>, speed = 3) {
    const from = (performance.now() - t0) / 1000;
    await waitFor();
    fast.push({ from, to: (performance.now() - t0) / 1000, speed });
  }

  async function show(locator: Locator) {
    await locator.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
    await wait(600);
  }
  async function pointAt(locator: Locator) {
    await show(locator);
    const box = await locator.boundingBox();
    if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
    await wait(250);
  }
  async function click(locator: Locator) {
    await pointAt(locator);
    await locator.click();
  }
  async function signOut(p: Page) {
    await click(p.getByRole("button", { name: "Sign out" }));
    await quickly(() => expect(p.getByRole("button", { name: "Try as agent" })).toBeVisible());
  }

  // 1. Home page.
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Try as customer" })).toBeVisible();
  const trimStart = (performance.now() - t0) / 1000;
  scene("AI Helpdesk: AI drafts support replies, and a human approves every one.");
  await page.mouse.move(640, 600);
  await wait(4500);

  // 2. The customer sends a ticket.
  const subject = "Charged twice this month";
  const classifyScene = scenes.push({ start: (performance.now() - t0) / 1000, caption: "" }) - 1;
  await click(page.getByRole("button", { name: "Try as customer" }));
  await quickly(() => expect(page).toHaveURL(/\/tickets$/));
  await wait(800);
  await click(page.getByRole("link", { name: "New ticket" }));
  await quickly(() => expect(page.getByLabel("Subject")).toBeVisible());
  await click(page.getByLabel("Subject"));
  await page.getByLabel("Subject").pressSequentially(subject, { delay: 45 });
  await click(page.getByLabel("Describe your problem"));
  await page
    .getByLabel("Describe your problem")
    .pressSequentially(
      "I was charged twice for my Team plan this month. Can you refund one of the charges?",
      {
        delay: 18,
      },
    );
  await click(page.getByRole("button", { name: "Send request" }));
  await quickly(() => expect(page.getByRole("heading", { name: subject })).toBeVisible());
  const ticketPath = new URL(page.url()).pathname;
  await wait(2500);

  // 3. The agent opens the ticket and asks for a draft.
  scene(
    "The agent asks for a draft. The AI searches the help articles, writes a reply and cites its sources.",
  );
  await signOut(page);
  await click(page.getByRole("button", { name: "Try as agent" }));
  await quickly(() => expect(page.getByRole("heading", { name: "Ticket queue" })).toBeVisible());
  const link = page.locator(`a[href="/agent${ticketPath}"]`);
  const item = page.getByTestId("queue-item").filter({ has: link });
  await show(item);
  const badges = await item.innerText();
  await pointAt(item);
  await wait(1500);
  await click(link);
  await quickly(() => expect(page.getByRole("heading", { name: subject })).toBeVisible());
  const panel = page.getByRole("region", { name: "AI draft" });
  await click(panel.getByRole("button", { name: "Generate AI draft" }));
  const approve = panel.getByRole("button", { name: "Approve and send" });
  // The draft streams in; shown at double speed.
  await quickly(() => expect(approve).toBeVisible({ timeout: 60_000 }), 2);
  await show(panel.getByTestId("draft-body"));
  await wait(3500);
  const isSample = await panel.getByText("Sample response", { exact: true }).isVisible();

  // 4. Sources and AI steps.
  const steps = panel.getByRole("list", { name: "AI steps" });
  const hasSteps = await steps.isVisible();
  scene(
    hasSteps
      ? "The agent sees which help articles were used, and every tool step the AI took."
      : "The agent sees which help articles the draft is based on.",
  );
  if (hasSteps) {
    await pointAt(steps);
    await wait(2500);
  }
  const sources = panel.getByRole("link");
  for (let i = 0; i < Math.min(await sources.count(), 3); i++) {
    await pointAt(sources.nth(i));
    await wait(900);
  }
  await wait(1500);

  // 5. Edit and send.
  scene("Nothing reaches the customer until the agent approves the draft, or edits it as here.");
  await click(panel.getByRole("button", { name: "Edit" }));
  const editor = panel.getByLabel("Edit the reply");
  await click(editor);
  // Replace the greeting if the draft has one; otherwise add one. Never remove the answer.
  const hasGreeting = await editor.evaluate((el: HTMLTextAreaElement) => {
    const end = el.value.indexOf("\n");
    const first = end === -1 ? el.value : el.value.slice(0, end);
    const greeting = /^(hi|hello|hey|dear)\b[^.!?]{0,40}[,!]?$/i.test(first.trim());
    el.setSelectionRange(0, greeting ? first.length : 0);
    return greeting;
  });
  await wait(600);
  await page.keyboard.type(hasGreeting ? "Hi Casey," : "Hi Casey,\n\n", { delay: 70 });
  await wait(1200);
  await click(panel.getByRole("button", { name: "Send edited reply" }));
  await quickly(() => expect(panel.getByText("No draft yet.")).toBeVisible());
  await wait(1500);

  // 6. The customer sees the approved answer.
  scene("The customer only ever sees approved answers.");
  await signOut(page);
  await click(page.getByRole("button", { name: "Try as customer" }));
  await quickly(() => expect(page).toHaveURL(/\/tickets$/));
  await click(page.locator(`a[href="${ticketPath}"]`).first());
  // Next.js keeps earlier pages hidden in the DOM; only the visible copy counts.
  const answer = page.getByTestId("message").filter({ hasText: "Hi Casey,", visible: true });
  await quickly(() => expect(answer).toBeVisible());
  await show(answer);
  await wait(5000);

  // 7. README: security and evaluation.
  scene("Every route's permissions are tested, and so is prompt injection.");
  const security = page.getByRole("heading", { name: "Security", exact: true });
  await quickly(async () => {
    await page.goto(`${REPO}#security`);
    await expect(security).toBeVisible();
  });
  await security.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.mouse.wheel(0, -80);
  await wait(4500);
  scene("Classification was measured on 50 labelled tickets. It all runs on free tiers.");
  const evaluation = page.getByRole("heading", { name: "Evaluation", exact: true });
  await evaluation.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "start" }));
  await page.mouse.wheel(0, 380);
  await wait(5500);
  const end = (performance.now() - t0) / 1000;

  const category = badges.match(/\b(Billing|Bug|Feature request|Account|Other)\b/)?.[1];
  const priority = badges.match(/\b(Low|Medium|High) priority\b/)?.[0];
  scenes[classifyScene].caption = category
    ? `A customer sends a request. Behind the scenes, AI classifies it: ${category.toLowerCase()}${
        priority ? `, ${priority.toLowerCase()}` : ""
      }.`
    : "A customer sends a request. Behind the scenes, AI classifies it.";
  if (isSample) {
    const draftScene = scenes.find((s) => s.caption.startsWith("The agent asks"))!;
    draftScene.caption += " (Sample response: the free AI quota was used up.)";
  }

  await context.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    `${OUT}/scenes.json`,
    `${JSON.stringify(
      {
        video: await page.video()!.path(),
        trimStart,
        end,
        isSample,
        hasSteps,
        badges,
        scenes,
        fast,
      },
      null,
      2,
    )}\n`,
  );
});
