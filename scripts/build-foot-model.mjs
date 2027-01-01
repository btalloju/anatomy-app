// Builds public/models/foot-muscles.glb: the three foot muscles the Écorché model lacks,
// taken from BodyParts3D release 3.0 and placed on the app's foot.
//
//   1. Download BodyParts3D_3.0_obj_99.zip (134 MB) from
//      https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/
//   2. Unzip it, then: node scripts/build-foot-model.mjs <folder with the .obj files>
//
// Colouring, shading, simplification and the 1.2 mm swelling of superficial muscles are adapted
// from Écorché's tools/stage2.mjs and tools/export-glb.mjs, so that the new muscles look like
// their neighbours. Those parts carry Écorché's licence:
//
//   MIT License
//
//   Copyright (c) 2026 Charleeh
//
//   Permission is hereby granted, free of charge, to any person obtaining a copy
//   of this software and associated documentation files (the "Software"), to deal
//   in the Software without restriction, including without limitation the rights
//   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
//   copies of the Software, and to permit persons to whom the Software is
//   furnished to do so, subject to the following conditions:
//
//   The above copyright notice and this permission notice shall be included in all
//   copies or substantial portions of the Software.
//
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
//   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
//   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
//   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
//   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
//   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
//   SOFTWARE.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MeshoptSimplifier } from 'meshoptimizer'
import { loadGlb } from './glb.mjs'

const objDir = process.argv[2]
if (!objDir) throw new Error('usage: node scripts/build-foot-model.mjs <folder with BodyParts3D 3.0 .obj files>')
const models = (name) => fileURLToPath(new URL(`../public/models/${name}`, import.meta.url))

// Release 3.0 element of each left muscle, and the FMA id of its right twin.
const MUSCLES = [
  { fma: 'FMA51143', right: 'FMA51142', layer: 'superficial muscles', name: (side) => `${side} extensor digitorum brevis` },
  { fma: 'FMA37466', right: 'FMA37465', layer: 'deep muscles', name: (side) => `${side} quadratus plantae` },
  { fma: 'FMA74141', right: 'FMA74140', layer: 'deep muscles', name: (side) => `Dorsal interossei of ${side.toLowerCase()} foot` },
]
// Left foot muscles that both releases have, used to measure where 3.0 muscles sit.
const SHARED = /of left foot$|hallucis brevis$|^Left (abductor hallucis|flexor digitorum brevis)$/
const FOOT_BONE = /(calcaneus|talus|navicular|cuboid|cuneiform|metatarsal|toe\b)/i
const FRAGMENT = 100 // triangles; the real pieces have hundreds

// ---------- meshes ----------

// BodyParts3D is in millimetres with Z up; the app is in metres with Y up, facing +Z.
function loadObj(fma) {
  const V = []
  const F = []
  const seen = new Map()
  const remap = []
  for (const line of readFileSync(join(objDir, `${fma}.obj`), 'utf8').split('\n')) {
    const [kind, ...p] = line.trim().split(/\s+/)
    if (kind === 'v') {
      const key = p.join()
      if (!seen.has(key)) {
        seen.set(key, V.length / 3)
        V.push(p[0] / 1000, p[2] / 1000, -p[1] / 1000)
      }
      remap.push(seen.get(key))
    } else if (kind === 'f') {
      const i = p.map((s) => remap[parseInt(s, 10) - 1])
      for (let k = 2; k < i.length; k++) F.push(i[0], i[k - 1], i[k])
    }
  }
  return { V, F }
}

const points = ({ V }) => Array.from({ length: V.length / 3 }, (_, i) => V.slice(3 * i, 3 * i + 3))
const sub = (a, b) => a.map((v, k) => v - b[k])
const add = (a, b) => a.map((v, k) => v + b[k])
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mapPoints = (mesh, f) => ({ ...mesh, V: points(mesh).flatMap(f) })

// Area-weighted centre of a surface, so vertex density does not bias it.
function centroid({ V, F }) {
  let area = 0
  let sum = [0, 0, 0]
  for (let i = 0; i < F.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => V.slice(3 * F[i + k], 3 * F[i + k] + 3))
    const size = Math.hypot(...cross(sub(b, a), sub(c, a))) / 2
    area += size
    sum = add(sum, [0, 1, 2].map((k) => (size * (a[k] + b[k] + c[k])) / 3))
  }
  return sum.map((v) => v / area)
}

