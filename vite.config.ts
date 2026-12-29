import { cpSync, existsSync } from 'node:fs';
import { defineConfig } from 'vite';
import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';

// The download keeps one copy of the models and songs, inside website/. The first run copies them to public/, where Vite looks.
for (const dir of ['audio', 'img', 'models']) {
  const from = new URL(`./website/${dir}`, import.meta.url), to = new URL(`./public/${dir}`, import.meta.url);
  if (!existsSync(to) && existsSync(from)) cpSync(from, to, { recursive: true });
}

// base './' keeps every asset path relative, so the build works on any static host or sub-folder.
export default defineConfig({ base: './', plugins: [solid(), tailwindcss()] });
