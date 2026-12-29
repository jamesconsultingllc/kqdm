import { existsSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const email = readFileSync("emails/satin-and-gold/Event email/event-anniversary-zeffy.html", "utf8");

test("the anniversary email uses published pictures and links to its web copy", () => {
  const pictures = [...email.matchAll(/src="([^"]+)"/g)].map(([, src]) => src);
  expect(pictures).toHaveLength(2);
  for (const src of pictures) {
    expect(src).toMatch(/^https:\/\/www\.kqdm\.org\/images\//);
    expect(existsSync(`public${new URL(src).pathname}`), src).toBe(true);
  }
  expect(email).toContain('href="https://www.kqdm.org/emails/20th-anniversary"');
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the web copy of the anniversary email is accessible and fits at 320 CSS pixels in ${colorScheme} mode`, async ({ page }) => {
    // The preview server ignores public/_headers, so apply its policy here.
    const policy = /^ {2}Content-Security-Policy: (.+?)\r?$/m.exec(readFileSync("public/_headers", "utf8"))![1];
    await page.route((url) => url.pathname.startsWith("/emails/"), async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": policy.replace("; upgrade-insecure-requests", "") } });
    });
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/emails/20th-anniversary.html");

    await expect(page.getByRole("heading", { level: 1, name: /20th Anniversary Celebration/ })).toBeVisible();
    expect(await page.evaluate(() => [...document.images].every(({ naturalWidth }) => naturalWidth > 0))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => ({ id, target })))).toEqual([]);
  });
}
