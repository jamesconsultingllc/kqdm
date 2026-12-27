import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function checkAccessibility(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.flatMap(({ id, nodes }) =>
    nodes.map(({ target, failureSummary }) => ({ id, target, failureSummary })))).toEqual([]);
}

async function checkLinkTargets(links: Locator) {
  await expect(links.first()).toBeVisible();
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(24);
    expect(box?.height).toBeGreaterThanOrEqual(24);
  }
}

async function checkUnobscured(target: Locator) {
  await expect.poll(() => target.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  })).toBe(true);
}

test.use({ reducedMotion: "reduce" });

test("keyboard users can correct, retry and reset a contact message", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  let attempts = 0;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/contact", async (route) => {
    if (++attempts === 1) {
      await pending;
      await route.fulfill({ status: 503, json: { error: "Unavailable" } });
    } else {
      await route.fulfill({ json: { ok: true } });
    }
  });
  await page.goto("/contact");
  const first = page.getByLabel("First name", { exact: false });
  const submit = page.getByRole("button", { name: "Send message" });
  await submit.press("Enter");
  await expect(first).toBeFocused();
  await expect(first).toHaveAccessibleDescription("Please enter your first name.");
  await checkAccessibility(page);

  await first.fill("Ana");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Last name", { exact: false })).toBeFocused();
  await page.keyboard.type("Rivera");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: /Email/ })).toBeFocused();
  await page.keyboard.type("visitor@example.org");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Phone (optional)")).toBeFocused();
  const choices = page.getByRole("checkbox");
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    await expect(choices.nth(i)).toBeFocused();
    if (i === 0) await page.keyboard.press("Space");
  }
  await page.keyboard.press("Tab");
  const message = page.getByRole("textbox", { name: /Message/ });
  await expect(message).toBeFocused();
  await page.keyboard.type("When is the next service?");
  await page.keyboard.press("Tab");
  await expect(submit).toBeFocused();
  await page.keyboard.press("Enter");
  try {
    await expect(page.getByRole("status").filter({ hasText: "Sending your message" })).toHaveCount(1);
    await expect(page.getByRole("button", { name: /Sending/ })).toBeFocused();
    await checkAccessibility(page);
  } finally {
    release();
  }
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Please try again");
  await expect(submit).toBeFocused();
  await expect(submit).toBeInViewport({ ratio: 1 });
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(choices.first()).toBeChecked();
  await expect(message).toHaveValue("When is the next service?");
  await checkAccessibility(page);

  await page.keyboard.press("Enter");
  const confirmation = page.getByRole("heading", { name: /Thank you/ });
  await expect(confirmation).toBeFocused();
  await expect(confirmation).toHaveAccessibleDescription(/Your message has been sent/);
  await checkAccessibility(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Send another message" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(first).toBeFocused();
  await expect(first).toHaveValue("");
  await expect(message).toHaveValue("");
  expect(attempts).toBe(2);
});

test("the mobile menu keeps its last link reachable and uncovers the next focused contact link", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 350 });
  await page.goto("/contact");
  const nav = page.getByRole("navigation");
  const toggle = nav.getByRole("button");
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-controls", "mobile-navigation");
  await expect(page.locator("#mobile-navigation")).toBeVisible();
  await nav.getByRole("link", { name: "Home" }).press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(await toggle.evaluate((button) => {
    const panel = button.getAttribute("aria-controls");
    return !panel || !!document.getElementById(panel);
  })).toBe(true);
  await page.keyboard.press("Enter");
  await nav.getByRole("link", { name: "Contact Us" }).press("Tab");
  const give = nav.getByRole("link", { name: "Give", exact: true });
  await expect(give).toBeFocused();
  await expect(give).toBeInViewport();

  await page.keyboard.press("Tab");
  const phone = page.locator('main a[href^="tel:"]');
  await expect(phone).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await checkUnobscured(phone);
});

