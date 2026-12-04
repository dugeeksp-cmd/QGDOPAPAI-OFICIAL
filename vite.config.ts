import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const ROOT_STATIC_FILES = [
  'upload.php',
];

function copyDirRecursive(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, {recursive: true});
  for (const entry of fs.readdirSync(srcDir, {withFileTypes: true})) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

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
          copyDirRecursive(
            path.resolve(__dirname, 'assets'),
            path.resolve(distDir, 'assets'),
          );
          copyDirRecursive(
            path.resolve(__dirname, 'core'),
            path.resolve(distDir, 'core'),
          );
          copyDirRecursive(
            path.resolve(__dirname, 'modulos'),
            path.resolve(distDir, 'modulos'),
          );
        },
      },
    ],
    build: {
      rollupOptions: {
        external: (id: string) => /^https:\/\/www\.gstatic\.com\//.test(id),
        input: {
          main: path.resolve(__dirname, 'index.html'),
          lobby: path.resolve(__dirname, 'lobby.html'),
          papai: path.resolve(__dirname, 'papai.html'),
          usuario: path.resolve(__dirname, 'usuario.html'),
          miguel: path.resolve(__dirname, 'miguel.html'),
          sophia: path.resolve(__dirname, 'sophia.html'),
          chat: path.resolve(__dirname, 'chat.html'),
          chatModule: path.resolve(__dirname, 'modulos/chat/chat.html'),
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
