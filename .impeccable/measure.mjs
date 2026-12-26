import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
});
await context.addInitScript(() => {
  localStorage.setItem('boji.theme', 'light');
  localStorage.setItem('boji.language', 'zh');
});
const page = await context.newPage();

await page.goto('http://localhost:1420/settings', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
const toggle = await page.locator('[role="switch"]').first().boundingBox();

await page.goto('http://localhost:1420/activity/a-running-easy', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
const back = await page.locator('button[aria-label="返回"]').boundingBox();
const edit = await page.locator('button[aria-label="编辑"]').boundingBox();

await page.goto('http://localhost:1420/', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
const expandLink = await page.evaluate(() => {
  const link = [...document.querySelectorAll('a')].find((a) => a.textContent.includes('查看全部'));
  if (!link) return null;
  const rect = link.getBoundingClientRect();
  const after = getComputedStyle(link, '::after');
  return {
    width: rect.width,
    height: rect.height,
    afterInset: after.inset,
    afterContent: after.content,
  };
});

console.log(JSON.stringify({ toggle, back, edit, expandLink }, null, 2));
await browser.close();
