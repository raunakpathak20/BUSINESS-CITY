import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kit, KIT_MATS } from '../client/src/world/geo.js';

test('street batches retain every triangle and separate distant blocks for culling', () => {
  const kit = new Kit();
  for (let i = 0; i < 512; i++) {
    kit.box(1, 1, 1, '#617e82', { x: i % 2 ? -302 : 302, z: 20 + i % 60 }, 'metal');
  }
  kit.box(1, .1, 1, '#fff6cf', { x: -302, z: 20 }, 'glow');
  const group = kit.build({ tiled: true });
  const metal = group.children.filter(mesh => mesh.material === KIT_MATS.metal);
  assert.equal(metal.length, 2);
  for (const mesh of metal) {
    mesh.geometry.computeBoundingSphere();
    assert.ok(mesh.geometry.boundingSphere.radius < 32);
    assert.equal(mesh.geometry.attributes.position.count / 3, 256 * 12);
    assert.ok(mesh.castShadow && mesh.receiveShadow);
  }
  assert.equal(group.children.find(mesh => mesh.material === KIT_MATS.glow).castShadow, false);
  assert.equal(kit.build().children.length, 0);
});
