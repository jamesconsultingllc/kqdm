import { readFileSync } from "node:fs";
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

const widgetScript = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
test.beforeEach(async ({ page }) => {
  // Tests never load the live Zeffy forms.
  await page.route("https://www.zeffy.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><html lang="en"><title>Form</title><button>Continue</button></html>' }));
  await page.route("https://challenges.cloudflare.com/**", (route) => {
    if (route.request().url() !== widgetScript) return route.abort();
    return route.fulfill({
      contentType: "application/javascript",
      body: `(() => {
        let button, sequence = 0;
        window.turnstile = {
          render(container, options) {
            if (options.sitekey !== "synthetic-site-key" || options.action !== "contact" ||
                options["response-field"] !== false || options.size !== "compact") throw Error("Unexpected widget");
            button = document.createElement("button");
            button.type = "button";
            button.textContent = "Verify (test)";
            button.style.cssText = "width:150px;height:140px;border:1px solid currentColor";
            button.onclick = () => {
              button.textContent = "Verified (test)";
              options.callback("proof-" + ++sequence);
            };
            container.append(button);
            return "contact-test";
          },
          reset(id) { if (id === "contact-test") button.textContent = "Verify (test)"; },
          remove(id) { if (id === "contact-test") button.remove(); }
        };
      })()`,
    });
  });
});

test("keyboard users can correct, retry and reset a contact message", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const proofs: string[] = [];
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/contact", async (route) => {
    proofs.push(route.request().postDataJSON()["cf-turnstile-response"]);
    if (proofs.length === 1) {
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
  const verify = page.getByRole("button", { name: "Verify (test)" });
  await expect(verify).toBeFocused();
  await page.keyboard.press("Space");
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
  await expect(alert).toContainText(/couldn’t confirm.*verification again.*phone or email/);
  await expect(submit).toBeFocused();
  await expect(submit).toBeInViewport({ ratio: 1 });
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(choices.first()).toBeChecked();
  await expect(message).toHaveValue("When is the next service?");
  await checkAccessibility(page);

  await page.keyboard.press("Shift+Tab");
  await expect(verify).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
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
  expect(proofs).toEqual(["proof-1", "proof-2"]);
});

test("verification failure is announced and can be retried without re-entering a message", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route(widgetScript, (route) => route.abort(), { times: 1 });
  let submissions = 0;
  await page.route("**/api/contact", (route) => {
    submissions++;
    return route.fulfill({ status: 403, json: { error: "Forbidden" } });
  });
  await page.goto("/contact");
  const group = page.getByRole("group", { name: /Verification/ });
  const retry = page.getByRole("button", { name: "Retry verification" });
  const submit = page.getByRole("button", { name: "Send message" });
  await expect(group).toHaveAccessibleDescription(/unavailable.*phone or email/);
  await checkLinkTargets(retry);
  await retry.hover();
  await checkAccessibility(page);

  await page.getByLabel(/First name/).fill("Ana");
  await page.getByLabel(/Last name/).fill("Rivera");
  await page.getByRole("textbox", { name: /Email/ }).fill("visitor@example.org");
  await page.getByRole("checkbox").first().check();
  const message = page.getByRole("textbox", { name: /Message/ });
  await message.fill("Please send directions.");
  await submit.press("Enter");
  await expect(group).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(retry).toBeFocused();
  let finishReload!: () => void;
  const reloading = new Promise<void>((resolve) => { finishReload = resolve; });
  await page.route(widgetScript, async (route) => {
    await reloading;
    await route.fallback();
  }, { times: 1 });
  try {
    await page.keyboard.press("Enter");
    await expect(group.getByRole("status")).toHaveText(/Loading verification/);
    await expect(retry).toBeFocused();
    await expect(retry).toBeDisabled();
    await expect(retry).toBeInViewport({ ratio: 1 });
  } finally {
    finishReload();
  }
  await expect(group).toBeFocused();
  const verify = page.getByRole("button", { name: "Verify (test)" });
  await expect(verify).toBeVisible();
  expect(submissions).toBe(0);
  await page.keyboard.press("Tab");
  await expect(verify).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("couldn’t verify");
  await expect(submit).toBeFocused();
  await expect(submit).toBeInViewport({ ratio: 1 });
  await expect(message).toHaveValue("Please send directions.");
  await checkAccessibility(page);
  await page.keyboard.press("Enter");
  await expect(group).toBeFocused();
  await expect(group).toHaveAccessibleDescription(/Complete verification, then select Send message/);
  await expect(group).toBeInViewport({ ratio: 1 });
  expect(submissions).toBe(1);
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
  await stubDonationForm(page);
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
  await expect(page.getByRole("link", { name: "Give on Zeffy" })).toBeFocused();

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
  await expect(page.getByRole("button", { name: "Verify (test)" })).toBeVisible();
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

// Tests never load the live donation form.
const stubDonationForm = (page: Page) =>
  page.route("https://www.zeffy.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><html lang="en"><title>Donate</title><button>Continue</button></html>' }));

test("the donation form fits the page at 320 CSS pixels", async ({ page }) => {
  await stubDonationForm(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/give");
  const form = page.locator('iframe[title="Donation form from Zeffy"]');
  await form.scrollIntoViewIfNeeded();
  await expect(form.contentFrame().getByRole("button", { name: "Continue" })).toBeVisible();
  const box = (await form.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await checkAccessibility(page);
});

test("the production headers let the donation form load and take wallet payments", async ({ page }) => {
  // The preview server ignores public/_headers, so apply the site-wide rule here.
  const rule = readFileSync("public/_headers", "utf8").split(/^\/\*\r?\n/m)[1];
  const headers = Object.fromEntries(
    [...rule.matchAll(/^ {2}([\w-]+): (.+?)\r?$/gm)].map(([, name, value]) => [name.toLowerCase(), value]));
  expect(headers).toHaveProperty("content-security-policy");
  expect(headers).toHaveProperty("permissions-policy");
  await stubDonationForm(page);
  await page.route("**/give", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), ...headers } });
  });
  await page.goto("/give");
  const form = page.locator('iframe[title="Donation form from Zeffy"]');
  await form.scrollIntoViewIfNeeded();
  const button = form.contentFrame().getByRole("button", { name: "Continue" });
  await expect(button).toBeVisible();
  expect(await button.evaluate(() =>
    (document as Document & { featurePolicy: { allowsFeature(name: string): boolean } }).featurePolicy.allowsFeature("payment"))).toBe(true);
});

