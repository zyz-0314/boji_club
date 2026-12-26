import { chromium } from 'playwright-core';

const BASE = 'http://localhost:1421';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'D:/Boji Club/.impeccable/review';
const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function shot(name, { width, height, route, theme = 'light', lang = 'zh', mobile = false, fullPage = false, beforeShot }) {
  const context = await browser.newContext(
    mobile
      ? { viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: MOBILE_UA }
      : { viewport: { width, height }, deviceScaleFactor: 1 },
  );
  await context.addInitScript(
    ([t, l]) => {
      localStorage.setItem('boji.theme', t);
      localStorage.setItem('boji.language', l);
    },
    [theme, lang],
  );
  const page = await context.newPage();
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  if (route.startsWith('/charts')) {
    await page.waitForSelector('canvas', { timeout: 10000 });
    await page.waitForTimeout(500);
  }
  if (beforeShot) await beforeShot(page);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  await context.close();
  console.log(name, width, height, route, theme, lang);
}

const mobile = { width: 375, height: 812, mobile: true };
const desktop = { width: 1440, height: 1000 };

await shot('mobile', { ...mobile, route: '/' });
await shot('desktop', { ...desktop, route: '/' });
await shot('charts-desktop', { ...desktop, route: '/charts' });
await shot('settings-mobile', { ...mobile, route: '/settings' });
await shot('dark-mobile', { ...mobile, route: '/', theme: 'dark' });
await shot('race-mobile', { ...mobile, route: '/race/a-running-race-half' });
await shot('activity-mobile', { ...mobile, route: '/activity/a-running-easy' });
await shot('en-mobile', { ...mobile, route: '/', lang: 'en' });
await shot('history-mobile', { ...mobile, route: '/history' });
await shot('plans-mobile', { ...mobile, route: '/plans' });
await shot('form-mobile', { ...mobile, route: '/add/running?kind=training' });
await shot('chat-mobile', { ...mobile, route: '/chat' });
await shot('import-mobile', { ...mobile, route: '/import' });
await shot('charts-mobile', { ...mobile, route: '/charts' });
await shot('plan-detail-mobile', { ...mobile, route: '/plans/plan-1' });
await shot('onboarding-mobile', { ...mobile, route: '/onboarding' });
await shot('dark-settings-mobile', { ...mobile, route: '/settings', theme: 'dark' });
await shot('record-sheet-mobile', {
  ...mobile,
  route: '/',
  beforeShot: async (page) => {
    await page.click('button[aria-label="记录"]');
    await page.waitForTimeout(300);
  },
});
await shot('settings-full', { ...mobile, route: '/settings', fullPage: true });

await browser.close();
