import compressedAssets from './vite.compression.js';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    envDir: fileURLToPath(new URL('../backend', import.meta.url)),
    server: { host: '127.0.0.1' },
    build: { emptyOutDir: true },
    plugins: [
        laravel({
            input: 'src/main.jsx',
            publicDirectory: '../backend/public',
            refresh: ['../backend/resources/views/**', '../backend/routes/**'],
        }),
        react(),
        tailwindcss(),
        compressedAssets(),
    ],
});
