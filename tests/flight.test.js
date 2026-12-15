import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { ANCHORS, DISTRICTS, WORLD_HALF, areaAt } from '../shared/config.js';
import { seedDemo } from '../shared/seed.js';
import { publicCity } from '../shared/engine.js';
import { skylineIndex, landingSite, scenicRoute } from '../client/src/world/flight.js';
import { JET, createJetPhysics, createRings, ringCourse } from '../client/src/world/jet.js';

const anchors = ANCHORS.map(def => ({ def, id:'anchor:' + def.id }));
const highRise = { x: -143, z: 215, hw: 14, hd: 14, h: 225 };
const height = skylineIndex([highRise, { ...highRise, h: 116 }]);

test('skyline covers wing clearance, closest camera limits and the tallest overlapping roof', () => {
  assert.equal(height(-143,215),225);
  assert.equal(height(-117,215),225);
  assert.equal(skylineIndex([highRise],2)(-117,215),14);
  assert.equal(height(-30,215),14);
});

test('the tour visits all eight districts with or without tenants, above the roof line', () => {
  const now = Date.UTC(2026,11,14), buildings = publicCity(seedDemo(now),now).buildings;
  for (const list of [buildings, []]) {
    const route = scenicRoute(list, anchors, height);
    const pos = new Vector3(), state = {};
    assert.deepEqual(new Set(route.stops.map(s => s.district)), new Set(Object.keys(DISTRICTS)));
    for (const [i,stop] of route.stops.entries()) {
      assert.equal(areaAt(stop.x,stop.z).id,stop.district);
      assert.ok([...list,...anchors].some(b => b.id === stop.bid));
      route.jump(i); route.step(0,pos,state);
      assert.equal(route.index,i);
      assert.ok(Math.hypot(pos.x-stop.x,pos.z-stop.z) <= 2);
    }
    route.jump(-1);
    assert.equal(route.index,7);
    route.jump(0);
    const seen = new Set();
    for (let n=0; n<2000; n++) {
      const done = route.step(.05,pos,state);
      seen.add(route.index);
      assert.ok(pos.y >= height(pos.x,pos.z)+15);
      assert.ok([state.h,state.y,state.roll,state.pitch,state.v].every(Number.isFinite));
      if (done) break;
    }
    assert.equal(seen.size,8);
    assert.equal(route.progress,1);
  }
});

test('manual flight accelerates, banks, respects the ceiling and safely clears a roof', () => {
  const jet = createJetPhysics(), pos = new Vector3(-143,60,0);
  Object.assign(jet.st, { y:pos.y, h:0 });
  for (let n=0; n<100; n++) {
    jet.step(.05,pos,{throttle:1,climb:-1},height,()=>0,574);
    assert.ok(pos.y >= height(pos.x,pos.z)+9);
    assert.ok(jet.st.v<=JET.max);
  }
  assert.ok(pos.z > highRise.z + highRise.hd);
  jet.step(.05,pos,{turn:1},height,()=>0,574);
  assert.ok(jet.st.h>0 && jet.st.roll>0);
  jet.st.y = JET.ceiling;
  for (let n=0; n<100; n++) jet.step(.05,pos,{climb:1,throttle:-1},height,()=>0,574);
  assert.ok(pos.y<=JET.ceiling);
  assert.equal(jet.st.v,JET.min);
});

test('a landing requested over water or a building reaches an unblocked spot', () => {
  const blocked = (x,z) => Math.max(Math.abs(x),Math.abs(z))>WORLD_HALF || height(x,z)>20;
  for (const [x,z] of [[-143,215],[704,-640],[5,621],[0,0]]) {
    const p = landingSite(x,z,blocked);
    assert.ok(!blocked(p.x,p.z));
  }
});

test('a new building between two rings lifts the whole lap, including the launch approach', () => {
  const gates = ringCourse(), mid = gates[2].clone().lerp(gates[3],.5);
  const updated = ringCourse((x,z) => Math.hypot(mid.x-x,mid.z-z)<5 ? 240 : 0);
  assert.equal(updated.length,14);
  assert.ok(updated.every(p => p.y>=270 && p.y<JET.ceiling));
});

test('flying through the finish awards one lap and requires leaving before starting again', t => {
  // Only label text is rasterised by createRings. No GL renderer is needed.
  const context = { measureText:()=>({width:64}), beginPath(){}, roundRect(){}, fill(){}, fillText(){} };
  globalThis.document = {createElement:()=>({getContext:()=>context})};
  t.after(()=>{ delete globalThis.document; });
  const r = createRings(new Group());
  r.fit(height);
  const first = r.course[0];
  assert.equal(r.update(1,first,false),null);
  for (const [i,point] of r.course.entries()) {
    assert.equal(r.update(i*3,point,true).type,i?'ring':'start');
  }
  assert.equal(r.update(42,first,true).type,'finish');
  assert.equal(r.update(43,first,true),null);
  assert.equal(r.update(44,r.course[1],true),null);
  assert.equal(r.update(45,first,true).type,'start');
});
