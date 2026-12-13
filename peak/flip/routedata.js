// Table Flip as plain data, for the score server (server/flip.json, checked by server/flip.py): the two terraces,
// the stairs and the gate between them, every table (where it stands, its shape and its mass), and the rules a round
// keeps to (round.js RULES, physics.js CHAIN and tick). The server checks every run against this, so it must match the
// game: routeFingerprint() hashes it, the page sends that hash when a run starts, and the server says "route
// changed" if its copy is stale. To refresh server/flip.json after changing the hall or the rules, run
// `python -X utf8 server/export_route.py flip` and paste the line it prints into the console of flip.html?manual
// (server/README.md, "Table Flip").
import { edge, roofZ, stairs } from './hall.js';
import { RULES } from './round.js';
import { CHAIN, tick } from './physics.js';

// game: the page's round (round.js).
export function flipRoute(game) {
  return {
    v: 1,
    game: 'flip',
    deck: { edge, roofZ, stairs },
    rules: { ...RULES, chain: CHAIN, tick, lower: game.lower.length },
    // x, z, floor (m), yaw (rad), width, depth (m: a round one's width is across), round, mass
    tables: game.tables.map(t => [t.x, t.z, t.floor, t.yaw, t.width, t.depth, t.round ? 1 : 0, t.mass]),
  };
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function routeFingerprint(game) {
  return sha256(JSON.stringify(flipRoute(game)));
}

// server/flip.json: the route and its fingerprint. flip: the page's (window.flip).
export async function exportRoute(flip) {
  const route = flipRoute(flip.game);
  return { ...route, fingerprint: await sha256(JSON.stringify(route)) };
}