// Drops small loose pieces and the vertices only they used.
function clean({ V, F }) {
  const parent = []
  const find = (x) => {
    parent[x] ??= x
    while (parent[x] !== x) x = parent[x] = parent[parent[x]]
    return x
  }
  for (let i = 0; i < F.length; i += 3) for (const k of [1, 2]) parent[find(F[i])] = find(F[i + k])
  const size = {}
  for (let i = 0; i < F.length; i += 3) size[find(F[i])] = (size[find(F[i])] ?? 0) + 1
  const kept = []
  for (let i = 0; i < F.length; i += 3) if (size[find(F[i])] >= FRAGMENT) kept.push(F[i], F[i + 1], F[i + 2])
  return compact({ V, F: kept })
}

function compact({ V, F }) {
  const map = new Map()
  const out = []
  const index = F.map((v) => {
    if (!map.has(v)) {
      map.set(v, out.length / 3)
      out.push(V[3 * v], V[3 * v + 1], V[3 * v + 2])
    }
    return map.get(v)
  })
  return { V: out, F: index }
}

function normals({ V, F }) {
  const n = new Array(V.length).fill(0)
  for (let i = 0; i < F.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => V.slice(3 * F[i + k], 3 * F[i + k] + 3))
    const face = cross(sub(b, a), sub(c, a))
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) n[3 * F[i + k] + j] += face[j]
  }
  for (let i = 0; i < n.length; i += 3) {
    const length = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
    for (let j = 0; j < 3; j++) n[i + j] /= length
  }
  return n
}

function simplify(mesh, superficial) {
  const [ratio, error, least] = superficial ? [0.45, 0.0004, 160] : [0.32, 0.0005, 120]
  const target = Math.max(least, Math.floor((mesh.F.length / 3) * ratio))
  const [F] = MeshoptSimplifier.simplify(
    Uint32Array.from(mesh.F), Float32Array.from(mesh.V), 3, target * 3, error, ['ErrorAbsolute'],
  )
  return compact({ V: mesh.V, F: Array.from(F) })
}

// ---------- placing 3.0 on the app's foot ----------

// Rotation, scale and shift that best take points P onto points Q (Horn's method).
function similarity(P, Q) {
  const mean = (X) => X.reduce(add, [0, 0, 0]).map((v) => v / X.length)
  const mp = mean(P)
  const mq = mean(Q)
  const H = [0, 1, 2].map((i) => [0, 1, 2].map((j) => P.reduce((s, p, n) => s + (p[i] - mp[i]) * (Q[n][j] - mq[j]), 0)))
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = H
  const N = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ]
  // Largest eigenvector of N, by power iteration on a shifted copy.
  const shift = Math.hypot(...N.flat())
  let q = [1, 0.01, 0.01, 0.01]
  for (let it = 0; it < 3000; it++) {
    const r = N.map((row, i) => row.reduce((s, v, j) => s + v * q[j], shift * q[i]))
    const length = Math.hypot(...r)
    q = r.map((v) => v / length)
  }
  const [w, x, y, z] = q
  const R = [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ]
  const rotate = (p) => R.map((row) => dot(row, p))
  const scale =
    P.reduce((s, p, n) => s + dot(rotate(sub(p, mp)), sub(Q[n], mq)), 0) /
    P.reduce((s, p) => s + dot(sub(p, mp), sub(p, mp)), 0)
  return {
    apply: (p) => add(rotate(sub(p, mp)).map((v) => v * scale), mq),
    scale,
    degrees: (2 * Math.acos(Math.min(1, Math.abs(w))) * 180) / Math.PI,
  }
}

const body = await loadGlb(models('ecorche.meshopt.glb'))

// The two releases hold the foot at different angles. The bones give the turn.
const bones = body.filter((m) => m.extras.layer === 'skeleton' && m.extras.side === 'left' && FOOT_BONE.test(m.name))
const turn = similarity(bones.map((b) => centroid(loadObj(b.extras.fma))), bones.map(centroid))

// 3.0 muscles sit a few millimetres off their own bones. The shared muscles give the shift.
const offsets = body
  .filter((m) => m.extras.side === 'left' && m.extras.layer !== 'skeleton' && SHARED.test(m.name))
  .map((m) => sub(centroid(m), centroid(mapPoints(loadObj(m.extras.fma), turn.apply))))
const shift = [0, 1, 2].map((k) => offsets.map((o) => o[k]).sort((a, b) => a - b)[offsets.length >> 1])
console.log(
  `${bones.length} bones: turn ${turn.degrees.toFixed(2)} deg, scale ${turn.scale.toFixed(4)}`,
  `\n${offsets.length} muscles: shift ${shift.map((v) => (v * 1000).toFixed(2))} mm`,
)

// ---------- shape, colour and shade ----------

