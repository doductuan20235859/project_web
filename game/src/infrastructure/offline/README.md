# Chơi offline và cập nhật ứng dụng

Sau lần mở đầu tiên có mạng, bản production mở lại được khi mất mạng. Cache ứng dụng và bản lưu (IndexedDB) tách riêng: cập nhật hoặc xoá cache không đụng tới bản lưu.

## Các phần

| Phần | Việc |
|---|---|
| `vite.config.ts` (`VitePWA`) | Sinh `sw.js`, `workbox-*.js` và `manifest.webmanifest` khi build |
| `register-sw.ts` | Phát hiện bản mới (`watchForUpdate`) và áp dụng bản mới (`applyUpdate`) |
| `GameSession.waitUntilSaved()` | Chờ ghi xong; trả `false` nếu còn tiến trình chưa lưu được |
| `src/app/integration/UpdateNotice.tsx` | Đăng ký service worker, hiện thông báo và nối các phần trên |

Service worker chỉ được đăng ký ở bản production. Dev server và workbench không có cache.

## Khi có bản mới

1. Trình duyệt tải bản mới ở nền. Trang đang mở vẫn dùng bản cũ.
2. Người chơi thấy "Đã có bản mới của trò chơi." và bấm **Cập nhật** khi muốn.
3. Game chờ ghi xong, kích hoạt bản mới, kiểm tra lại lần nữa rồi mới tải lại trang. Nếu có tiến trình chưa lưu được, trang không tải lại và người chơi được báo.

Chỉ tab được bấm tải lại. Các tab khác giữ bản cũ tới khi người chơi bấm ở đó. Điều này an toàn vì bản build chỉ có một file JS. Nếu sau này dùng `import()` để tách file, tab cũ có thể xin một file không còn trong cache, nên phải xem lại quyết định này.

## Thêm asset

Đuôi file được cache khai báo ở `globPatterns`. Thêm loại file mới thì bổ sung đuôi vào đó; test "cache đủ mọi file của bản build" sẽ lỗi nếu quên. Workbox chỉ nhận file tới 2 MiB, file lớn hơn làm build thất bại.

## Gỡ khẩn cấp

Chỉ dùng khi service worker bị lỗi và không sửa được bằng một bản cập nhật bình thường.

1. Thêm `selfDestroying: true` vào `VitePWA` trong `vite.config.ts`, build và deploy.
2. Khi người chơi mở lại trang, trình duyệt gỡ service worker và xoá cache. Bản lưu còn nguyên.

Cách này tải lại ngay mọi tab đang mở mà **không chờ lưu xong**, nên thao tác đang ghi dở có thể mất. Giữ bản này trên server đủ lâu để người chơi cũ kịp mở lại. Không xoá `sw.js` khỏi server thay cho cách này, vì trình duyệt có thể vẫn giữ bản cũ.

## Kiểm tra

- `tests/persistence/app-update.test.ts`: thứ tự chờ lưu, kích hoạt và tải lại, dùng worker giả.
- `tests/e2e/offline.spec.ts`: service worker thật trên `dist/`, tắt hẳn server để giả mất mạng.

Trình duyệt chủ yếu kiểm tra bản mới khi mở hoặc tải lại trang, nên tab mở liên tục nhiều giờ sẽ báo muộn.
