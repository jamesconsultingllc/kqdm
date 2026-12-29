import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

test("the newsletter form loads under the production policy and fits at 320 CSS pixels", async ({ page }) => {
  // Never load the live form: a submission would add a real contact.
  await page.route("https://www.zeffy.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><html lang="en"><title>Sign up</title><button>Submit</button></html>' }));
  // The preview server ignores public/_headers, so apply its policy here.
  const policy = /^ {2}Content-Security-Policy: (.+?)\r?$/m.exec(readFileSync("public/_headers", "utf8"))![1];
  await page.route((url) => url.pathname === "/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": policy } });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");

  const section = page.getByRole("region", { name: "Stay connected" });
  const form = section.locator('iframe[title="Newsletter signup form from Zeffy"]');
  await form.scrollIntoViewIfNeeded();
  const submit = form.contentFrame().getByRole("button", { name: "Submit" });
  await expect(submit).toBeVisible();

  // The keyboard goes from the fallback link into the form, then on to the footer links.
  await section.getByRole("link", { name: "Open the form in a new tab" }).focus();
  await page.keyboard.press("Tab");
  await expect(submit).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "About Us" })).toBeFocused();

  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => ({ id, target })))).toEqual([]);
});
