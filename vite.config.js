import { defineConfig } from 'vite';

// đường dẫn tương đối, để bản build chạy được cả khi nằm trong thư mục con như GitHub Pages
export default defineConfig({ base: './' });
