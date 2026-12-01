// Shared app context.  AEML, NTUST
import { Stage } from '../render/stage';
import { GameState } from '../game/state';
import { Meta, loadMeta, saveMeta } from '../game/save';

export const app: { meta: Meta; s: GameState | null; stage: Stage; root: HTMLElement; vp: HTMLElement; paused: boolean } = {
  meta: loadMeta(),
  s: null,
  stage: new Stage(),
  root: document.body,
  vp: document.body,
  paused: false,
};

export function persistMeta() {
  saveMeta(app.meta);
}

/** replace the UI layer (the stage canvas underneath is kept) */
export function setScreen(el: HTMLElement) {
  app.root.innerHTML = '';
  el.classList.add('screen');
  app.root.append(el);
}
