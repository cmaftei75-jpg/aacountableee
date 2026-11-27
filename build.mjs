// Builds src/ → www/ (the folder served by the server and packaged into the Android APK).
//
//   npm run build            → React, icons and animations load from esm.sh (like on Websim); needs internet.
//   npm run build:offline    → everything bundled into www/app.js (recommended for the APK).
//                              Requires `npm install` first (react, react-dom, lucide-react, framer-motion).
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const offline = process.argv.includes('--offline');
const SRC = 'src', OUT = 'www';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// esm.sh URLs used in the source → npm package names (offline build only).
const cdnToNpm = {
  name: 'cdn-to-npm',
  setup(build) {
    build.onResolve({ filter: /^https:\/\/esm\.sh\// }, async args => {
      const pkg = args.path.replace('https://esm.sh/', '').split('?')[0].replace(/@[\d.]+$/, '');
      return build.resolve(pkg, { resolveDir: args.resolveDir, kind: args.kind });
    });
  }
};

await esbuild.build({
  entryPoints: [path.join(SRC, 'app.jsx')],
  outfile: path.join(OUT, 'app.js'),
  bundle: true,
  format: 'esm',
  target: ['es2022', 'chrome100', 'safari15'],
  jsx: 'automatic',
  loader: { '.js': 'jsx' },
  minify: offline,
  sourcemap: false,
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  external: offline
    ? ['./vendor/*']
    : ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'https://esm.sh/*', './vendor/*'],
  plugins: offline ? [cdnToNpm] : [],
  logLevel: 'info'
});

for (const f of fs.readdirSync(SRC)) {
  const p = path.join(SRC, f);
  if (fs.statSync(p).isDirectory()) fs.cpSync(p, path.join(OUT, f), { recursive: true });
  else if (/\.(css|webmanifest|png|jpg|svg)$/.test(f) || f === 'sw.js') fs.copyFileSync(p, path.join(OUT, f));
}

let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8').replace('src="app.jsx"', 'src="app.js"');
if (offline) html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, '');
fs.writeFileSync(path.join(OUT, 'index.html'), html);
console.log('Built ' + OUT + '/ (' + (offline ? 'offline bundle' : 'CDN mode') + ')');
