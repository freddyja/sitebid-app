import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const svg = fs.readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();
for (const size of [192, 512]) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#1F2F4A">${svg.replace('viewBox="0 0 128 128"', `viewBox="0 0 128 128" width="${size}" height="${size}"`)}</body></html>`, { waitUntil: 'load' });
  const file = path.resolve(`public/icon-${size}.png`);
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: size, height: size } });
  const stat = fs.statSync(file);
  console.log(file, stat.size);
}
await browser.close();
