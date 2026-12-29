import { defineConfig } from 'vite';
import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';

// base './' keeps every asset path relative, so the build works on any static host or sub-folder.
export default defineConfig({ base: './', plugins: [solid(), tailwindcss()] });
