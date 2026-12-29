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

const outlookTemplates = [
  ["Internal email/internal-outlook", "Internal email/internal"],
  ["External email/external-outlook", "External email/external"],
  ["Event email/event-outlook", "Event email/event-blank"],
];

for (const [file, original] of outlookTemplates) {
  test(`the Outlook template ${file} uses published pictures and hides no placeholders`, () => {
    const template = readFileSync(`emails/satin-and-gold/${file}.html`, "utf8");
    const pictures = [...template.matchAll(/src="([^"]+)"/g)].map(([, src]) => src);
    expect(pictures).toHaveLength(2);
    for (const src of pictures) {
      expect(src).toMatch(/^https:\/\/www\.kqdm\.org\/images\//);
      expect(existsSync(`public${new URL(src).pathname}`), src).toBe(true);
    }
    // Outlook does not show hidden text or link addresses while someone fills in the template.
    expect(template).not.toContain("display:none");
    expect(/<title>(.*)<\/title>/.exec(template)![1]).not.toContain("[");
    for (const [, href] of template.matchAll(/href="([^"]*)"/g)) expect(href).toMatch(/^(https:|mailto:|tel:)[^[]+$/);

    // Remove only the intended differences, then the rest must match the original exactly.
    const body = (html: string) => /<body[^>]*>([\s\S]*)<\/body>/.exec(html)![1].trim();
    const originalBody = body(readFileSync(`emails/satin-and-gold/${original}.html`, "utf8"))
      .replace(/^<div style="display:none.*<\/div>\r?\n/, "")
      .replace(/ class="[^"]*"/g, "")
      .replaceAll('src="images/', 'src="https://www.kqdm.org/images/')
      .replaceAll('href="[LINK]"', 'href="https://www.kqdm.org"')
      .replace(/You are getting this email because .*?>Unsubscribe<\/a>/, "Prefer not to get these emails? Reply and let us know.");
    expect(body(template).replace(/ width="600" height="\d+"/g, ' width="600"')).toBe(originalBody);
  });
}

for (const [file] of outlookTemplates) {
  const zeffyFile = file.replace("-outlook", "-zeffy");
  test(`the Zeffy template ${zeffyFile} is ready to paste and says the same as the Outlook one`, () => {
    const read = (name: string) => readFileSync(`emails/satin-and-gold/${name}.html`, "utf8");
    const template = read(zeffyFile);
    // Zeffy uses only what is inside <body>, with inline styling, and shows no hidden text while someone fills it in.
    expect(template).toMatch(/^<table /);
    expect(template).not.toMatch(/<(html|head|body|style|script)\b|\sclass=|display:none/);
    for (const [table] of template.matchAll(/<table\b[^>]*>/g)) expect(table).toContain("border-collapse:");

    // Make only the intended changes to the Outlook version, then the rest must match exactly.
    // Zeffy adds its own unsubscribe link, and the whole button is the link, not only its words.
    const outlookBody = /<body[^>]*>([\s\S]*)<\/body>/.exec(read(file))![1]
      .replace(/<p [^>]*>Prefer not to get these emails\? Reply and let us know\.<\/p>/, "")
      .replace(/;padding:([^;"]+)"><a href="([^"]*)" style="/g, ';mso-padding-alt:$1"><a href="$2" style="display:inline-block;padding:$1;')
      .replace(/<table\b[^>]*>/g, (table) => {
        if (table.includes("border-collapse")) return table;
        return table.includes('style="')
          ? table.replace('style="', 'style="border-collapse:collapse;')
          : table.replace(">", ' style="border-collapse:collapse">');
      });
    expect(template.trim()).toBe(outlookBody.trim());
  });
}

test("every email picture has its real proportions, because classic Outlook stretches one without a height", async ({ page }) => {
  for (const file of ["Event email/event-anniversary-zeffy", ...outlookTemplates.flatMap(([name]) => [name, name.replace("-outlook", "-zeffy")])]) {
    const html = readFileSync(`emails/satin-and-gold/${file}.html`, "utf8");
    const pictures = [...html.matchAll(/<img src="([^"]+)" width="600" height="(\d+)"/g)];
    expect(pictures, file).toHaveLength(2);
    for (const [, src, height] of pictures) {
      await page.goto(new URL(src).pathname);
      const ratio = await page.evaluate(() => document.images[0].naturalHeight / document.images[0].naturalWidth);
      expect(Math.abs(600 * ratio - Number(height)), src).toBeLessThan(1);
    }
  }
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