test("mobile keyboard navigation focuses the destination before its first link", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 550 });
  await page.goto("/give");
  const nav = page.getByRole("navigation");
  const toggle = nav.getByRole("button");
  await expect(page.getByRole("heading", { level: 1 })).not.toBeFocused();
  await toggle.press("Enter");
  await nav.getByRole("link", { name: "Contact Us" }).press("Enter");
  await expect(page).toHaveURL(/\/contact$/);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const heading = page.getByRole("heading", { level: 1, name: /Contact Us/ });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect(heading).toHaveCSS("outline-style", "solid");
  await checkUnobscured(heading);
  await page.keyboard.press("Tab");
  await expect(page.locator('main a[href^="tel:"]')).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(/\/give$/);
  const give = page.getByRole("heading", { level: 1, name: /Generosity/ });
  await expect(give).toBeFocused();
  await expect(give).toBeInViewport({ ratio: 1 });
  await checkUnobscured(give);
  await expect(page).toHaveTitle(/Give.*Kings & Queens/);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Give Online" })).toBeFocused();

  await page.goForward();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
  await checkUnobscured(heading);
  await expect(page).toHaveTitle(/Contact Us.*Kings & Queens/);
});

test("the first Tab offers a visible shortcut past the shared navigation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/contact");
  const skip = page.getByRole("link", { name: /Skip to (main )?content/i });
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport({ ratio: 1 });
  await checkUnobscured(skip);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.locator('main a[href^="tel:"]')).toBeFocused();
});

test("the contact form reflows at 320 CSS pixels", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/contact");
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await checkLinkTargets(page.locator('main a[href^="tel:"], main a[href^="mailto:"]'));
  await checkAccessibility(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("ministry contact links stay legible on hover and have room to click", async ({ page }) => {
  await page.goto("/services");
  const links = page.getByRole("link", { name: /Contact Us to Learn More/ });
  await links.first().hover();
  await checkAccessibility(page);
  await checkLinkTargets(links);
});

test("the empty calendar has a usable contact link on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("**/api/events", (route) => route.fulfill({ json: { events: [] } }));
  await page.goto("/events");
  const link = page.getByRole("main").getByRole("link", { name: "contact us" });
  await link.hover();
  await page.evaluate(() => document.fonts.ready);
  await checkLinkTargets(link);
  await checkAccessibility(page);
});

test("Give Online and the footer links use light keyboard outlines on dark backgrounds", async ({ page }) => {
  await page.goto("/give");
  const link = page.getByRole("link", { name: "Give Online" });
  await page.getByRole("navigation").getByRole("link", { name: "Give", exact: true }).press("Tab");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  const card = page.getByRole("article").filter({ has: link });
  await expect(link).toHaveCSS("outline-color", await card.evaluate((node) => getComputedStyle(node).color));
  await checkAccessibility(page);

  await page.keyboard.press("Tab");
  const footer = page.getByRole("contentinfo");
  const firstLink = footer.getByRole("link").first();
  await expect(firstLink).toBeFocused();
  await expect(firstLink).toHaveCSS("outline-color", await footer.evaluate((node) => getComputedStyle(node).color));
  await checkLinkTargets(page.getByRole("navigation").or(footer).getByRole("link"));
});

test("footer section links move keyboard focus to the content, even on repeat activation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/give");
  const footer = page.getByRole("contentinfo");
  for (const [link, section] of [["Core Values", "#values"], ["Ministries", "#ministries"]]) {
    for (let i = 0; i < 2; i++) {
      await footer.getByRole("link", { name: link, exact: true }).press("Enter");
      const heading = page.locator(section).getByRole("heading", { level: 2 });
      await expect(heading).toBeFocused();
      await expect(heading).toHaveCSS("outline-style", "solid");
      await checkUnobscured(heading);
      await page.keyboard.press("Tab");
      const next = section === "#values" ? footer.getByRole("link", { name: "About Us" }) : page.locator("#ministries a").first();
      await expect(next).toBeFocused();
      await checkUnobscured(next);
    }
  }
});

test("long titles, locations and registration URLs fit the calendar at 320 CSS pixels", async ({ page }) => {
  const event = {
    id: "1", date: "2099-01-01", endDate: "2099-01-01", startTime: null, endTime: null, repeats: null, imageUrl: null,
    title: "Community".repeat(10), location: { name: "Hall", address: "Park".repeat(30) },
    description: `https://example.org/register/${"a".repeat(150)}`,
  };
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("**/api/events", (route) => route.fulfill({ json: { events: [event] } }));
  await page.goto("/events");
  await expect(page.getByText(event.description)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await checkAccessibility(page);
});
