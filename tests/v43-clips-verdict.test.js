import test from 'node:test';
import assert from 'node:assert/strict';
import { passesClipCheck } from './v43-lab/clips/verdict.mjs';

const controls = [
  { clip: 'boxing', errors: 0, rejected: 0, matched: 1,
    bursts: [{ hits: 1 }], validMs: 750 },
  { clip: 'motion', errors: 0, rejected: 0, strikes: 0, rawCycles: 6,
    validCycles: 6, validMs: 1000,
    labels: Array.from({ length: 6 }, () => ({ okUp: 1, okDown: 1 })) },
];

for (const control of controls) {
  test(`V4.3 ${control.clip} | otherwise successful replay passes with zero errors`, () => {
    assert.equal(passesClipCheck(control, control), true);
  });
  test(`V4.3 ${control.clip} | a page error alone fails an otherwise successful replay`, () => {
    assert.equal(passesClipCheck({ ...control, errors: 1 }, control), false);
  });
  test(`V4.3 ${control.clip} | multiple counted runtime or network errors fail the replay`, () => {
    assert.equal(passesClipCheck({ ...control, errors: 2 }, control), false);
  });
}

test('V4.3 clips | existing movement and usable-data requirements remain active', () => {
  const [boxing, motion] = controls;
  assert.equal(passesClipCheck({ ...boxing, matched: 0, bursts: [{ hits: 0 }] }, boxing), false);
  assert.equal(passesClipCheck({ ...motion, strikes: 1 }, motion), false);
  assert.equal(passesClipCheck({ ...motion, validCycles: 0, validMs: 0 }, motion), false);
  for (const row of controls) {
    assert.equal(passesClipCheck({ ...row, rejected: 1 }, row), false);
    assert.equal(passesClipCheck({ ...row, validMs: row.validMs - 1 }, row), false);
  }
});
