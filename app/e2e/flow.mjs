// Click-through of both flows against the web build in demo mode.
// Usage: npx expo start --web   then   node e2e/flow.mjs [baseUrl] [screenshotDir]
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

// require() also finds a globally installed Playwright.
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] ?? 'http://localhost:8081';
const out = process.argv[3] ?? 'e2e/screens';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'en-US',
  timezoneId: 'Asia/Yerevan',
});
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));

let n = 0;
const shot = async (name) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png` });
};
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: `${out}/FAIL-${name.replace(/\W+/g, '-')}.png` });
    throw e;
  }
};
const tid = (id) => page.getByTestId(id).last();
const tab = (name) => page.getByRole('tab', { name }).last();

try {
  await step('explore loads with venues', async () => {
    await page.goto(base);
    await page.getByText('Find a pitch').waitFor();
    await page.getByText('8 venues').waitFor();
    await shot('explore');
  });

  await step('filter by day and hour', async () => {
    await page.locator('[data-testid^="day-"]').nth(2).click();
    await tid('hour-21').click();
    await page.getByText(/Free 21:00/).first().waitFor();
    await shot('explore-filtered');
  });

  await step('open venue and pick a slot', async () => {
    await page.getByText(/Free 21:00/).first().click();
    await page.getByText('Start time').waitFor();
    await tid('book').waitFor();
    await shot('venue');
  });

  await step('sign in on first booking', async () => {
    await tid('book').click();
    await tid('phone').fill('91234567');
    await tid('send-code').click();
    await shot('sign-in-code');
    await tid('code').fill('0000');
    await tid('verify').click();
    await page.getByText('That code is not right').waitFor();
    await tid('code').fill('1234');
    await tid('verify').click();
    await tid('name').fill('Aram');
    await tid('save-name').click();
    await page.getByText('Repeat weekly').waitFor();
  });

  await step('confirm a 4-week series', async () => {
    await tid('weeks-4').click();
    await shot('confirm');
    await tid('confirm').click();
    await page.getByText('Split the cost').waitFor();
    await page.getByText('4 games booked').waitFor();
    await shot('booking');
  });

  await step('my games lists the series', async () => {
    await page.goBack();
    await page.getByText('Upcoming · 4').waitFor();
    await shot('my-games');
  });

  await step('cancel one game', async () => {
    await page.getByText('Weekly game').first().click();
    await tid('cancel').click();
    await tid('cancel-one').click();
    await page.getByText('Cancelled').first().waitFor();
    await page.goBack();
    await page.getByText('Upcoming · 3').waitFor();
  });

  await step('request a pitch at a venue that confirms by hand', async () => {
    await tab('Pitches').click();
    await page.getByRole('button', { name: /^Arabkir Fives/ }).click();
    await tid('book').click();
    await page.getByText('Venue confirms each request').last().waitFor();
    await tid('confirm').click();
    await page.getByText('Request sent').waitFor();
    await page.getByText('Waiting for the venue').last().waitFor();
    await shot('booking-pending');
    await page.goBack();
  });

  await step('switch to owner mode with a sample venue', async () => {
    await tab('Profile').click();
    await page.getByRole('switch').click();
    await tab('My venue').click();
    await tid('try-sample').click();
    await page.getByText('Requests · 1').waitFor();
    await shot('owner-requests');
  });

  await step('owner confirms the request', async () => {
    await page.locator('[data-testid^="accept-"]').click();
    await page.getByText('Requests · 1').waitFor({ state: 'detached' });
    await page.locator('[data-testid^="free-"]').first().waitFor();
    await shot('owner-calendar');
  });

  await step('owner adds a weekly regular by hand', async () => {
    // The strip starts at yesterday; use tomorrow so the run does not depend on the time of day.
    await page.locator('[data-testid^="day-"]').nth(2).click();
    await page.locator('[data-testid^="free-"]:not([aria-disabled="true"])').first().click();
    await tid('customer-name').fill('Tigran (regular)');
    await shot('owner-manual');
    await tid('save-manual').click();
    await page.getByText('Tigran (regular)').first().waitFor();
    await shot('owner-calendar-after');
  });

  await step('owner edits venue and pitch', async () => {
    await tab('My venue').click();
    await page.getByText('Add pitch').waitFor();
    await shot('owner-venue');
    await tid('add-pitch').click();
    await tid('save-pitch').click();
    await page.getByText('Fill in this field').waitFor();
    await tid('pitch-name').fill('New cage');
    await tid('pitch-price').fill('14000');
    await shot('owner-pitch-form');
    await tid('save-pitch').click();
    await page.getByRole('button', { name: 'New cage, Edit' }).waitFor();
  });

  await step('player sees the request confirmed', async () => {
    await tab('Profile').click();
    await page.getByRole('switch').click();
    await page.getByRole('tab', { name: 'My games' }).click();
    await page.getByRole('button', { name: /^Arabkir Fives/ }).getByText('Confirmed').waitFor();
    await shot('my-games-confirmed');
  });

  await step('Armenian and Russian render', async () => {
    await tab('Profile').click();
    await tid('lang-hy').click();
    await tab('Դաշտեր').click();
    await page.getByText('Գտիր դաշտ').waitFor();
    await shot('explore-hy');
    await tab('Պրոֆիլ').click();
    await tid('lang-ru').click();
    await tab('Поля').click();
    await page.getByText('Найти поле').waitFor();
    await shot('explore-ru');
  });
} finally {
  if (problems.length) console.log('\nBrowser problems:\n' + [...new Set(problems)].join('\n'));
  await browser.close();
}
