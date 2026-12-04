import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const ROOT_STATIC_FILES = [
  'style.css',
  'firebase-service.js',
  'app.js',
  'upload.php',
  'logo-horizontal.png',
  'logo-vertical.png',
];

export default defineConfig(() => {
  return {
    plugins: [
      {
        name: 'copy-qgdopapai-static-root-files',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }
          for (const fileName of ROOT_STATIC_FILES) {
            const srcFile = path.resolve(__dirname, fileName);
            const destFile = path.resolve(distDir, fileName);
            if (fs.existsSync(srcFile)) {
              fs.copyFileSync(srcFile, destFile);
            }
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          lobby: path.resolve(__dirname, 'lobby.html'),
          papai: path.resolve(__dirname, 'papai.html'),
          miguel: path.resolve(__dirname, 'miguel.html'),
          sophia: path.resolve(__dirname, 'sophia.html'),
          chat: path.resolve(__dirname, 'chat.html'),
          validacao: path.resolve(__dirname, 'validacao.html'),
          salaDeComando: path.resolve(__dirname, 'sala-de-comando.html'),
        },
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
