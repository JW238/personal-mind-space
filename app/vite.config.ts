import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // 部署到 GitHub Pages 时网址是 https://<用户名>.github.io/personal-mind-space/
  base: '/personal-mind-space/',
  plugins: [
    react(),
    tailwindcss(),
    // PWA：可以"安装"到电脑上，有独立窗口和图标，断网也能打开
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Personal Mind Space',
        short_name: 'Mind Space',
        description: '基于《高效能人士的七个习惯》的个人规划工具 + 每晚日记',
        lang: 'zh-CN',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
