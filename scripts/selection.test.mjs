import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BONES, boneForMesh } from '../src/data/bones.js'
import * as S from '../src/data/selection.js'

const set = (hash) => S.parse(hash)

test('an old single-muscle link still works', () => {
  assert.deepEqual(set('#muscle/lats'), { type: 'muscle', ids: ['lats'], focus: 'lats', hidden: false })
})

test('a link keeps muscles, bones, the one being read and the hidden state', () => {
  const hash = '#muscle/serratus,bone-scapula*,rhomboids/hide'
  assert.deepEqual(set(hash), {
    type: 'muscle',
    ids: ['serratus', 'bone-scapula', 'rhomboids'],
    focus: 'bone-scapula',
    hidden: true,
  })
  assert.equal(S.format(set(hash)), hash)
})

test('unknown and repeated ids are dropped, and nothing known means no selection', () => {
  assert.deepEqual(set('#muscle/serratus,nope,serratus,toString').ids, ['serratus'])
  assert.equal(set('#muscle/nope'), null)
  assert.equal(set('#exercise/constructor'), null)
  assert.equal(set(''), null)
})

test('adding keeps the one being read; adding twice changes nothing', () => {
  const next = S.add(set('#muscle/serratus'), 'rhomboids')
  assert.deepEqual(next.ids, ['serratus', 'rhomboids'])
  assert.equal(next.focus, 'serratus')
  assert.equal(S.add(next, 'rhomboids'), next)
})

test('adding with nothing selected starts a selection', () => {
  assert.deepEqual(S.add(null, 'lats'), set('#muscle/lats'))
})

test('nothing can be added to an exercise', () => {
  const squat = set('#exercise/squat')
  assert.equal(S.add(squat, 'lats'), squat)
})

test('removing the one being read moves to the first left, and the last cannot be removed', () => {
  const next = S.remove(set('#muscle/serratus,rhomboids*'), 'rhomboids')
  assert.deepEqual(next, set('#muscle/serratus'))
  assert.equal(S.remove(next, 'serratus'), next)
})

test('picking a selected item reads it; picking another replaces the set but keeps others hidden', () => {
  const both = set('#muscle/serratus,rhomboids/hide')
  assert.equal(S.format(S.pick(both, 'rhomboids')), '#muscle/serratus,rhomboids*/hide')
  assert.equal(S.format(S.pick(both, 'lats')), '#muscle/lats/hide')
})

test('picking an exercise keeps others hidden', () => {
  assert.equal(S.format(S.pickExercise(set('#muscle/lats/hide'), 'squat')), '#exercise/squat/hide')
})

test('an exercise can hide the other muscles', () => {
  assert.equal(S.format(S.toggleHidden(set('#exercise/squat'))), '#exercise/squat/hide')
})

test('a background tap only clears a single item with the others showing', () => {
  assert.equal(S.canDismiss(set('#muscle/lats')), true)
  assert.equal(S.canDismiss(set('#muscle/lats/hide')), false)
  assert.equal(S.canDismiss(set('#muscle/lats,rhomboids')), false)
  assert.equal(S.canDismiss(null), false)
})

test('the camera is left alone while something stays selected', () => {
  const one = set('#muscle/serratus')
  assert.equal(S.keepsCamera(one, set('#muscle/serratus,rhomboids')), true)
  assert.equal(S.keepsCamera(one, set('#muscle/lats')), false)
  assert.equal(S.keepsCamera(null, one), false)
  assert.equal(S.keepsCamera(one, null), false)
})

test('both sides of a bone, and every rib, are one item', () => {
  assert.equal(boneForMesh('Left scapula'), 'bone-scapula')
  assert.equal(boneForMesh('Right scapula'), 'bone-scapula')
  assert.equal(boneForMesh('Left eighth rib'), 'bone-ribs')
  assert.equal(boneForMesh('Right fifth costal cartilage'), 'bone-ribs')
  assert.equal(boneForMesh('Right cornea'), undefined)
})

test('every skeleton mesh is grouped unless it is not a bone, and every group has a mesh', () => {
  const structures = JSON.parse(
    readFileSync(new URL('../public/models/ecorche.structures.json', import.meta.url)),
  )
  const notBone = /cornea|sclera|ear|tooth|nasal cartilage|alar cartilage/i
  const used = new Set()
  for (const s of structures.filter((s) => s.layer === 'skeleton')) {
    const id = boneForMesh(s.name)
    if (id) used.add(id)
    else assert.match(s.name, notBone)
  }
  assert.deepEqual([...used].sort(), BONES.map((b) => b.id).sort())
})
