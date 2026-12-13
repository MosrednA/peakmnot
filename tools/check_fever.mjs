import test from 'node:test';
import assert from 'node:assert/strict';
import { beat, chart, round, length } from '../peak/fever/chart.js';

test('full chart, including chords and spins, awards each note once',()=>{
  const game = round();
  for(const {i,key} of chart()) {
    assert.ok(key>=0 && key<=8);
    assert.equal(game.advance(i),false);
    assert.equal(game.press(key,i),'Perfect!');
  }
  game.advance(length);
  assert.equal(game.stats.best,chart().length);
  assert.equal(game.stats.missed,0);
});
test('early, late, duplicate and wrong inputs',()=>{
  const g=round();
  assert.equal(g.press(0,-.12/beat),'Good!');
  assert.equal(g.press(0,0),'Off beat');
  assert.equal(g.press(1,2),'Off beat');
  assert.equal(g.press(3,2+.07/beat),'Perfect!');
  assert.equal(g.advance(4+.18/beat),true);
  assert.equal(g.stats.combo,0);
  assert.equal(g.stats.missed,1);
  assert.equal(g.stats.score,160);
});
test('freestyle pays once per beat with a bonus for changing moves',()=>{
  const g=round();
  for(const i of [80,80,81,82]) g.press(i===82?3:1,i);
  assert.equal(g.stats.freestyle,3);
  assert.equal(g.stats.score,350);
});
