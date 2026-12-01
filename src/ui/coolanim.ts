// Cooling animation: the dot slides down the phase diagram while the micrograph evolves —
// solid cores growing in the liquid, the eutectic or eutectoid appearing at the invariant line,
// coring rings when cooling is fast. AEML, NTUST
import { Material, eqOf, constituents } from '../engine/micro';
import { SYSTEMS, FEC, PBSN, CUAG, MGPB, CUZN } from '../engine/systems';
import { CoolMode } from '../engine/process';
import { PhaseChart } from '../render/chart';
import { renderMicrograph } from '../render/micrograph';
import { customModal, h, btn } from './dom';
import { t, tl } from '../i18n/i18n';
import { sfx } from '../audio/audio';
import { stamp } from '../integrity';
import { tampered } from './state-flags';
import { app } from './ctx';

/** temperatures of the invariant lines that a cooling path crosses, with their message key */
function invariants(m: Material): { T: number; key: string }[] {
  if (!m.sys) return [];
  const out: { T: number; key: string }[] = [];
  if (m.sys === 'PbSn') out.push({ T: PBSN.TE, key: 'eutectic' });
  if (m.sys === 'CuAg') out.push({ T: CUAG.TE, key: 'eutectic' });
  if (m.sys === 'MgPb') out.push({ T: MGPB.TE1, key: 'eutectic' }, { T: MGPB.TE2, key: 'eutectic' });
  if (m.sys === 'FeC') out.push({ T: FEC.TEUT, key: 'eutectic' }, { T: FEC.TED, key: 'eutectoid' });
  if (m.sys === 'CuZn') out.push({ T: CUZN.TP1, key: 'peritectic' }, { T: CUZN.TP2, key: 'peritectic' });
  return out;
}

export function playCooling(before: Material, after: Material, mode: CoolMode): Promise<void> {
  const sys = after.sys ? SYSTEMS[after.sys] : null;
  if (!sys || before.T - after.T < 20) return Promise.resolve();
  const speed = app.meta.settings.textSpeed === 0 ? 0.35 : 1;
  const dur = (mode === 'water' ? 3600 : mode === 'air' ? 5200 : 6400) * speed;
  return customModal<void>((done) => {
    const cv = h('canvas');
    const chartBox = h('div', { class: 'chart-box', style: 'height:520px;flex:1.25' }, cv);
    const microBox = h('div', { class: 'cool-micro' });
    const cap = h('div', { class: 'cool-cap', text: '' });
    const log = h('div', { class: 'cool-log small' });
    const chart = new PhaseChart(cv);
    const path = [{ C: before.C, T: before.T, mode: 'heat' as const }];
    let raf = 0;
    let finished = false;
    let lastSig = '';
    let lastField = '';
    const crossed = new Set<string>();
    const stop = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      chart.destroy();
      done();
    };
    const frameAt = (T: number, k: number): Material => {
      const m: Material = { ...after, T, H: before.H + (after.H - before.H) * k };
      // non-equilibrium products only appear once the path has passed 727 °C
      if (after.sys === 'FeC' && T > FEC.TED) { m.martensite = false; m.bainite = false; }
      return m;
    };
    const t0 = performance.now();
    const tick = () => {
      if (finished) return;
      const k = Math.min(1, (performance.now() - t0) / dur);
      // ease-out: slower near the end so the final structure can be read
      const e = 1 - Math.pow(1 - k, 1.6);
      const T = before.T + (after.T - before.T) * e;
      const m = frameAt(T, e);
      const eq = eqOf(m);
      path[1] = { C: after.C, T, mode } as never;
      chart.set({ sys: sys.id, C: after.C, T, path: path as never, tie: eq.phases.length === 2, lever: false });
      cap.textContent = t('ui.coolNow', { T: Math.round(T), f: eq.field });
      // events
      if (eq.field !== lastField) {
        const liqBefore = lastField.includes('L');
        const liqNow = eq.field.includes('L');
        let msg = '';
        if (lastField === 'L' && liqNow) msg = t('ui.coolEvent.liquidus');
        else if (liqBefore && !liqNow) {
          const inv = invariants(m).find((x) => Math.abs(x.T - T) < 40 && !crossed.has(`${x.key}${x.T}`));
          msg = inv ? t(`ui.coolEvent.${inv.key}`) : t('ui.coolEvent.solidus');
          if (inv) crossed.add(`${inv.key}${inv.T}`);
        } else if (lastField && eq.phases.length > (eqOf(frameAt(T + 15, e)).phases.length)) msg = t('ui.coolEvent.solvus');
        else if (lastField) msg = t('ui.coolEvent.field', { f: eq.field });
        for (const inv of invariants(m)) if (T < inv.T && before.T > inv.T && !crossed.has(`${inv.key}${inv.T}`)) {
          crossed.add(`${inv.key}${inv.T}`);
          if (inv.key === 'eutectoid' && !m.martensite) msg = t('ui.coolEvent.eutectoid');
        }
        if (msg && lastField) {
          const inv = invariants(m).find((x) => Math.abs(x.T - T) < 60);
          log.prepend(h('div', { text: `${Math.round(inv && msg !== t('ui.coolEvent.liquidus') ? inv.T : T)} °C  ${msg}` }));
          sfx('chime');
        }
        lastField = eq.field;
      }
      // re-render the micrograph only when its constituents change noticeably
      const sig = constituents(m).map((c) => `${c.kind}${Math.round(c.f * 25)}`).join('|') + (m.H < 0.99 ? Math.round(m.H * 10) : '');
      if (sig !== lastSig) {
        lastSig = sig;
        const c = renderMicrograph(m, { size: 300 });
        stamp(c, tampered());
        microBox.innerHTML = '';
        microBox.append(c);
      }
      if (k < 1) raf = requestAnimationFrame(tick);
      else {
        skip.remove();
        controls.append(btn(tl('ui.continue'), stop, 'primary'));
      }
    };
    const skip = btn(tl('ui.coolSkip'), () => { stop(); });
    const controls = h('div', { class: 'btns' }, skip);
    raf = requestAnimationFrame(tick);
    return h('div', { class: 'cool-anim' },
      h('h2', { html: `${tl('ui.coolWatch')} ・ ${t(`cool.${mode}`)}` }),
      h('div', { class: 'row', style: 'gap:22px;align-items:stretch' },
        chartBox,
        h('div', { class: 'col', style: 'width:340px;gap:10px' }, microBox, cap, log)),
      controls,
    );
  }, true);
}
