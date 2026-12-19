# Development guide for agents

## Getting started

Use Node.js 22.13+ with npm and Python 3 on the development machine. Run `npm ci` at the repository root.
The head unit runs Node 8.16.2. Keep dependencies for the build in the root package and commit lockfile changes.

## App layout

- Each app keeps its manifest, settings and screens in `apps/<id>/app.json`. Check these before changing settings or signals.
- The build selects `src/main.ts` for a migrated app or `main.js` for an existing JavaScript app. Keep one entry point per app.
- Use [Redline's module map](apps/redline/README.md#for-developers) when changing the HUD, rendering, shifts, telemetry or logging. Keep new app code under `src/`. Preserve upstream code and notices in `src/vendor/`.
- Import local TypeScript modules by relative path. Use `require('./kit/...')` for shared kit code from any source directory. The bundler preserves these paths for the staged runtime and emulator. Keep optional, lazy imports lazy.
- `kit/tools/build.py` builds both offline previews and installable packages. `kit/tools/bundle.mjs` produces the CommonJS app bundle. Keep runtime data outside the source tree. The shared kit, fonts, localization and generated settings live beside the bundle.
- Run `npm run format` for TypeScript. Use one declaration per statement, keep related variables together, and leave a blank line between functions and around blocks. Oxlint applies `one-var` and the ESLint Stylistic spacing rules alongside Oxfmt.
- Use existing JavaScript conventions in unmigrated apps. Limit formatting to the files in the TypeScript pipeline.

## Development loop

1. Run `npm run emu` to start Redline at http://localhost:8077. Saves under the app and kit runtime trigger rebuilds. Other apps can use `node kit/tools/emu.js <id>`.
2. Run `npm run format`, then `npm run build:store` after app source or bundler changes. Commit each generated `apps/<id>/prebuilt/app.js` alongside its source. Run `npm run check` for TypeScript, Oxlint, Oxfmt and bundle freshness. Keep strict mode enabled. Type callback parameters and narrow nullable vehicle readings before using them. Use the Node 8 declarations for the staged runtime.
3. Run `npm test`. It compiles test modules into `dist/tests`, builds a Redline preview, exercises the bundle through the emulator stub and runs the related suites in separate processes.
4. For a focused module test, run `npm run test:compile` after source changes, then e.g. `node kit/tools/test_redline_fuel.js`. For the packaged entry point, run `npm run build` then `node kit/tools/test_redline_bundle.js`.
5. For runtime changes, use the same compiled output with Node 8.16.2 via `node kit/tools/redline_tests.js`. The app-tests workflow runs this on both Node versions. Add regression coverage for changed behavior, including missing data and demo mode.
6. Run `python3 kit/tools/test_store_build.py` to exercise Redline's MGU Store install with a mock SDK. The Store supplies `MGU_OUT`, the selected app folder and the shared files in `mgu-repo.json`. Keep that build offline and independent of npm. Update the shared list if packaging needs new files outside the app.

## Runtime constraints

- esbuild lowers syntax. Check that runtime APIs exist on Node 8, including filesystem and timer behavior.
- Handle callback failures, especially timers, signals and render paths. A crash can cause MainApp to wipe app data. Keep demo drives isolated from learned data and live controls.
- Check both the kit Recorder and software Canvas where applicable. Keep blocking I/O out of per-frame paths.
- Use offline preview builds for local verification. Keep BMW SDK files, vehicle data and generated packages out of version control.