test("Give on Zeffy and the footer links use light keyboard outlines on dark backgrounds", async ({ page }) => {
  await stubDonationForm(page);
  await page.goto("/give");
  const link = page.getByRole("link", { name: "Give on Zeffy" });
  await page.getByRole("navigation").getByRole("link", { name: "Give", exact: true }).press("Tab");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  const panel = link.locator("..");
  await expect(link).toHaveCSS("outline-color", await panel.evaluate((node) => getComputedStyle(node).color));
  await checkAccessibility(page);

  // The donation form sits between the link and the footer, and the keyboard passes through it.
  await page.keyboard.press("Tab");
  await expect(page.frameLocator('iframe[title="Donation form from Zeffy"]').getByRole("button", { name: "Continue" })).toBeFocused();
  await page.keyboard.press("Tab");
  const footer = page.getByRole("contentinfo");
  const firstLink = footer.getByRole("link").first();
  await expect(firstLink).toBeFocused();
  await expect(firstLink).toHaveCSS("outline-color", await footer.evaluate((node) => getComputedStyle(node).color));
  await checkLinkTargets(page.getByRole("navigation").or(footer).getByRole("link"));
});

test("page links in the content and footer move keyboard focus to the new page heading", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: /Join us this Sunday/ }).press("Enter");
  await expect(page).toHaveURL(/\/services$/);
  const services = page.getByRole("heading", { level: 1 });
  await expect(services).toBeFocused();
  await checkUnobscured(services);

  await page.goto("/about");
  await page.getByRole("main").getByRole("link", { name: /Statement of Faith/ }).press("Enter");
  await expect(page).toHaveURL(/\/statement-of-faith$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

  await page.getByRole("contentinfo").getByRole("link", { name: "Events", exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/events$/);
  const events = page.getByRole("heading", { level: 1 });
  await expect(events).toBeFocused();
  await expect(events).toHaveCSS("outline-style", "solid");
});

test("footer section links move keyboard focus to the content, even on repeat activation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await stubDonationForm(page);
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
      const next = section === "#values" ? footer.getByRole("link").first() : page.locator("#ministries a").first();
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
  const link = page.locator(`a[href="${event.description}"]`);
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("target", "_blank");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await checkAccessibility(page);
});
