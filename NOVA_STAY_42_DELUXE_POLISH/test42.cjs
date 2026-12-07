// Static navigation collision smoke tests extracted from the actual JSX source.
// No frontend/backend packages or network required. Run: node test42.cjs
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const p = require('node:path').join(__dirname, 'client', 'src', 'RoomWalk3D.jsx');
const src = fs.readFileSync(p, 'utf8');
const m = src.match(/const BARRIERS = \[[\s\S]*?\nfunction ScreenArrow/);
assert.ok(m, 'Could not extract collision definitions from JSX');
const body = m[0].slice(0,-'function ScreenArrow'.length);
const api = vm.runInNewContext(`const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));\n${body}\n({ clampPosition, START, AVATAR_RADIUS })`);
const checks = [
  ['entry is accessible', api.START.x, api.START.z, true],
  ['bed is solid', 2.6, -.5, false],
  ['lounge chair is solid', -2.7, -2, false],
  ['inside the wall is forbidden', 4.01, 0, false],
  ['floor centre is accessible', 0, 0, true],
  ['outside balcony window is forbidden', 0, -4.6, false],
];
for(const [label,x,z,allowed] of checks){
  assert.equal(api.clampPosition(x,z),allowed,label);
  console.log(`PASS ${label}`);
}
assert.ok(api.AVATAR_RADIUS>=.2,'Avatar radius too small');
assert.ok(src.includes('const wheelWalk=e=>'),'Physical wheel movement missing');
assert.ok(src.includes('NOVA STAY 42'),'Version marker missing');
console.log('NOVA STAY 42 navigation smoke tests passed.');
