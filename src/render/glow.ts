// Unlit materials multiply their paint by these scene-referred intensities.
// Values above one feed the bloom pass; the tone curve rolls them off.
type Triple = [number, number, number]
const level = (n: number): Triple => [n, n, n]
export const glow = { lava: [3.2, 1.7, 1.5] as Triple, fire: [2.6, 1.5, 1.2] as Triple, window: level(1.7), crystal: level(1.8), spark: level(4), cascade: level(1.15) }
