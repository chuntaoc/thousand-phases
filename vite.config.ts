// AEML, NTUST - Thousand Phases: Spirit Forge Academy - build configuration
import { defineConfig, Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { DICT } from './src/i18n/dict';

const ENC_KEY = 'AEML-NTUST-CEE-ThousandPhases';
const BANNER = '/*! Thousand Phases: Spirit Forge Academy | (c) 2026 AEML, NTUST (NTUST CEE Advanced Engineering Materials Laboratory) | code MIT, art & text CC BY-NC 4.0, music generated with Suno | AEML-NTUST-ORIGINAL */';

function encode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ^ ENC_KEY.charCodeAt(i % ENC_KEY.length));
  return 'enc:' + Buffer.from(bin, 'binary').toString('base64');
}

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** FNV-1a over "key=value\n" lines in dictionary order (same as the runtime check) */
function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

function stored(k: string, v: string) {
  return k.startsWith('q.') ? encode(v) : v;
}

function l10nBlock(): { html: string; hash: string } {
  const parts: string[] = ['<div id="tp-l10n" hidden data-owner="AEML, NTUST">'];
  let sig = '';
  for (const [li, lang] of (['zh', 'en'] as const).entries()) {
    parts.push(`<div data-lang="${lang}">`);
    for (const [k, pair] of Object.entries(DICT)) {
      const v = stored(k, pair[li]);
      sig += `${k}=${v}\n`;
      parts.push(`<i data-k="${k}">${escHtml(v)}</i>`);
    }
    parts.push('</div>');
  }
  parts.push('</div>');
  return { html: parts.join(''), hash: fnv(sig) };
}

const block = l10nBlock();

function l10n(): Plugin {
  return {
    name: 'tp-l10n',
    transformIndexHtml(html) {
      return html.replace('<!--L10N-->', block.html);
    },
    generateBundle(_, bundle) {
      // keep JS and CSS pure ASCII: escape anything that slipped through
      for (const f of Object.values(bundle)) {
        if (f.type === 'chunk') {
          f.code = BANNER + '\n' + f.code.replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
        } else if (f.fileName.endsWith('.css') && typeof f.source === 'string') {
          f.source = BANNER + '\n' + f.source.replace(/[^\x00-\x7f]/g, (c) => '\\' + c.charCodeAt(0).toString(16) + ' ');
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __L10N_HASH__: JSON.stringify(block.hash), __BUILD_ID__: JSON.stringify(`AEML-NTUST-${Date.now().toString(36)}`) },
  esbuild: { charset: 'ascii', legalComments: 'none' },
  plugins: mode === 'single' ? [l10n(), viteSingleFile()] : [l10n()],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
}));
