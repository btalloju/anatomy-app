// Which bones each muscle attaches to: a pilot covering the muscle entries that
// attach to the scapula or collarbone. One record per part, because an entry
// can group several muscles that attach in different places. `meshes` are the
// model's names for the part (see meshKey in ./index.js) and `bones` are ids
// from ./bones.js, listing both ends of the muscle.
//
// `missing` is an end the model has no bone for. `review` is a point for someone
// who knows anatomy to check. `npm run check` enforces the rest.
import { BONES } from './bones.js'
import { MUSCLES } from './muscles.js'

// University of Washington Radiology, Muscle Atlas.
const uw = (page) => `https://rad.uw.edu/muscle-atlas/${page}`
// Gray's Anatomy, as transcribed at theodora.com (the pages state no edition).
const gray = (page) => `https://www.theodora.com/anatomy/${page}.html`
// OpenStax, Anatomy and Physiology 2e.
const openstax = (page) => `https://openstax.org/books/anatomy-and-physiology-2e/pages/${page}`
// StatPearls, on NCBI Bookshelf.
const statpearls = (book) => `https://www.ncbi.nlm.nih.gov/books/${book}/`

const GIRDLE_AXIAL = openstax('11-3-axial-muscles-of-the-head-neck-and-back')
const THORAX = openstax('11-4-axial-muscles-of-the-abdominal-wall-and-thorax')
const GIRDLE = openstax('11-5-muscles-of-the-pectoral-girdle-and-upper-limbs')
const INFRAHYOID = gray('the_supra_and_infrahyoid_muscles')

/** `ids` are written without their "bone-" prefix. */
const at = (muscle, part, meshes, ids, sources, extra) => ({
  muscle, part, meshes, bones: ids.map((id) => `bone-${id}`), sources, ...extra,
})

