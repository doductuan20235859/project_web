# Nhật ký

`JournalPanel` nhận `JournalRow[]` qua props và hiển thị ngày, loại ghi chép, nội dung nguyên văn. `LedgerPanel` nhận `LedgerRow[]`, hiển thị ngày, loại khoản, lý do và số tiền đã ghi nhận. Không phân tích nội dung thông điệp hoặc chạy lại luật game.

`selectJournalEntries(state, day?)` và `selectLedgerEntries(state, day?)` ở `application/journal-selectors.ts` tạo view model, lọc theo ngày khi cần và xếp bản ghi mới trước. Không thay đổi snapshot, không cộng ledger để tính lại cash/lương. Số dư hiển thị trực tiếp từ `state.economy` qua `FinancePanel`; điểm NPC từ props của `RelationshipsPanel`.

Dashboard hiển thị toàn bộ lịch sử; `DayReview` nhận thêm hai danh sách đã lọc đúng ngày. Sau reload, tổng kết vẫn đọc `summary.message`; nếu snapshot thiếu journal/ledger thì hiển thị trạng thái trống, không tái tạo breakdown từ text. Save schema v1 giữ nguyên.

Demo issue #11 ở workbench: **Planning · ngày 1** (chưa có bản ghi), **Review · ngày 1**, **Review · chỉ còn tổng kết**, **Nhật ký · lịch sử và quan hệ**. Hai fixture sau là ví dụ UI cục bộ trong workbench; không thay fixture chung hoặc production rules. Xem thêm [bước kiểm chứng](../../workbench/README.md).
