import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // src/infrastructure/offline/register-sw.ts tự đăng ký và quyết định lúc nào được tải lại.
      injectRegister: false,
      // Biểu tượng đã nằm trong globPatterns; thêm lần nữa thì một URL có hai mã phiên bản.
      includeManifestIcons: false,
      manifest: {
        name: 'Nhật Ký Đi Nhật — Hành Trình Tha Hương',
        short_name: 'Nhật Ký Đi Nhật',
        description: 'Mỗi lựa chọn viết tiếp một hành trình.',
        lang: 'vi',
        display: 'standalone',
        theme_color: '#193b35',
        background_color: '#f5f2e9',
        icons: [{ src: 'icons/app-icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,webp,woff2,mp3}'],
        // Mặc định của plugin là cả thư mục assets/, gồm ảnh trong public/assets/ không có mã băm
        // trong tên: thay ảnh mà giữ tên thì người chơi vẫn thấy ảnh cũ.
        dontCacheBustURLsMatching: /^assets\/.+-[\w-]{8}\.(?:js|css)$/,
      },
    }),
  ],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
});