await MeshoptSimplifier.ready
const left = MUSCLES.map((muscle) => {
  const placed = mapPoints(loadObj(muscle.fma), (p) => add(turn.apply(p), shift))
  const superficial = muscle.layer === 'superficial muscles'
  let mesh = simplify(clean(placed), superficial)
  if (superficial) {
    const n = normals(mesh)
    mesh = { ...mesh, V: mesh.V.map((v, i) => v + n[i] * 0.0012) }
  }
  return { ...muscle, ...mesh }
})

// The model is symmetric, so the right side is the mirror image of the left.
const meshes = left.flatMap((mesh) => {
  const mirrored = {
    ...mesh,
    V: mesh.V.map((v, i) => (i % 3 === 0 ? -v : v)),
    F: mesh.F.map((_, i) => mesh.F[i - (i % 3) + [0, 2, 1][i % 3]]),
  }
  return [
    { ...mesh, side: 'left', name: mesh.name('Left'), fma: mesh.fma },
    { ...mirrored, side: 'right', name: mesh.name('Right'), fma: mesh.right },
  ]
})

const smoothstep = (from, to, x) => {
  const u = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return u * u * (3 - 2 * u)
}

// How tendon-like each vertex is: the ends of a muscle along its long axis.
function tendon(mesh) {
  const P = points(mesh)
  const mean = P.reduce(add, [0, 0, 0]).map((v) => v / P.length)
  const D = P.map((p) => sub(p, mean))
  let axis = [0.3, 1, 0.2]
  for (let it = 0; it < 60; it++) {
    const next = D.reduce((s, d) => add(s, d.map((v) => v * dot(d, axis))), [0, 0, 0])
    const length = Math.hypot(...next) || 1
    axis = next.map((v) => v / length)
  }
  const along = D.map((d) => dot(d, axis))
  const low = Math.min(...along)
  const length = Math.max(...along) - low
  return along.map((a) => {
    const t = (a - low) / length
    return Math.min(1, (smoothstep(0.09, 0, t) + smoothstep(0.91, 1, t)) * 0.75) * (length > 0.12 ? 1 : 0.4)
  })
}

// Ambient occlusion from 6 mm voxels of whatever surrounds each muscle.
const VOXEL = 0.006
const voxel = (p) => p.map((v) => Math.floor(v / VOXEL)).join()
function fill(grid, { V, F }) {
  for (let i = 0; i < F.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => V.slice(3 * F[i + k], 3 * F[i + k] + 3))
    if (a[1] > 0.3) continue // only the foot and shin matter here
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(...sub(b, a)), Math.hypot(...sub(c, a))) / (VOXEL / 2)))
    for (let u = 0; u <= n; u++) {
      for (let w = 0; w <= n - u; w++) {
        grid.add(voxel([0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * u) / n + ((c[k] - a[k]) * w) / n)))
      }
    }
  }
}
const deepGrid = new Set()
const allGrid = new Set()
for (const m of [...body, ...meshes]) {
  const layer = m.extras?.layer ?? m.layer
  fill(allGrid, m)
  if (layer !== 'superficial muscles') fill(deepGrid, m)
}

const RAYS = Array.from({ length: 18 }, (_, i) => {
  const u = (i + 0.5) / 18
  const r = Math.sqrt(u)
  return [r * Math.cos(i * 2.399963), r * Math.sin(i * 2.399963), Math.sqrt(1 - u)]
})

function occlusion(mesh, n, grid) {
  let ao = points(mesh).map((p, v) => {
    const normal = n.slice(3 * v, 3 * v + 3)
    let t = cross(Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], normal)
    t = t.map((x) => x / Math.hypot(...t))
    const b = cross(normal, t)
    let blocked = 0
    for (const [dx, dy, dz] of RAYS) {
      const ray = [0, 1, 2].map((k) => t[k] * dx + b[k] * dy + normal[k] * dz)
      for (let s = 1; s <= 11; s++) {
        if (grid.has(voxel(add(p, ray.map((x) => x * (0.004 + s * VOXEL)))))) {
          blocked += 1 - ((s - 1) / 11) * 0.55
          break
        }
      }
    }
    return 1 - Math.min(1, (blocked / RAYS.length) * 1.15)
  })
  // Smoothed over the surface, or long thin triangles streak.
  const near = ao.map(() => new Set())
  for (let i = 0; i < mesh.F.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [mesh.F[i + k], mesh.F[i + ((k + 1) % 3)]]
      near[a].add(b)
      near[b].add(a)
    }
  }
  for (let it = 0; it < 6; it++) {
    ao = ao.map((x, v) => [...near[v]].reduce((s, u) => s + ao[u], x) / (near[v].size + 1))
  }
  return ao
}

const MUSCLE_RGB = [168, 62, 52]
const TENDON_RGB = [226, 214, 196]

