// Builds the AVIF encoder in wasm/ and copies it to public/avif.wasm (committed, so the
// extension builds without Rust). Needs Rust with: rustup target add wasm32-unknown-unknown
// Usage: pnpm wasm
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const cargoHome = process.env.CARGO_HOME ?? join(homedir(), '.cargo');
const rustup = join(cargoHome, 'bin', process.platform === 'win32' ? 'cargo.exe' : 'cargo');
const cargo = existsSync(rustup) ? rustup : 'cargo';

const flags = [
  // WebAssembly SIMD (Chrome 91+, Firefox 89+) lets the compiler vectorize rav1e's Rust code.
  '-C',
  'target-feature=+simd128',
  // Keep local paths (user name, cargo cache) out of the shipped binary. Panic messages embed
  // source paths; with these, builds on different machines match more closely too.
  `--remap-path-prefix=${cargoHome}=/cargo`,
  `--remap-path-prefix=${resolve('wasm')}=/pixelsave`,
];
const build = spawnSync(cargo, ['build', '--release', '--target', 'wasm32-unknown-unknown'], {
  cwd: 'wasm',
  stdio: 'inherit',
  // Encoded form: paths may contain spaces. Replaces any RUSTFLAGS from the environment.
  env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join('\x1f') },
});
if (build.status !== 0) process.exit(build.status ?? 1);

const out = 'public/avif.wasm';
copyFileSync('wasm/target/wasm32-unknown-unknown/release/pixelsave_avif.wasm', out);
console.log(`${out}: ${(statSync(out).size / 1024).toFixed(0)} KB`);
