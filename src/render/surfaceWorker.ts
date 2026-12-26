import { buildSurfaceData } from './surfaceData'

const data = buildSurfaceData()
postMessage(data, { transfer: [data.buffer] })
