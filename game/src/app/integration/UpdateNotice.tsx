import { useEffect, useState } from 'react';
import { applyUpdate, watchForUpdate } from '../../infrastructure/offline/register-sw';
import { Button } from '../../shared/ui/Button';
import { gameSession } from '../bootstrap';

export function UpdateNotice() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [progress, setProgress] = useState<'idle' | 'waiting' | 'unsaved'>('idle');

  useEffect(() => {
    // Dev server và workbench không có sw.js và không được cache.
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
      .then((registered) => watchForUpdate(registered, () => setRegistration(registered)))
      // Trình duyệt chặn service worker thì chỉ mất chế độ offline; game vẫn chơi được.
      .catch((error: unknown) => console.warn('Không bật được chế độ offline.', error));
  }, []);

  const update = async () => {
    if (registration === null) return;
    setProgress('waiting');
    const applied = await applyUpdate(
      registration,
      () => gameSession.waitUntilSaved(),
      () => window.location.reload(),
    );
    if (!applied) setProgress('unsaved');
  };

  // Vùng role="status" luôn có mặt để trình đọc màn hình đọc được khi nội dung xuất hiện.
  return (
    <div className="app-shell" role="status">
      {registration && (
        <div className="paper-card section-heading">
          <span>
            {progress === 'unsaved'
              ? 'Tiến trình gần nhất chưa lưu được nên chưa thể cập nhật. Hãy thực hiện lại thao tác đó trước.'
              : 'Đã có bản mới của trò chơi.'}
          </span>
          <Button disabled={progress === 'waiting'} onClick={() => void update()}>
            {progress === 'waiting' ? 'Đang chờ lưu xong…' : 'Cập nhật'}
          </Button>
        </div>
      )}
    </div>
  );
}
