# Vòng ngày

Từ `execute-command.ts`, truyền cùng một `GameplayContent` vào
`createCommandExecutor` và `createActivityOptionsProvider`. Dữ liệu do bên tích hợp
cung cấp. Engine không import fixture, giao diện hoặc persistence.

- `day-cycle.ts` xét ca cơ bản rồi hoạt động trên bản sao. Preview dừng ở đây.
- `wellbeing.ts` xét rủi ro trước ngủ. Chỉ ngày dưới ngưỡng mới lấy một số từ PRNG.
- `economy.ts` chuyển lương đến hạn, trả phí hôm nay rồi trả nợ cũ.
- Sau khi ngủ, ghi tổng kết và chuyển sang review. ACK chỉ chuyển phase/ngày.

Ledger ghi số tiền dương. `wage-accrual` tăng lương chờ nhận, `payroll` chuyển
lương sang tiền mặt. `expense` ghi số phải trả, `payment` ghi số thực trả.
Chi tùy chọn tạo cả hai bút toán bằng nhau. Chỉ trừ tiền mặt theo `payment`.
Chênh lệch tổng chi phí và tổng thanh toán là phần nghĩa vụ còn thiếu
khi bắt đầu từ số dư nợ bằng 0.
