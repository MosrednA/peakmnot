import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Group, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dancer } from '../peak/fever/dance.js';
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

async function loadDancer() {
  const file = await readFile(new URL('../models/mnot.glb',import.meta.url));
  const {scene:model} = await new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'');
  const root = new Group();
  root.add(model);
  return dancer({model,root});
}

test('the supporting shoe stays planted through four step patterns and a spin lands flat',async()=>{
  const player = await loadDancer();
  player.dance(0,false);
  const stance = player.feet();
  function planted(foot,i) {
    const position = new Vector3().fromArray(foot.position);
    const rotation = new Quaternion().fromArray(foot.rotation).normalize();
    assert.ok(position.distanceTo(new Vector3(i===0?.19:-.19,.075,0)) < .00001);
    assert.ok(rotation.angleTo(new Quaternion().fromArray(stance[i].rotation).normalize()) < .0001);
  }
  for(let frame=0;frame<512;frame++) {
    const b = frame/32;
    player.dance(b,true);
    const feet = player.feet();
    const index = Math.floor(b)%2===0 ? 1 : 0;
    planted(feet[index],index);
    if(b%1===0) planted(feet[1-index],1-index);
    if(b%4===.5) assert.ok(feet[1-index].position[1]>.2);
  }
  player.move(8,16);
  player.dance(16.65,false);
  assert.ok(player.feet().every(f=>f.position[1]>.55));
  player.dance(18,false);
  player.feet().forEach(planted);
});

test('moonwalk alternates fixed toes and sliding soles across six steps',async()=>{
  const player = await loadDancer();
  player.dance(0,true);
  const flat = player.feet().map(({rotation},i)=>new Quaternion()
    .setFromAxisAngle(new Vector3(0,1,0),i===0?-.14:.14)
    .multiply(new Quaternion().fromArray(rotation)).invert());
  player.special(0,0);
  for(let step=0;step<6;step++) {
    const i = step%2 ? 0 : 1;
    let pivot, start;
    for(let frame=0;frame<=32;frame++) {
      assert.equal(player.dance(1+step+frame/32,true),'Moonwalk');
      const feet = player.feet();
      const toe = new Vector3(0,-.08,.16).applyQuaternion(flat[i])
        .applyQuaternion(new Quaternion().fromArray(feet[i].rotation))
        .add(new Vector3().fromArray(feet[i].position));
      const sliding = new Vector3().fromArray(feet[1-i].position);
      pivot ??= toe;
      start ??= sliding;
      assert.ok(toe.distanceTo(pivot)<.0001);
      assert.ok(Math.abs(sliding.y-.075)<.0001);
      if(frame===32) assert.ok(start.distanceTo(sliding)>.4);
    }
  }
});

test('robot locks between strokes, worm kicks up, reset clears overrides',async()=>{
  const player = await loadDancer();
  assert.equal(player.dance(9.2,false),'The Robot');
  const locked = player.feet();
  player.dance(9.45,false);
  player.feet().forEach(({position,rotation},i)=>{
    assert.ok(position.every((n,j)=>Math.abs(n-locked[i].position[j])<1e-6));
    assert.ok(rotation.every((n,j)=>Math.abs(n-locked[i].rotation[j])<1e-6));
  });
  assert.equal(player.dance(82.25,false),'The Worm');
  assert.ok(player.feet().every(f=>f.position[1]>.7));
  player.special(1,83);
  assert.equal(player.dance(84,true),'The Robot');
  player.reset();
  assert.equal(player.dance(84,true),undefined);
});
