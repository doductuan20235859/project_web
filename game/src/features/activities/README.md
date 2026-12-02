# Hoạt động

`ActivityPanel` nhận `activityOptions`, `busy`, `error` và `onExecuteDay` qua props. Component hiển thị mô tả, chi phí, tác động dự kiến và lý do khóa từ `ActivityOption`; không tự tính điều kiện gameplay. Chọn radio rồi bấm “Thực hiện và kết thúc ngày” để gửi ID hoạt động qua callback.

`DayReview` nhận `summary` (`state.turn.summary`), `busy`, `error` và `onAcknowledgeDay`. Nội dung tổng kết được hiển thị nguyên văn từ `summary.message`, kể cả khi chỉ có snapshot sau reload. Không thêm trường vào save hoặc tự suy ra chỉ số từ thông điệp.

Issue #11 bổ sung props tùy chọn `journalEntries`/`ledgerEntries` để trình bày bản ghi của ngày tổng kết. Container dùng `selectJournalEntries(state, day)`/`selectLedgerEntries(state, day)` để lọc snapshot. Nếu có danh sách trống, component báo chưa có bản ghi; không dựng chi tiết từ text hoặc từ snapshot trước reload.

Hai component chặn thao tác lặp trong lúc callback đang chờ hoặc `busy` từ parent. Callback trả `DayActionResult`; lỗi được hiển thị bằng text, lựa chọn hiện tại được giữ để thử lại. Parent chịu trách nhiệm cập nhật snapshot sau commit; UI không tự chuyển ngày khi Promise thành công.

Demo độc lập ở `src/workbench/slots.tsx`; xem [các bước kiểm chứng](../../workbench/README.md). Workbench dùng fixture, chưa nối engine hoặc lưu trữ thật.
