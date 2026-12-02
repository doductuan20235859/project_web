import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/workbench.html');
});

test('planning trình bày số dư riêng, điểm từng NPC và lịch sử trống', async ({ page }) => {
  const finance = page.getByRole('region', { name: 'Hành trang tài chính', exact: true });
  await expect(finance.locator('.finance-item').filter({ hasText: 'Tiền đang có' })).toContainText('5.000 ¥');
  await expect(finance.locator('.finance-item').filter({ hasText: 'Lương chờ nhận' })).toContainText('0 ¥');
  const relationships = page.getByRole('region', { name: 'Những người bên bạn', exact: true });
  await expect(relationships.getByRole('listitem').filter({ hasText: 'Lan' })).toContainText('50 / 100');
  await expect(relationships.getByRole('listitem').filter({ hasText: 'Sato' })).toContainText('45 / 100');
  await expect(relationships.getByRole('listitem')).toHaveCount(4);
  await expect(page.getByRole('region', { name: 'Nhật ký hành trình', exact: true })).toContainText('Chưa có ghi chép');
  await expect(page.getByRole('region', { name: 'Sổ thu chi', exact: true })).toContainText('Chưa có khoản thu chi');
});

test('review đọc nguyên văn summary và bản ghi đúng ngày từ snapshot độc lập', async ({ page }) => {
  await page.getByLabel('Fixture', { exact: true }).selectOption('review-day-1');
  const review = page.getByRole('region', { name: 'Tổng kết ngày 1', exact: true });
  await expect(review.locator('.day-review__message')).toContainText('KẾT QUẢ MẪU: học +5 XP');
  const dailyLedger = review.getByRole('region', { name: 'Thu chi ngày 1', exact: true });
  await expect(dailyLedger.getByRole('listitem')).toHaveCount(3);
  await expect(dailyLedger.getByRole('listitem').filter({ hasText: 'Ca làm mẫu' })).toContainText('Lương tích lũy');
  await expect(dailyLedger.getByRole('listitem').filter({ hasText: 'Ca làm mẫu' })).toContainText('1.000 ¥');
  await expect(dailyLedger.getByRole('listitem').filter({ hasText: 'Học mẫu' })).toContainText('200 ¥');
  await expect(dailyLedger.getByRole('listitem').filter({ hasText: 'Sinh hoạt mẫu' })).toContainText('100 ¥');
  await expect(review.getByRole('region', { name: 'Ghi chép ngày 1', exact: true }).getByRole('listitem')).toHaveCount(1);

  const finance = page.getByRole('region', { name: 'Hành trang tài chính', exact: true });
  await expect(finance.locator('.finance-item').filter({ hasText: 'Tiền đang có' })).toContainText('4.700 ¥');
  await expect(finance.locator('.finance-item').filter({ hasText: 'Lương chờ nhận' })).toContainText('1.000 ¥');
  await expect(page.getByTestId('workbench-day')).toHaveText('1');
  await expect(page.getByTestId('workbench-revision')).toHaveText('1');
});

test('snapshot chỉ có summary vẫn đọc được và không suy diễn breakdown từ thông điệp', async ({ page }) => {
  await page.getByLabel('Fixture', { exact: true }).selectOption('review-summary-only');
  const review = page.getByRole('region', { name: 'Tổng kết ngày 1', exact: true });
  await expect(review.locator('.day-review__message')).toContainText('tiền mặt −300 JPY');
  await expect(review.getByRole('region', { name: 'Thu chi ngày 1', exact: true })).toContainText('Chưa có khoản thu chi');
  await expect(review.getByRole('region', { name: 'Ghi chép ngày 1', exact: true })).toContainText('Chưa có ghi chép');
  await expect(review.getByRole('listitem')).toHaveCount(0);

  await page.reload();
  await page.getByLabel('Fixture', { exact: true }).selectOption('review-summary-only');
  await expect(review.locator('.day-review__message')).toContainText('tiền mặt −300 JPY');
  await expect(review.getByRole('listitem')).toHaveCount(0);
});

test('lịch sử nhiều ngày xếp mới trước và thay đổi điểm Lan không đổi điểm Sato', async ({ page }) => {
  await page.getByLabel('Fixture', { exact: true }).selectOption('journal-history');
  const journal = page.getByRole('region', { name: 'Nhật ký hành trình', exact: true });
  await expect(journal.getByRole('listitem').first()).toContainText('Ngày 2');
  await expect(journal.getByRole('listitem').first()).toContainText('Gặp lại Lan');
  await expect(journal.getByRole('listitem').nth(1)).toContainText('Lựa chọn');
  const ledger = page.getByRole('region', { name: 'Sổ thu chi', exact: true });
  await expect(ledger.getByRole('listitem')).toHaveCount(5);
  await expect(ledger.getByRole('listitem').first()).toContainText('Thanh toán khoản còn thiếu');
  await expect(ledger.getByRole('listitem').nth(1)).toContainText('Nhận lương');
  const relationships = page.getByRole('region', { name: 'Những người bên bạn', exact: true });
  await expect(relationships.getByRole('listitem').filter({ hasText: 'Lan' })).toContainText('70 / 100');
  await expect(relationships.getByRole('listitem').filter({ hasText: 'Sato' })).toContainText('45 / 100');
  await expect(relationships.getByRole('listitem').filter({ hasText: 'Haru' })).toContainText('0 / 100');
  await expect(relationships.getByRole('listitem').filter({ hasText: 'Gia đình' })).toContainText('100 / 100');
  const finance = page.getByRole('region', { name: 'Hành trang tài chính', exact: true });
  await expect(finance.locator('.finance-item').filter({ hasText: 'Tiền đang có' })).toContainText('5.600 ¥');
  await expect(finance.locator('.finance-item').filter({ hasText: 'Lương chờ nhận' })).toContainText('0 ¥');
  await expect(finance.locator('.finance-item').filter({ hasText: 'Khoản chưa thanh toán' })).toContainText('200 ¥');
  await expect(page.getByTestId('workbench-invariants')).toHaveText('Hợp lệ');
});

test('xác nhận lỗi giữ nguyên nhật ký, thu chi và snapshot; thử lại không nhân bản bản ghi', async ({ page }) => {
  await page.getByLabel('Fixture', { exact: true }).selectOption('review-day-1');
  const before = await page.getByTestId('workbench-state').textContent();
  await page.getByLabel('Kịch bản lưu trong bộ nhớ').selectOption('failure');
  const review = page.getByRole('region', { name: 'Tổng kết ngày 1', exact: true });
  await review.getByRole('button', { name: 'Xác nhận và sang ngày tiếp theo' }).click();
  await expect(review.getByRole('alert')).toContainText('Lỗi lưu mô phỏng');
  expect(await page.getByTestId('workbench-state').textContent()).toBe(before);
  await expect(review.getByRole('region', { name: 'Thu chi ngày 1', exact: true }).getByRole('listitem')).toHaveCount(3);

  await page.getByLabel('Kịch bản lưu trong bộ nhớ').selectOption('success');
  await review.getByRole('button', { name: 'Xác nhận và sang ngày tiếp theo' }).click();
  await expect(page.getByTestId('workbench-day')).toHaveText('2');
  await expect(page.getByRole('region', { name: 'Sổ thu chi', exact: true }).getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('region', { name: 'Nhật ký hành trình', exact: true }).getByRole('listitem')).toHaveCount(1);
});
