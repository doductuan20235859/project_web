import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test as base, type Page } from '@playwright/test';

const contentTypes: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};
const newTitle = 'Bản mới để kiểm thử';

interface Site {
  url: string;
  dir: string;
  /** Mất mạng thật: server tắt hẳn, không còn gì trả lời ngoài service worker. */
  goOffline(): Promise<void>;
  publishNewVersion(): void;
}

/** Mỗi test chạy trên một bản chép riêng của dist/, nên tạo bản mới không ảnh hưởng test khác. */
const test = base.extend<{ site: Site }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright bắt buộc tham số đầu viết dạng {...}
  site: async ({}, use, testInfo) => {
    const dir = testInfo.outputPath('dist');
    cpSync('dist', dir, { recursive: true });
    const server = createServer((request, response) => {
      const { pathname } = new URL(request.url ?? '/', 'http://localhost');
      try {
        const file = join(dir, pathname === '/' ? 'index.html' : pathname);
        const body = readFileSync(file);
        // no-store: nội dung thấy được khi offline chỉ có thể đến từ service worker.
        response.writeHead(200, {
          'content-type': contentTypes[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store',
        });
        response.end(body);
      } catch {
        response.writeHead(404).end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const goOffline = () => new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });

    await use({
      url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
      dir,
      goOffline,
      publishNewVersion() {
        const html = readFileSync(join(dir, 'index.html'), 'utf8');
        const newHtml = html.replace(/<title>.*<\/title>/, `<title>${newTitle}</title>`);
        expect(newHtml).not.toBe(html);
        writeFileSync(join(dir, 'index.html'), newHtml);

        const worker = readFileSync(join(dir, 'sw.js'), 'utf8');
        const newWorker = worker.replace(/(url:"index\.html",revision:")\w+"/, '$1ban-moi"');
        expect(newWorker).not.toBe(worker);
        writeFileSync(join(dir, 'sw.js'), newWorker);
      },
    });
    await goOffline();
  },
});

const heading = (page: Page) => page.getByRole('heading', { level: 1, name: /Minh thử nghiệm/ });
const notice = (page: Page) => page.getByText('Đã có bản mới của trò chơi.');
const updateButton = (page: Page) => page.getByRole('button', { name: 'Cập nhật' });

async function createCharacter(page: Page) {
  await page.getByRole('textbox', { name: 'Tên của bạn' }).fill('Minh thử nghiệm');
  await page.getByRole('button', { name: 'Bắt đầu hành trình' }).click();
  await expect(heading(page)).toBeVisible();
}

/** Chờ bản đầu tiên cài xong, tức là mọi file đã nằm trong cache. */
async function openInstalled(page: Page, url: string) {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
}

const checkForUpdate = (page: Page) =>
  page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });

const readCurrentSave = (page: Page) => page.evaluate(() => new Promise<unknown>((resolve, reject) => {
  const open = indexedDB.open('nhat-ky-di-nhat');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const read = open.result.transaction('snapshots').objectStore('snapshots').get('current');
    read.onerror = () => reject(read.error);
    read.onsuccess = () => { open.result.close(); resolve(read.result); };
  };
}));

test('mất mạng vẫn tải lại và mở tab mới được, tiến trình còn nguyên', async ({ page, context, site }) => {
  await openInstalled(page, site.url);
  await createCharacter(page);
  await site.goOffline();
  await expect(fetch(site.url)).rejects.toThrow();

  await page.reload();
  await expect(heading(page)).toBeVisible();

  const otherTab = await context.newPage();
  await otherTab.goto(site.url);
  await expect(heading(otherTab)).toBeVisible();
});

test('có bản mới thì báo, bấm mới cập nhật và không đụng tới bản lưu', async ({ page, site }, testInfo) => {
  await openInstalled(page, site.url);
  await createCharacter(page);
  const before = await readCurrentSave(page);
  expect(before).toBeTruthy();

  site.publishNewVersion();
  await page.reload();
  await expect(notice(page)).toBeVisible();
  await expect(page).not.toHaveTitle(newTitle);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('update-notice.png') });

  await updateButton(page).click();
  await expect(page).toHaveTitle(newTitle);
  await expect(heading(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  expect(await readCurrentSave(page)).toEqual(before);
});

test('cập nhật ở một tab không tải lại tab kia', async ({ page, context, site }) => {
  await openInstalled(page, site.url);
  await createCharacter(page);
  const otherTab = await context.newPage();
  await openInstalled(otherTab, site.url);

  site.publishNewVersion();
  await checkForUpdate(page);
  await expect(notice(page)).toBeVisible();
  await expect(notice(otherTab)).toBeVisible();

  await updateButton(page).click();
  await expect(page).toHaveTitle(newTitle);
  await expect(heading(page)).toBeVisible();
  // Tab kia vẫn là trang cũ cho tới khi người chơi tự bấm.
  await expect(otherTab).not.toHaveTitle(newTitle);
  await expect(notice(otherTab)).toBeVisible();

  await updateButton(otherTab).click();
  await expect(otherTab).toHaveTitle(newTitle);
});

test('lần mở đầu tiên không báo nhầm và vẫn cập nhật được mà không cần tải lại trước', async ({ page, site }) => {
  await openInstalled(page, site.url);
  await checkForUpdate(page);
  await expect(notice(page)).toHaveCount(0);
  // Trang này chưa được service worker quản lý, nên không nhận sự kiện controllerchange.
  expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();

  site.publishNewVersion();
  await checkForUpdate(page);
  await updateButton(page).click();
  await expect(page).toHaveTitle(newTitle);
});

test('trình duyệt chặn service worker thì game vẫn chơi được', async ({ page, site }) => {
  await page.addInitScript(() => {
    navigator.serviceWorker.register = () => Promise.reject(new Error('Bị chặn'));
  });
  await page.goto(site.url);
  await createCharacter(page);
  await page.reload();
  await expect(heading(page)).toBeVisible();
});

test('cache đủ mọi file của bản build và không có workbench', async ({ page, site }) => {
  await openInstalled(page, site.url);
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const requests = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
    return requests.flat().map((request) => new URL(request.url).pathname.slice(1));
  });
  const built = readdirSync(site.dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(site.dir.length + 1).replaceAll('\\', '/'))
    .filter((file) => !/\.md$|^sw\.js$|^workbox-\w+\.js$/.test(file));

  expect(cached.sort()).toEqual(built.sort());
  expect(cached.join()).not.toContain('workbench');
});
