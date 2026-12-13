/** Gọi onReady khi có bản mới đã tải xong và đang chờ. Lần cài đầu tiên không tính là bản mới. */
export function watchForUpdate(registration: ServiceWorkerRegistration, onReady: () => void): void {
  const watch = (worker: ServiceWorker | null) => {
    if (worker === null) return;
    const check = () => {
      const { active } = registration;
      if (worker.state === 'installed' && active !== null && active !== worker) onReady();
    };
    worker.addEventListener('statechange', check);
    check();
  };
  watch(registration.waiting);
  watch(registration.installing);
  registration.addEventListener('updatefound', () => watch(registration.installing));
}

/** Xét cả trạng thái hiện tại: tab khác có thể đã kích hoạt xong, khi đó không còn sự kiện nào tới nữa. */
function waitUntilActivated(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') resolve();
    };
    worker.addEventListener('statechange', check);
    check();
  });
}

/**
 * Kích hoạt bản mới rồi tải lại trang này; các tab khác không bị tải lại theo.
 * Trả `false` và không tải lại nếu `isSafe` báo chưa an toàn.
 */
export async function applyUpdate(
  registration: ServiceWorkerRegistration,
  isSafe: () => Promise<boolean>,
  reload: () => void,
): Promise<boolean> {
  if (!(await isSafe())) return false;
  // Không còn bản chờ nghĩa là tab khác đã kích hoạt: chỉ cần tải lại.
  const { waiting } = registration;
  if (waiting !== null) {
    waiting.postMessage({ type: 'SKIP_WAITING' });
    await waitUntilActivated(waiting);
  }
  // Người chơi có thể đã bấm lệnh khác trong lúc chờ kích hoạt.
  if (!(await isSafe())) return false;
  reload();
  return true;
}
