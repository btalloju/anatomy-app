// Reads the app's model files in Node, for the model build script and the tests.
import { readFileSync } from 'node:fs'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const COMPONENT = {
  5120: [1, 'getInt8', 127],
  5121: [1, 'getUint8', 255],
  5122: [2, 'getInt16', 32767],
  5123: [2, 'getUint16', 65535],
  5125: [4, 'getUint32', 1],
  5126: [4, 'getFloat32', 1],
}

/** Every mesh, with positions in metres. Handles translation and scale, the only transforms these files use. */
export async function loadGlb(path) {
  await MeshoptDecoder.ready
  const file = readFileSync(path)
  const jsonLength = file.readUInt32LE(12)
  const gltf = JSON.parse(file.subarray(20, 20 + jsonLength))
  const bin = file.subarray(28 + jsonLength)

  const views = gltf.bufferViews.map((view) => {
    const packed = view.extensions?.EXT_meshopt_compression
    if (!packed) {
      const start = view.byteOffset ?? 0
      return { data: bin.subarray(start, start + view.byteLength), stride: view.byteStride }
    }
    const data = new Uint8Array(packed.count * packed.byteStride)
    const start = packed.byteOffset ?? 0
    MeshoptDecoder.decodeGltfBuffer(
      data, packed.count, packed.byteStride,
      bin.subarray(start, start + packed.byteLength), packed.mode, packed.filter,
    )
    return { data, stride: packed.byteStride }
  })

  const read = (index) => {
    const accessor = gltf.accessors[index]
    const { data, stride } = views[accessor.bufferView]
    const width = { SCALAR: 1, VEC3: 3, VEC4: 4 }[accessor.type]
    const [size, getter, max] = COMPONENT[accessor.componentType]
    const bytes = new DataView(data.buffer, data.byteOffset, data.byteLength)
    const out = []
    for (let i = 0; i < accessor.count; i++) {
      for (let c = 0; c < width; c++) {
        const value = bytes[getter]((accessor.byteOffset ?? 0) + i * (stride ?? size * width) + c * size, true)
        out.push(accessor.normalized ? value / max : value)
      }
    }
    return out
  }

  const meshes = []
  const walk = (index, scale, offset) => {
    const node = gltf.nodes[index]
    if (node.rotation || node.matrix) throw new Error(`unhandled transform on ${node.name}`)
    const s = scale.map((v, k) => v * (node.scale?.[k] ?? 1))
    const t = offset.map((v, k) => v + scale[k] * (node.translation?.[k] ?? 0))
    if (node.mesh != null) {
      const [{ attributes, indices }] = gltf.meshes[node.mesh].primitives
      meshes.push({
        name: node.extras?.name ?? node.name,
        extras: node.extras ?? {},
        V: read(attributes.POSITION).map((v, i) => v * s[i % 3] + t[i % 3]),
        F: read(indices),
        colors: attributes.COLOR_0 != null ? read(attributes.COLOR_0) : null,
      })
    }
    node.children?.forEach((child) => walk(child, s, t))
  }
  gltf.scenes[0].nodes.forEach((root) => walk(root, [1, 1, 1], [0, 0, 0]))
  return meshes
}
