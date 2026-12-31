import { readFileSync } from 'node:fs'
import { MUSCLES, EXERCISES, muscleById, meshKey } from '../src/data/index.js'

const structures = JSON.parse(
  readFileSync(new URL('../public/models/ecorche.structures.json', import.meta.url)),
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

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`ok: ${MUSCLES.length} muscles, ${EXERCISES.length} exercises, all muscle meshes mapped`)
