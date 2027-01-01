import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { muscleForMesh } from '../src/data/index.js'
import { loadGlb } from './glb.mjs'

const file = (name) => fileURLToPath(new URL(`../public/models/${name}`, import.meta.url))
const ADDED_GLB = file('foot-muscles.glb')
const ADDED_LIST = file('foot-muscles.structures.json')

const ADDED = ['left', 'right'].flatMap((side) => [
  `${side[0].toUpperCase()}${side.slice(1)} quadratus plantae`,
  `${side[0].toUpperCase()}${side.slice(1)} extensor digitorum brevis`,
  `Dorsal interossei of ${side} foot`,
])

const added = async () => {
  assert.ok(existsSync(ADDED_GLB), 'public/models/foot-muscles.glb is missing')
  return loadGlb(ADDED_GLB)
}

test('the three added muscles belong to Foot Muscles, on both sides', () => {
  const listed = existsSync(ADDED_LIST) ? JSON.parse(readFileSync(ADDED_LIST)) : []
  assert.deepEqual(listed.map((s) => s.name).sort(), [...ADDED].sort())
  for (const name of ADDED) assert.equal(muscleForMesh(name)?.id, 'foot', name)
})

test('every listed muscle is a mesh with the same name and layer', async () => {
  const meshes = await added()
  const listed = JSON.parse(readFileSync(ADDED_LIST))
  assert.deepEqual(
    meshes.map((m) => [m.name, m.extras.layer]).sort(),
    listed.map((s) => [s.name, s.layer]).sort(),
  )
  const layer = Object.fromEntries(listed.map((s) => [s.name, s.layer]))
  assert.equal(layer['Left extensor digitorum brevis'], 'superficial muscles')
  assert.equal(layer['Left quadratus plantae'], 'deep muscles')
  assert.equal(layer['Dorsal interossei of left foot'], 'deep muscles')
})

// Signed volume of a closed surface: positive when its faces point outward.
const volume = ({ V, F }) => {
  let sum = 0
  for (let i = 0; i < F.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => V.slice(3 * F[i + k], 3 * F[i + k] + 3))
    sum += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
  }
  return sum / 6
}

// Triangle count of each connected piece.
const pieces = ({ F }) => {
  const parent = []
  const find = (x) => {
    parent[x] ??= x
    while (parent[x] !== x) x = parent[x] = parent[parent[x]]
    return x
  }
  for (let i = 0; i < F.length; i += 3) for (const k of [1, 2]) parent[find(F[i])] = find(F[i + k])
  const size = {}
  for (let i = 0; i < F.length; i += 3) size[find(F[i])] = (size[find(F[i])] ?? 0) + 1
  return Object.values(size)
}

test('each added muscle faces outward and has no loose fragments', async () => {
  for (const mesh of await added()) {
    assert.ok(volume(mesh) > 0, `${mesh.name} is inside out`)
    assert.ok(Math.min(...pieces(mesh)) >= 50, `${mesh.name} has fragments: ${pieces(mesh)}`)
  }
})

test('the right foot mirrors the left', async () => {
  const meshes = await added()
  const centre = (m) => [0, 1, 2].map((k) => m.V.filter((_, i) => i % 3 === k).reduce((a, b) => a + b) / (m.V.length / 3))
  for (const left of meshes.filter((m) => m.extras.side === 'left')) {
    const right = meshes.find((m) => m.name === left.name.replace('Left', 'Right').replace('left', 'right'))
    const [a, b] = [centre(left), centre(right)]
    assert.ok(a[0] > 0 && Math.abs(a[0] + b[0]) < 0.001, left.name)
    assert.ok(Math.hypot(a[1] - b[1], a[2] - b[2]) < 0.001, left.name)
  }
})

// Distance from a point to the nearest vertex.
const nearest = (p, V) => {
  let best = Infinity
  for (let i = 0; i < V.length; i += 3) best = Math.min(best, Math.hypot(V[i] - p[0], V[i + 1] - p[1], V[i + 2] - p[2]))
  return best
}
const gap = (mesh, bone) => {
  let best = Infinity
  for (let i = 0; i < mesh.V.length; i += 3) best = Math.min(best, nearest(mesh.V.slice(i, i + 3), bone.V))
  return best
}

// Catches a muscle placed with the wrong turn or shift: it would float off its bones.
test('each added muscle reaches the bones it starts on', async () => {
  const meshes = await added()
  const body = await loadGlb(file('ecorche.meshopt.glb'))
  const bone = (name) => body.find((m) => m.name === name)
  const metatarsals = (side) => ['first', 'second', 'third', 'fourth', 'fifth'].map((n) => `${side} ${n} metatarsal bone`)
  for (const [Side, side] of [['Left', 'left'], ['Right', 'right']]) {
    const expected = {
      [`${Side} quadratus plantae`]: [`${Side} calcaneus`],
      [`${Side} extensor digitorum brevis`]: [`${Side} calcaneus`],
      [`Dorsal interossei of ${side} foot`]: metatarsals(Side),
    }
    for (const [name, bones] of Object.entries(expected)) {
      for (const b of bones) {
        const distance = gap(meshes.find((m) => m.name === name), bone(b)) * 1000
        assert.ok(distance < 4, `${name} is ${distance.toFixed(1)} mm from ${b}`)
      }
    }
  }
})
