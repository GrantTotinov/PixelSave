// Builds the AVIF encoder in wasm/ and copies it to src/assets/avif.wasm (committed, so the
// extension builds without Rust). Needs Rust with: rustup target add wasm32-unknown-unknown
// Usage: pnpm wasm
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const rustup = join(
  homedir(),
  '.cargo',
  'bin',
  process.platform === 'win32' ? 'cargo.exe' : 'cargo',
);
const cargo = existsSync(rustup) ? rustup : 'cargo';
// cwd wasm/: cargo reads wasm/.cargo/config.toml (SIMD flags) from the working directory.
const build = spawnSync(cargo, ['build', '--release', '--target', 'wasm32-unknown-unknown'], {
  cwd: 'wasm',
  stdio: 'inherit',
});
if (build.status !== 0) process.exit(build.status ?? 1);

const out = 'src/assets/avif.wasm';
copyFileSync('wasm/target/wasm32-unknown-unknown/release/pixelsave_avif.wasm', out);
console.log(`${out}: ${(statSync(out).size / 1024).toFixed(0)} KB`);
