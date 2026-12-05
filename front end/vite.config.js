import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    envDir: fileURLToPath(new URL('../backend', import.meta.url)),
    build: { emptyOutDir: true },
    plugins: [
        laravel({
            input: [
                'resources/css/app.css',
                'resources/js/app.js',
                'resources/js/admin/main.jsx',
                'resources/js/owner/main.jsx',
                'resources/js/customer/ReservationPage.jsx',
                'resources/js/customer/landing.js',
                'resources/js/customer/PharmacyDirectory.jsx',
                'resources/js/customer/PharmacyProfile.jsx',
                'resources/js/admin/CustomerSignup.jsx',
                'resources/js/admin/PasswordRecovery.jsx',
            ],
            publicDirectory: '../backend/public',
            refresh: ['../backend/resources/views/**', '../backend/routes/**'],
        }),
        react(),
        tailwindcss(),
    ],
});
