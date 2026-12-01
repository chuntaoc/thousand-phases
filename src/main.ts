// Thousand Phases: Spirit Forge Academy — entry point.  (c) AEML, NTUST
import './style.css';
import { app } from './ui/ctx';
import { loadFromDom } from './i18n/i18n';
import { applySettings } from './ui/menus';
import { fitFrame } from './ui/widgets';
import { installKeyboard, onCmd } from './ui/input';
import { showTitle } from './ui/title';
import { unlockAudio } from './audio/audio';
import { verify, OWNER } from './integrity';
import { setTampered } from './ui/state-flags';
import { togglePause, toggleFullscreen, showHelp } from './ui/menus';

async function boot() {
  loadFromDom();
  app.root = document.getElementById('root')!;
  app.vp = document.getElementById('vp')!;
  applySettings();
  fitFrame();
  window.addEventListener('resize', fitFrame);
  document.addEventListener('fullscreenchange', fitFrame);
  await app.stage.init(document.getElementById('stage-host')!, app.meta.settings.renderer, app.meta.settings.quality);
  app.stage.fxEnabled = app.meta.settings.fx;
  fitFrame();
  installKeyboard();
  onCmd((c) => {
    if (c === 'pause') { togglePause(); return true; }
    if (c === 'fullscreen') { toggleFullscreen(); return true; }
    if (c === 'help' && !document.querySelector('.overlay')) { showHelp(); return true; }
    return false;
  });
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  const integ = verify();
  if (!integ.ok) {
    setTampered(true);
    const bar = document.createElement('div');
    bar.className = 'tamper';
    bar.textContent = `Unofficial or modified copy (${integ.reasons.join(', ')}). Original: ${OWNER}.`;
    app.vp.append(bar);
  }
  showTitle();
  (window as unknown as { __tp: typeof app }).__tp = app;
}

boot();
