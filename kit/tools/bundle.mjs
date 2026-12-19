// Only app code is bundled. The staged kit reads per-build files alongside its modules,
// and the emulator replaces ./kit/mgu when it starts the app.
import { build } from 'esbuild';

const [entry] = process.argv.slice(2);
await build({
  entryPoints: [entry],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node8.16',
  plugins: [
    {
      name: 'staged-kit',
      setup(builder) {
        builder.onResolve({ filter: /^\.\/kit\// }, ({ path }) => ({ path, external: true }));
      },
    },
  ],
});
