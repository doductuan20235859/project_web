import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/workbench.html');
});

test('chọn hoạt động qua props rồi xem tổng kết và xác nhận ngày', async ({ page }) => {
  const panel = page.getByRole('form', { name: 'Hôm nay bạn muốn làm gì?' });
  await expect(panel.getByText('Miễn phí', { exact: true })).toHaveCount(2);
  await expect(panel.getByText('200 ¥', { exact: true })).toBeVisible();
  await expect(panel.getByText('Mẫu giao diện; chưa áp dụng công thức gameplay.', { exact: true })).toHaveCount(3);
  await panel.getByRole('radio', { name: 'Học tiếng Nhật — mẫu', exact: true }).check();
  await panel.getByRole('button', { name: 'Thực hiện và kết thúc ngày' }).click();

  const review = page.getByRole('region', { name: 'Tổng kết ngày 1', exact: true });
  await expect(review).toContainText('KẾT QUẢ MẪU: học +5 XP; tiền mặt −300 JPY; lương chờ nhận +1.000 JPY; thể lực −5. Đây là snapshot kiểm thử, chưa phải gameplay.');
  await page.getByText('Snapshot fixture hiện tại', { exact: true }).click();
  const snapshot = JSON.parse(await page.getByTestId('workbench-state').innerText());
  expect(snapshot.turn.activityId).toBe('fixture-study');
  expect(snapshot.turn.summary).toEqual({ day: 1, message: await review.locator('.day-review__message').innerText() });

  await review.getByRole('button', { name: 'Xác nhận và sang ngày tiếp theo' }).click();
  await expect(page.getByTestId('workbench-phase')).toHaveText('planning');
  await expect(page.getByTestId('workbench-day')).toHaveText('2');
  await expect(page.getByTestId('workbench-revision')).toHaveText('2');
});

test('thiếu tiền hoặc kiệt sức hiện lý do khóa từ provider và vẫn cho chọn nghỉ', async ({ page }) => {
  await page.getByLabel('Fixture', { exact: true }).selectOption('poor-planning');
  const panel = page.getByRole('form', { name: 'Hôm nay bạn muốn làm gì?' });
  const study = panel.getByRole('radio', { name: 'Học tiếng Nhật — mẫu', exact: true });
  await expect(study).toBeDisabled();
  await expect(study).toHaveAccessibleDescription(/Không đủ tiền mặt trong dữ liệu mẫu/);
  await expect(panel.getByRole('radio', { name: 'Nghỉ ngơi — mẫu', exact: true })).toBeEnabled();

  await page.getByLabel('Fixture', { exact: true }).selectOption('exhausted-planning');
  await expect(study).toBeDisabled();
  await expect(study).toHaveAccessibleDescription(/Không đủ thể lực trong dữ liệu mẫu/);
  await expect(panel.getByRole('radio', { name: 'Làm thêm — mẫu', exact: true })).toBeDisabled();
  await expect(panel.getByRole('radio', { name: 'Nghỉ ngơi — mẫu', exact: true })).toBeEnabled();
});

test('giữ lựa chọn khi lỗi lưu và chặn gửi tiếp khi đang lưu', async ({ page }) => {
  const panel = page.getByRole('form', { name: 'Hôm nay bạn muốn làm gì?' });
  const study = panel.getByRole('radio', { name: 'Học tiếng Nhật — mẫu', exact: true });
  await study.check();
  await page.getByLabel('Kịch bản lưu trong bộ nhớ').selectOption('hold');
  await panel.getByRole('button', { name: 'Thực hiện và kết thúc ngày' }).click();
  await expect(panel.getByRole('button', { name: 'Đang lưu…', exact: true })).toBeDisabled();
  await expect(study).toBeDisabled();
  await expect(panel.getByRole('status')).toContainText('Đang lưu kết quả');
  await expect(page.getByTestId('workbench-revision')).toHaveText('0');
  await expect(page.getByTestId('workbench-phase')).toHaveText('planning');

  await page.getByRole('button', { name: 'Làm lỗi lần lưu đang chờ' }).click();
  await expect(panel.getByRole('alert')).toContainText('Lỗi lưu mô phỏng');
  await expect(study).toBeChecked();
  await expect(study).toBeEnabled();
  await expect(page.getByTestId('workbench-revision')).toHaveText('0');

  await page.getByLabel('Kịch bản lưu trong bộ nhớ').selectOption('success');
  await panel.getByRole('button', { name: 'Thực hiện và kết thúc ngày' }).click();
  await expect(page.getByRole('region', { name: 'Tổng kết ngày 1', exact: true })).toBeVisible();
  await expect(page.getByTestId('workbench-revision')).toHaveText('1');
});

test('review từ snapshot độc lập và lỗi xác nhận không tự chuyển ngày', async ({ page }) => {
  await page.getByLabel('Fixture', { exact: true }).selectOption('review-day-1');
  const review = page.getByRole('region', { name: 'Tổng kết ngày 1', exact: true });
  await expect(review).toContainText('KẾT QUẢ MẪU: học +5 XP');
  await page.getByLabel('Kịch bản lưu trong bộ nhớ').selectOption('failure');
  await review.getByRole('button', { name: 'Xác nhận và sang ngày tiếp theo' }).click();
  await expect(review.getByRole('alert')).toContainText('Lỗi lưu mô phỏng');
  await expect(page.getByTestId('workbench-day')).toHaveText('1');
  await expect(page.getByTestId('workbench-revision')).toHaveText('1');

  await page.getByLabel('Kịch bản lưu trong bộ nhớ').selectOption('hold');
  await review.getByRole('button', { name: 'Xác nhận và sang ngày tiếp theo' }).click();
  await expect(review.getByRole('button', { name: 'Đang lưu…', exact: true })).toBeDisabled();
  await expect(review.getByRole('status')).toContainText('Đang lưu xác nhận');
  await expect(page.getByTestId('workbench-phase')).toHaveText('review');
  await page.getByRole('button', { name: 'Hoàn tất lần lưu đang chờ' }).click();
  await expect(page.getByTestId('workbench-phase')).toHaveText('planning');
  await expect(page.getByTestId('workbench-day')).toHaveText('2');
  await expect(page.getByTestId('workbench-revision')).toHaveText('2');
});
