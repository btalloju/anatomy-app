// Bones that can be added to a selection. Both sides are one item, as with
// muscles, and small bones are grouped. `match` is tested against meshKey-style
// names (lowercase, "left"/"right" removed). Eyes, ears, teeth and nose
// cartilage sit in the model's skeleton layer but are not bones.
const b = (id, name, view, match) => ({ id: `bone-${id}`, name, view, match, bone: true, buried: true })

export const BONES = [
  b('skull', 'Skull', 'front',
    /^(frontal|parietal|occipital|temporal|sphenoid|nasal|lacrimal|palatine|zygomatic) bone$|^(ethmoid|maxilla|vomer|inferior nasal concha)$/),
  b('jaw', 'Jaw bone', 'front', /^mandible$/),
  b('neck', 'Neck vertebrae', 'back', /^(atlas|axis)$|cervical vertebra$|disk of axis$/),
  b('thoracic', 'Upper back vertebrae', 'back', /thoracic vertebra$/),
  b('lumbar', 'Lower back vertebrae', 'back', /lumbar vertebra$/),
  b('sacrum', 'Sacrum', 'back', /^sacrum$/),
  b('ribs', 'Ribs', 'side', / rib$|costal cartilage$/),
  b('sternum', 'Breastbone', 'front', /^(body of sternum|manubrium|xiphoid process)$/),
  b('clavicle', 'Collarbone', 'front', /^clavicle$/),
  b('scapula', 'Scapula', 'back', /^scapula$/),
  b('humerus', 'Humerus', 'front', /^humerus$/),
  b('radius', 'Radius', 'front', /^radius$/),
  b('ulna', 'Ulna', 'front', /^ulna$/),
  b('hand', 'Hand bones', 'front',
    /^(capitate|hamate|lunate|pisiform|scaphoid|trapezium|trapezoid)$|metacarpal bone$|phalanx of .*(finger|thumb)$/),
  b('hip', 'Hip bone', 'front', /^hip bone$/),
  b('femur', 'Femur', 'front', /^femur$/),
  b('patella', 'Kneecap', 'front', /^patella$/),
  b('tibia', 'Tibia', 'front', /^tibia$/),
  b('fibula', 'Fibula', 'front', /^fibula$/),
  b('foot', 'Foot bones', 'front',
    /^(calcaneus|talus|cuboid bone|navicular bone of foot)$|cuneiform bone$|metatarsal bone$|phalanx of .*toe$/),
]

export const boneById = Object.fromEntries(BONES.map((bone) => [bone.id, bone]))

export const boneForMesh = (name) => {
  const key = name.toLowerCase().replace(/\b(left|right) /g, '').replace(/ \(2\)$/, '')
  return BONES.find((bone) => bone.match.test(key))?.id
}
