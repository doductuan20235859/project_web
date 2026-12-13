import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ErrorBoundary } from './app/ErrorBoundary';
import { UpdateNotice } from './app/integration/UpdateNotice';
import './styles/global.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Không tìm thấy phần tử gốc của ứng dụng.');
}

createRoot(rootElement).render(
  <StrictMode>
    {/* Ngoài ErrorBoundary: khi game lỗi, người chơi vẫn cập nhật được lên bản đã sửa. */}
    <UpdateNotice />
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
