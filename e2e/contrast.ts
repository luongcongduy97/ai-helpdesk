import type { Page } from "@playwright/test";

export type ContrastProblem = {
  text: string;
  ratio: number;
  required: number;
  fg: string;
  bg: string;
};

/**
 * Every visible text on the page checked against WCAG 2.2 AA contrast
 * (4.5:1, or 3:1 for large text). Colours are resolved through a canvas, so
 * any CSS colour format (Tailwind 4 uses oklch) works; semi-transparent
 * backgrounds are composited up to the page background. Disabled and
 * faded elements are skipped, as WCAG allows.
 */
export async function contrastProblems(page: Page): Promise<ContrastProblem[]> {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    type Rgba = [number, number, number, number];
    const toRgba = (color: string): Rgba => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top: Rgba, under: Rgba): Rgba => {
      const a = top[3];
      return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1) as Rgba;
    };
    const luminance = ([r, g, b]: Rgba) => {
      const lin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const pageBg = toRgba(getComputedStyle(document.body).backgroundColor);
    const background = (el: Element): Rgba => {
      const layers: Rgba[] = [];
      for (let node: Element | null = el; node; node = node.parentElement) {
        const bg = toRgba(getComputedStyle(node).backgroundColor);
        if (bg[3] > 0) layers.push(bg);
        if (bg[3] === 1) break;
      }
      return layers.reduceRight<Rgba>((under, top) => over(top, under), pageBg);
    };
    const faded = (el: Element) => {
      for (let node: Element | null = el; node; node = node.parentElement) {
        if (Number(getComputedStyle(node).opacity) < 1) return true;
        if (node.matches(":disabled, [aria-disabled='true']")) return true;
      }
      return false;
    };
    const css = (c: Rgba) => `rgb(${c.slice(0, 3).join(" ")})`;

    const problems: ContrastProblem[] = [];
    for (const el of document.body.querySelectorAll("*")) {
      const text = [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? "")
        .join("")
        .trim();
      if (!text || ["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "OPTION"].includes(el.tagName))
        continue;
      if (el.closest("nextjs-portal, [aria-hidden='true'], [hidden]")) continue;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      if (faded(el)) continue;
      const style = getComputedStyle(el);
      const bg = background(el);
      const fg = over(toRgba(style.color), bg);
      const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const required = large ? 3 : 4.5;
      if (ratio < required) {
        problems.push({
          text: text.slice(0, 60),
          ratio: Math.round(ratio * 100) / 100,
          required,
          fg: css(fg),
          bg: css(bg),
        });
      }
    }
    return problems;
  });
}
