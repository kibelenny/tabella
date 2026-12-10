// Redraws public/icons from the SVG below. Run it after changing the icon: node scripts/icons.mjs
import { chromium } from '@playwright/test';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%">
  <rect width="32" height="32" rx="6" fill="#0b6b63"/>
  <rect x="5" y="8" width="22" height="16" rx="2" fill="#fff"/>
  <path d="M6 10l10 8 10-8" fill="none" stroke="#0b6b63" stroke-width="2.6" stroke-linejoin="round"/>
</svg>`;

const browser = await chromium.launch();
for (const size of [16, 32, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg}`);
  await page.screenshot({ path: `public/icons/${size}.png`, omitBackground: true });
}
await browser.close();
