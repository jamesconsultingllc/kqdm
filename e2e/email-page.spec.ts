import { existsSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const email = readFileSync("emails/satin-and-gold/Event email/event-anniversary-zeffy.html", "utf8");
const webCopy = readFileSync("public/emails/20th-anniversary.html", "utf8");

test("the anniversary email uses published pictures and links to its web copy", () => {
  const pictures = [...email.matchAll(/src="([^"]+)"/g)].map(([, src]) => src);
  expect(pictures).toHaveLength(2);
  for (const src of pictures) {
    expect(src).toMatch(/^https:\/\/www\.kqdm\.org\/images\//);
    expect(existsSync(`public${new URL(src).pathname}`), src).toBe(true);
  }
  expect(email).toContain('href="https://www.kqdm.org/emails/20th-anniversary"');
  // Classic Outlook stretches a picture that has no height.
  expect(email.match(/<img [^>]*width="600" height="\d+"/g)).toHaveLength(2);
});

test("the anniversary email and its web copy show the same event details", () => {
  // Remove only the intended differences, then the rest must match exactly.
  const emailBody = email
    .replace(/^<div style="display:none.*<\/div>\r?\n/, "")
    .replace(/<tr>.*>View in browser<.*<\/tr>\r?\n/, "")
    .replaceAll("https://www.kqdm.org/images/", "/images/");
  const webBody = /<main>([\s\S]*)<\/main>/.exec(webCopy)![1]
    .replace(/<h1 style="margin:0">(.*?)<\/h1>/, "$1")
    .replace(/ class="[^"]*"/g, "");
  expect(webBody.trim()).toBe(emailBody.trim());

  expect(emailBody).toContain(">January 10, 2027<");
  expect(emailBody).toContain(">Sunday<");
  expect(emailBody).toContain(">At 10:00 AM<");
  // The event is not at the ministry's own address, which stays in the footer.
  expect(emailBody).toContain("3901 W Arkansas Ln #107<br>Arlington, TX 76016");
  expect(emailBody).toContain("3806 Park Valley Ct, Arlington, TX 76017");
  const directions = /href="(https:\/\/www\.google\.com\/maps\/[^"]+)"/.exec(emailBody)![1].replaceAll("&amp;", "&");
  expect(new URL(directions).searchParams.get("destination")).toBe("3901 W Arkansas Ln #107, Arlington, TX 76016");
});

for (const file of ["Internal email/internal", "External email/external", "Event email/event"]) {
  test(`the Outlook template ${file} uses published pictures and hides no placeholders`, () => {
    const template = readFileSync(`emails/satin-and-gold/${file}-outlook.html`, "utf8");
    const pictures = [...template.matchAll(/src="([^"]+)"/g)].map(([, src]) => src);
    expect(pictures).toHaveLength(2);
    for (const src of pictures) {
      expect(src).toMatch(/^https:\/\/www\.kqdm\.org\/images\//);
      expect(existsSync(`public${new URL(src).pathname}`), src).toBe(true);
    }
    // Classic Outlook stretches a picture that has no height.
    expect(template.match(/<img [^>]*width="600" height="\d+"/g)).toHaveLength(2);
    // Outlook does not show hidden text or link addresses while someone fills in the template.
    expect(template).not.toContain("display:none");
    for (const [, href] of template.matchAll(/href="([^"]*)"/g)) expect(href).toMatch(/^(https:|mailto:|tel:)[^[]+$/);
  });
}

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
    // The whole button is the link, not only its words.
    const button = await page.getByRole("link", { name: "Get directions" }).boundingBox();
    expect(button!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => [...document.images].every(({ naturalWidth }) => naturalWidth > 0))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => ({ id, target })))).toEqual([]);
  });
}
