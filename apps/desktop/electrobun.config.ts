import type { ElectrobunConfig } from 'electrobun';

export default {
  app: { name: 'Nanosync', identifier: 'dev.nanosync.desktop', version: '0.1.0' },
  build: {
    bun: { entrypoint: 'src/bun/index.ts' },
    views: { main: { entrypoint: 'src/view/index.ts' } },
    copy: {
      'src/view/index.html': 'views/main/index.html',
      'src/view/styles.css': 'views/main/styles.css',
    },
    linux: { bundleCEF: false },
  },
  runtime: { exitOnLastWindowClosed: true },
} satisfies ElectrobunConfig;