for (const mesh of meshes) {
  mesh.normals = normals(mesh)
  const tn = tendon(mesh)
  const ao = occlusion(mesh, mesh.normals, mesh.layer === 'deep muscles' ? deepGrid : allGrid)
  mesh.colors = tn.flatMap((t, v) => [
    // glTF vertex colours are linear
    ...MUSCLE_RGB.map((m, k) =>
      Math.round(Math.min(1, ((m + (TENDON_RGB[k] - m) * t) * (0.55 + 0.45 * ao[v])) / 255) ** 2.2 * 255),
    ),
    255,
  ])
}

// ---------- glTF ----------

// Positions are int16 in units of 0.1 mm under a root node scaled by 1e-4, as in the main model.
const UNIT = 1e-4
const chunks = []
const bufferViews = []
const accessors = []
let length = 0

function accessor(array, type, width, stride, target, extra = {}) {
  const data = Buffer.from(array.buffer)
  const padding = (4 - (data.length % 4)) % 4
  bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.length, target, ...(stride && { byteStride: stride }) })
  chunks.push(data, Buffer.alloc(padding))
  length += data.length + padding
  const componentType = { Int16Array: 5122, Int8Array: 5120, Uint8Array: 5121, Uint16Array: 5123 }[array.constructor.name]
  const count = array.length / (stride ? stride / array.BYTES_PER_ELEMENT : width)
  accessors.push({ bufferView: bufferViews.length - 1, componentType, count, type, ...extra })
  return accessors.length - 1
}

// VEC3 attributes are padded to a 4-byte boundary.
const padded = (Type, values) => {
  const out = new Type((values.length / 3) * 4)
  values.forEach((v, i) => (out[i + Math.floor(i / 3)] = Math.round(v)))
  return out
}

const nodes = []
const gltfMeshes = []
for (const mesh of meshes) {
  const position = mesh.V.map((v) => Math.round(v / UNIT))
  const bound = (pick) => [0, 1, 2].map((k) => pick(...position.filter((_, i) => i % 3 === k)))
  const attributes = {
    POSITION: accessor(padded(Int16Array, position), 'VEC3', 3, 8, 34962, { min: bound(Math.min), max: bound(Math.max) }),
    NORMAL: accessor(padded(Int8Array, mesh.normals.map((v) => v * 127)), 'VEC3', 3, 4, 34962, { normalized: true }),
    COLOR_0: accessor(Uint8Array.from(mesh.colors), 'VEC4', 4, 4, 34962, { normalized: true }),
  }
  const indices = accessor(Uint16Array.from(mesh.F), 'SCALAR', 1, undefined, 34963)
  gltfMeshes.push({ name: mesh.name, primitives: [{ attributes, indices, material: 0 }] })
  nodes.push({
    name: mesh.name,
    mesh: gltfMeshes.length - 1,
    extras: { name: mesh.name, layer: mesh.layer, side: mesh.side, source: 'BodyParts3D 3.0', fma: mesh.fma },
  })
}
nodes.push({ name: 'Foot muscles', scale: [UNIT, UNIT, UNIT], children: nodes.map((_, i) => i) })

const json = {
  asset: {
    version: '2.0',
    generator: 'anatomy-app scripts/build-foot-model.mjs',
    copyright: 'BodyParts3D (c) The Database Center for Life Science, CC BY 4.0; this derivative: CC BY-SA 4.0',
  },
  scene: 0,
  scenes: [{ nodes: [nodes.length - 1] }],
  nodes,
  meshes: gltfMeshes,
  materials: [{ name: 'Muscle', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.48 } }],
  accessors,
  bufferViews,
  buffers: [{ byteLength: length }],
  extensionsUsed: ['KHR_mesh_quantization'],
  extensionsRequired: ['KHR_mesh_quantization'],
}

const chunk = (type, data) => {
  const head = Buffer.alloc(8)
  head.writeUInt32LE(data.length, 0)
  head.write(type, 4, 'latin1')
  return Buffer.concat([head, data])
}
let text = Buffer.from(JSON.stringify(json))
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
const parts = Buffer.concat([chunk('JSON', text), chunk('BIN\0', Buffer.concat(chunks))])
const header = Buffer.alloc(12)
header.write('glTF', 0, 'latin1')
header.writeUInt32LE(2, 4)
header.writeUInt32LE(12 + parts.length, 8)

writeFileSync(models('foot-muscles.glb'), Buffer.concat([header, parts]))
writeFileSync(
  models('foot-muscles.structures.json'),
  JSON.stringify(nodes.slice(0, -1).map((n) => n.extras), null, 1) + '\n',
)
for (const m of meshes) console.log(m.name.padEnd(40), m.F.length / 3, 'triangles')
