# Developer workbench

Mở `/workbench.html` trên Vite dev server. Đây là công cụ phát triển UI, không phải luồng game production.

- Entry riêng `game/workbench.html`, không được thêm vào input build production.
- Chỉ dùng fixture ở `src/testing/day-fixtures.ts` và state React trong bộ nhớ.
- Không import `App`, `bootstrap`, `GameSession`, repository hoặc production store.
- `GameDashboard` hiện tại chỉ là tham chiếu bố cục; nhãn lưu thật được ẩn trong workbench.
- Chuyển fixture luôn tạo snapshot mới. Tải lại trang trở về planning ngày 1.
- Fake executor chỉ chuyển trạng thái theo kịch bản viết sẵn; không kiểm chứng luật gameplay hoặc persistence thật.

## Gắn component của job UI

Sửa duy nhất `slots.tsx` để đăng ký `activityPanel(context)` và `dayReview(context)`. Context gồm:

- `state`: snapshot fixture hiện tại.
- `activityOptions`: các hoạt động mẫu và trạng thái khóa.
- `status`, `error`: trạng thái ready/saving/error trong bộ nhớ.
- `actions.executeDay(activityId)` và `actions.acknowledgeDay()`: trả `Promise<DayActionResult>`.

Kịch bản lưu `hold` chỉ hoàn tất khi nhấn nút điều khiển “Hoàn tất lần lưu đang chờ” hoặc “Làm lỗi lần lưu đang chờ”. Trong lúc chờ, UI vẫn nhận snapshot cũ. Kịch bản `failure` trả lỗi ngay và giữ state. Không dùng timer, random hoặc database.

Các nút mang tên `EXECUTE_DAY`/`ACK_DAY` là điều khiển tooling, không thay cho `ActivityPanel` và `DayReview` cần xây. Chúng cho phép kiểm tra slot/status trước khi feature UI hoàn thành.

## Kiểm chứng

### Demo issue #5 — ActivityPanel và DayReview

Từ `game/`, chạy `npm ci` rồi `npm run dev:workbench`. Mở `http://127.0.0.1:5174/workbench.html`.

1. Giữ fixture **Planning · ngày 1**. Kiểm tra mô tả, chi phí và tác động dự kiến của ba hoạt động. Chọn **Học tiếng Nhật — mẫu**, bấm **Thực hiện và kết thúc ngày**: tổng kết ngày 1 hiển thị đúng `turn.summary.message`.
2. Bấm **Xác nhận và sang ngày tiếp theo**: snapshot chuyển sang planning ngày 2. Adapter chỉ viết sẵn vòng ngày 1; không dùng bước tiếp theo để kết luận gameplay nhiều ngày.
3. Chọn **Review · ngày 1** trực tiếp: tổng kết vẫn hiển thị được dù không có snapshot trước đó. Reload toàn bộ workbench sẽ reset fixture theo thiết kế, không phải test save/load thật.
4. Chọn **Planning · thiếu tiền**: học bị khóa kèm lý do; nghỉ vẫn chọn được. Chọn **Planning · kiệt sức**: học/làm thêm bị khóa kèm lý do, nghỉ vẫn khả dụng.
5. Về **Planning · ngày 1**, chọn **Giữ ở trạng thái đang lưu**, chọn học rồi thực hiện. Radio và nút gửi bị vô hiệu hóa, có thông báo đang lưu, phase/revision vẫn giữ nguyên. Bấm **Hoàn tất lần lưu đang chờ** để hiện tổng kết.
6. Lặp lại bước 5 với **Làm lỗi lần lưu đang chờ**, hoặc chọn **Báo lỗi, giữ snapshot trước**. Lỗi xuất hiện bằng text trong component; hoạt động đã chọn và ngày cũ được giữ. Đổi chế độ thành **Thành công ngay** rồi thử lại.
7. Với **Review · ngày 1**, lặp lại hai chế độ lưu chờ/lỗi ở nút xác nhận: chỉ qua ngày sau khi snapshot thành công được công bố.

`tests/workbench/activity-review.spec.ts` kiểm tra các component qua trình duyệt với fixture/adapter bộ nhớ. Những kiểm tra này chỉ chứng minh UI và callback, chưa nghiệm thu engine, IndexedDB hay gameplay thật.

Chạy `playwright test --config playwright.workbench.config.ts`. Bộ smoke riêng dùng Vite dev server; bộ E2E production tiếp tục dùng config hiện tại. Test workbench không được dùng làm bằng chứng game production đã thực hiện vòng ngày.
