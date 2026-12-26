import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import compressedAssets from './vite.compression.js';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';

const pendingManifest = 'manifest-' + process.pid + '.tmp';

export default defineConfig({
    envDir: fileURLToPath(new URL('../backend', import.meta.url)),
    server: { host: '127.0.0.1' },
    build: { emptyOutDir: false, manifest: pendingManifest },
    plugins: [
        laravel({
            input: 'src/main.jsx',
            publicDirectory: '../backend/public',
            refresh: ['../backend/resources/views/**', '../backend/routes/**'],
        }),
        react(),
        compressedAssets(),
        {
            name: 'publish-manifest',
            apply: 'build',
            // Keep the previous build usable until all assets and compressed copies exist.
            writeBundle: {
                order: 'post',
                sequential: true,
                async handler({ dir }) {
                    await rename(join(dir, pendingManifest), join(dir, 'manifest.json'));
                },
            },
        },
    ],
});