export const ATTACHMENTS = [
  at('chest', 'clavicular head', ['clavicular part of pectoralis major'],
    ['clavicle', 'humerus'], [uw('pectoralis-major')]),
  at('chest', 'sternocostal head', ['sternocostal part of pectoralis major'],
    ['sternum', 'ribs', 'humerus'], [uw('pectoralis-major')]),
  at('chest', 'abdominal part', ['abdominal part of pectoralis major'],
    ['humerus'], [uw('pectoralis-major'), GIRDLE], {
      review: 'Starts from the external oblique aponeurosis, a sheet of tendon, so no bone is listed for that end. ' +
        'The source counts the aponeurosis with the sternocostal head, not as a separate part.',
    }),

  at('pec-minor', 'pectoralis minor', ['pectoralis minor'],
    ['ribs', 'scapula'], [uw('pectoralis-minor')]),
  at('serratus', 'serratus anterior', ['serratus anterior'],
    ['ribs', 'scapula'], [uw('serratus-anterior')]),

  at('rib-muscles', 'external intercostals', ['external intercostal muscle'],
    ['ribs'], [THORAX]),
  at('rib-muscles', 'subclavius', ['subclavius'],
    ['ribs', 'clavicle'], [GIRDLE, gray('the_clavicle')]),

  // The source gives the three origins for the deltoid as a whole. Matching each
  // to a part follows the model's names: clavicular, acromial and spinal.
  at('front-delt', 'anterior deltoid', ['clavicular part of deltoid'],
    ['clavicle', 'humerus'], [uw('deltoid'), statpearls('NBK525990')]),
  at('side-delt', 'lateral deltoid', ['acromial part of deltoid'],
    ['scapula', 'humerus'], [uw('deltoid')], {
      review: 'The source does not split the deltoid by part. Acromion (scapula, not collarbone) is inferred from the name.',
    }),
  at('rear-delt', 'posterior deltoid', ['spinal part of deltoid'],
    ['scapula', 'humerus'], [uw('deltoid')], {
      review: 'The source does not split the deltoid by part. Spine of the scapula is inferred from the name.',
    }),

  at('rotator-cuff', 'supraspinatus', ['supraspinatus'],
    ['scapula', 'humerus'], [uw('supraspinatus')]),
  at('rotator-cuff', 'infraspinatus', ['infraspinatus muscle'],
    ['scapula', 'humerus'], [uw('infraspinatus')]),
  at('rotator-cuff', 'teres minor', ['teres minor'],
    ['scapula', 'humerus'], [uw('teres-minor')]),
  at('rotator-cuff', 'subscapularis', ['subscapularis'],
    ['scapula', 'humerus'], [uw('subscapularis')]),

  at('trapezius', 'trapezius',
    ['ascending part of trapezius', 'descending part of trapezius', 'transverse part of trapezius'],
    ['skull', 'neck', 'thoracic', 'clavicle', 'scapula'], [uw('trapezius')], {
      review: 'The three parts are not split: the source gives one set of attachments, so the collarbone is not ' +
        'narrowed to the upper fibres. The neck vertebrae are the C7 spine and the nuchal ligament.',
    }),

  at('lats', 'latissimus dorsi', ['latissimus dorsi'],
    ['thoracic', 'lumbar', 'sacrum', 'ribs', 'scapula', 'hip', 'humerus'],
    [uw('latissimus-dorsi'), statpearls('NBK448120'), gray('the_scapula_shoulder_blade')], {
      review: 'The slip from the scapula is variable (Gray says "frequently"). ' +
        'UW leaves it out. Without it, Lats stays on the scapula through teres major and reads "Lats · teres major". ' +
        'Lumbar and sacral attachment is through the thoracolumbar fascia, to a variable number of spines.',
    }),
  at('lats', 'teres major', ['teres major'],
    ['scapula', 'humerus'], [uw('teres-major'), statpearls('NBK580487')]),

  at('rhomboids', 'rhomboid major', ['rhomboid major'],
    ['thoracic', 'scapula'], [uw('rhomboid-major-and-minor')]),
  at('rhomboids', 'rhomboid minor', ['rhomboid minor'],
    ['neck', 'thoracic', 'scapula'], [uw('rhomboid-major-and-minor')]),
  at('rhomboids', 'levator scapulae', ['levator scapulae'],
    ['neck', 'scapula'], [uw('levator-scapulae'), statpearls('NBK553120')]),

  at('biceps', 'biceps brachii', ['long head of biceps brachii', 'short head of biceps brachii'],
    ['scapula', 'radius'], [uw('biceps-brachii')], {
      review: 'Also ends in forearm fascia (bicipital aponeurosis). The ulna is not listed for it.',
    }),

  at('brachialis', 'brachialis', ['brachialis'],
    ['humerus', 'ulna'], [uw('brachialis')]),
  at('brachialis', 'coracobrachialis', ['coracobrachialis'],
    ['scapula', 'humerus'], [uw('coracobrachialis')]),

  at('triceps', 'long head', ['long head of triceps brachii'],
    ['scapula', 'ulna'], [uw('triceps-brachii')]),
  at('triceps', 'lateral and medial heads', ['lateral head of triceps brachii', 'medial head of triceps brachii'],
    ['humerus', 'ulna'], [uw('triceps-brachii')]),
  at('triceps', 'anconeus', ['anconeus'],
    ['humerus', 'ulna'], [uw('anconeus')]),

  at('scm', 'sternocleidomastoid', ['sternocleidomastoid'],
    ['skull', 'sternum', 'clavicle'], [GIRDLE_AXIAL, gray('the_clavicle')]),

  at('neck-front', 'scalenes', ['scalenus anterior', 'scalenus medius', 'scalenus posterior'],
    ['neck', 'ribs'], [statpearls('NBK519058')]),
  at('neck-front', 'omohyoid', ['omohyoid'],
    ['scapula'], [INFRAHYOID, GIRDLE_AXIAL], {
      missing: 'hyoid bone',
      review: 'Its middle tendon is held to the collarbone (and first rib) by a sling of neck fascia. ' +
        'This is not counted as an attachment to either bone.',
    }),
  at('neck-front', 'sternohyoid', ['sternohyoid'],
    ['sternum', 'clavicle'], [INFRAHYOID, statpearls('NBK525990')], { missing: 'hyoid bone' }),
  at('neck-front', 'sternothyroid', ['sternothyroid'],
    ['sternum', 'ribs'], [INFRAHYOID], {
      missing: 'thyroid cartilage',
      review: 'Ribs means the first costal cartilage. Only Gray was read for that.',
    }),
  at('neck-front', 'thyrohyoid', ['thyrohyoid'],
    [], [INFRAHYOID], { missing: 'thyroid cartilage and hyoid bone' }),
]

/**
 * Every muscle on these bones has a record. Other bones carry muscles outside
 * the pilot, so a list of what is on them would be incomplete.
 */
export const COMPLETE_BONES = ['bone-scapula', 'bone-clavicle']

/** The parts of an entry on a bone, or null if that is all of them. */
function partsOn(records, boneId) {
  const on = records.filter((r) => r.bones.includes(boneId))
  return on.length === records.length ? null : on.map((r) => r.part).join(', ')
}

const recordsFor = (muscleId) => ATTACHMENTS.filter((r) => r.muscle === muscleId)

/** The bones a muscle entry attaches to, as `{ id, parts }`. */
export function bonesFor(muscleId) {
  const records = recordsFor(muscleId)
  return BONES.filter((bone) => records.some((r) => r.bones.includes(bone.id))).map((bone) => ({
    id: bone.id,
    parts: partsOn(records, bone.id),
  }))
}

/** The muscle entries on a bone, as `{ id, parts }`, leaving out `except`. */
export function musclesOn(boneId, except) {
  return MUSCLES.flatMap(({ id }) => {
    const records = recordsFor(id)
    return id !== except && records.some((r) => r.bones.includes(boneId))
      ? [{ id, parts: partsOn(records, boneId) }]
      : []
  })
}
