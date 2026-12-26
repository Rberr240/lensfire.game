// Pour les tests Node : résout les noms de l'importmap et laisse le module WebAssembly lire son fichier local.
import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
const V = new URL('../vendor/recast/', import.meta.url);
const MAP = { '@recast-navigation/core': new URL('core.js', V).href, '@recast-navigation/generators': new URL('generators.js', V).href };
registerHooks({ resolve: (s, c, next) => next(MAP[s] || s, c) });
const web = globalThis.fetch;
globalThis.fetch = async (u, o) => (String(u).startsWith('file:') ? new Response(await readFile(new URL(u)), { headers: { 'Content-Type': 'application/wasm' } }) : web(u, o));
