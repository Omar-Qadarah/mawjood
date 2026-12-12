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
            input: [
                'src/main.jsx',
                'src/login.jsx',
                'src/admin.jsx',
                'resources/js/customer/ReservationPage.jsx',
                'resources/js/customer/CustomerSearchPage.jsx',
                'resources/js/customer/CustomerHeaderEntry.jsx',
                'resources/js/customer/PharmacyProfile.jsx',
                'resources/js/customer/PharmacyDirectory.jsx',
                'resources/js/customer/PharmacyPartnerPage.jsx',
                'resources/js/customer/information.css',
                'resources/js/customer/site.css',
                'resources/js/customer/booking-theme.css',
            ],
            publicDirectory: '../backend/public',
            refresh: ['../backend/resources/views/**', '../backend/routes/**'],
        }),
        react(),
        tailwindcss(),
    ],
});
