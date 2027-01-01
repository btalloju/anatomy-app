import { readFileSync } from 'node:fs'
import { MUSCLES, EXERCISES, muscleById, meshKey } from '../src/data/index.js'
import { boneById } from '../src/data/bones.js'
import { ATTACHMENTS, COMPLETE_BONES } from '../src/data/attachments.js'

const structures = ['ecorche', 'foot-muscles'].flatMap((model) =>
  JSON.parse(readFileSync(new URL(`../public/models/${model}.structures.json`, import.meta.url))),
)
const problems = []
const used = new Set()

for (const s of structures.filter((s) => s.layer !== 'skeleton')) {
  const hits = MUSCLES.filter((m) => m.match.test(meshKey(s.name)))
  if (hits.length !== 1) {
    problems.push(`"${s.name}" matches ${hits.length}: ${hits.map((m) => m.id).join(', ')}`)
  }
  hits.forEach((m) => used.add(m.id))
}
for (const m of MUSCLES) {
  if (!used.has(m.id)) problems.push(`muscle "${m.id}" has no mesh`)
  for (const a of m.antagonists) {
    if (!muscleById[a]) problems.push(`${m.id}: unknown antagonist "${a}"`)
  }
}
for (const e of EXERCISES) {
  for (const id of [...e.primary, ...e.secondary]) {
    if (!muscleById[id]) problems.push(`${e.name}: unknown muscle "${id}"`)
  }
}

// Attachments: a pilot entry must account for every one of its meshes.
const meshesByMuscle = {}
for (const s of structures.filter((s) => s.layer !== 'skeleton')) {
  const key = meshKey(s.name)
  const muscle = MUSCLES.find((m) => m.match.test(key))
  if (muscle) (meshesByMuscle[muscle.id] ??= new Set()).add(key)
}
for (const r of ATTACHMENTS) {
  const where = `${r.muscle} (${r.part})`
  if (!muscleById[r.muscle]) problems.push(`attachment for unknown muscle "${r.muscle}"`)
  for (const mesh of r.meshes) {
    if (!meshesByMuscle[r.muscle]?.has(mesh)) problems.push(`${where}: "${mesh}" is not one of its meshes`)
  }
  for (const id of r.bones) {
    if (!boneById[id]) problems.push(`${where}: unknown bone "${id}"`)
  }
  if (!r.bones.length && !r.missing) problems.push(`${where}: no bones, and no reason given`)
  if (!r.sources.length) problems.push(`${where}: no source`)
}
const pilot = new Set(ATTACHMENTS.map((r) => r.muscle))
for (const id of pilot) {
  const records = ATTACHMENTS.filter((r) => r.muscle === id)
  for (const mesh of meshesByMuscle[id] ?? []) {
    const count = records.filter((r) => r.meshes.includes(mesh)).length
    if (count !== 1) problems.push(`${id}: "${mesh}" has ${count} attachment records`)
  }
  if (!records.some((r) => r.bones.some((bone) => COMPLETE_BONES.includes(bone)))) {
    problems.push(`${id}: in the pilot but not on the scapula or collarbone`)
  }
}

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`ok: ${MUSCLES.length} muscles, ${EXERCISES.length} exercises, all muscle meshes mapped, attachments for ${pilot.size} muscles`)
