import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bonesFor, musclesOn, COMPLETE_BONES } from '../src/data/attachments.js'

const ids = (list) => list.map((item) => item.id)
const partsOf = (list, id) => list.find((item) => item.id === id).parts

// Cross-checked against the list of muscles on each bone in Gray's Anatomy.
// A change here is a change to the anatomy, so it should be deliberate.
test('every muscle entry on the scapula is listed', () => {
  assert.deepEqual(ids(musclesOn('bone-scapula')), [
    'pec-minor', 'serratus', 'side-delt', 'rear-delt', 'rotator-cuff', 'trapezius',
    'lats', 'rhomboids', 'biceps', 'brachialis', 'triceps', 'neck-front',
  ])
})

test('every muscle entry on the collarbone is listed', () => {
  assert.deepEqual(ids(musclesOn('bone-clavicle')), [
    'chest', 'rib-muscles', 'front-delt', 'trapezius', 'scm', 'neck-front',
  ])
})

test('only the two shoulder girdle bones have a complete list of muscles', () => {
  assert.deepEqual(COMPLETE_BONES, ['bone-scapula', 'bone-clavicle'])
})

test('a muscle is not suggested to itself', () => {
  assert.ok(!ids(musclesOn('bone-scapula', 'trapezius')).includes('trapezius'))
  assert.ok(ids(musclesOn('bone-scapula', 'trapezius')).includes('rhomboids'))
})

test('a part is named only when the rest of the entry does not attach there', () => {
  assert.equal(partsOf(bonesFor('triceps'), 'bone-scapula'), 'long head')
  assert.equal(partsOf(bonesFor('triceps'), 'bone-ulna'), null)
  assert.equal(partsOf(bonesFor('brachialis'), 'bone-scapula'), 'coracobrachialis')
  assert.equal(partsOf(bonesFor('rotator-cuff'), 'bone-scapula'), null)
  assert.equal(partsOf(musclesOn('bone-clavicle'), 'rib-muscles'), 'subclavius')
  assert.equal(partsOf(musclesOn('bone-scapula'), 'neck-front'), 'omohyoid')
})

test('bones come in the order of the bone list', () => {
  assert.deepEqual(ids(bonesFor('pec-minor')), ['bone-ribs', 'bone-scapula'])
})

test('a muscle outside the pilot has no attachments', () => {
  assert.deepEqual(bonesFor('quads'), [])
})
