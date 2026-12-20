// Bootstraps the Chudcord WASM module and hands control to the Rust side.
// Everything after this file - UI, state, protocol - lives in the wasm binary.
import init, { boot } from './pkg/chudcord.js';

const root = document.getElementById('app');

function fail(message) {
  root.textContent = '';
  const card = document.createElement('div');
  card.className = 'cc-boot cc-boot-error';
  card.textContent = message;
  root.appendChild(card);
}

try {
  await init();
  boot();
} catch (error) {
  fail(`Chudcord failed to start: ${error}`);
  console.error(error);
}
