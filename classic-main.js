// Boots the ChudCord Classic app. All feature logic lives in the Rust/WASM module.
import init, { boot_classic, cc_file_cb, cc_gif_cb, cc_voice_cb, cc_side_resize } from './pkg/chudcord.js';

const root = document.getElementById('app');

function fail(message) {
  if (!root) return;
  root.innerHTML = '';
  const card = document.createElement('div');
  card.className = 'cc-boot cc-boot-error';
  card.style.cssText = 'padding:24px;color:#fff;font:15px system-ui';
  card.textContent = message;
  root.appendChild(card);
}

window.ccFileCb = cc_file_cb;
window.ccGifCb = cc_gif_cb;
window.ccVoiceCb = cc_voice_cb;
window.ccSideResize = cc_side_resize;

try {
  await init();
  boot_classic();
} catch (error) {
  fail(`ChudCord Classic failed to start: ${error}`);
  console.error(error);
}
