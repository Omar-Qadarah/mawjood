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
    server: { host: '127.0.0.1', port: 5174, strictPort: true },
    build: {
        emptyOutDir: false,
        manifest: pendingManifest,
        rollupOptions: {
            output: {
                onlyExplicitManualChunks: true,
                // Merge tiny imports on the catalog's initial route without bundling entire screens.
                experimentalMinChunkSize: 3500,
                manualChunks(id) {
                    // Ship the small API wrappers alongside their HTTP client.
                    if (id.includes('/node_modules/axios/') || /\/src\/services\/(api|laravel|smartMedicineSearch)\.js$/.test(id)) {
                        return 'api';
                    }
                    // Keep shared navigation, dialogs and notifications in one chunk.
                    if (/\/src\/(displayEmail|themeWipe|styles\/themeWipe|customer\/(CustomerAccountMenu|CustomerDialog|CustomerIcon|useMobileLayout|reservationFeedback|useDrawerSwipe|recentSearches)|components\/(auth\/[Cc]ustomerHomeFooter|layout\/(MobileDock|mobile-dock)|useModalDialog|dismissDialog|DraftStatus|Toast)|pwa\/(AppActions|actions))\.(jsx?|css)$/.test(id)) {
                        return 'customer-navigation';
                    }
                    // Keep card images independent of search controls and map data.
                    if (/\/src\/customer\/(CatalogCard|CatalogFrame|PharmacyPhoto|PublicImage|directoryImage|publicImageUrl)\.jsx?$/.test(id)) {
                        return 'customer-card';
                    }
                    // The customer search bar mounts these together on first paint.
                    if (/\/src\/customer\/(CustomerSearchField|BarcodeButton|BarcodeCamera|MedicineInput|DirectoryInput|SmartMedicineButton|SmartSearchDialog|RecentSearches|medicineMatches|SmartSearchPulse|smart-search-dialog|smart-medicine-control|medicine-input)\.(jsx?|css)$/.test(id)) {
                        return 'customer-search-field';
                    }
                },
            },
        },
    },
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
