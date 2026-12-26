import { fortress } from '../world/field.ts'

// Where the guard sleeps, in the castle's own coordinates. +Z faces the village.
export const sleeper = { x: 8.9, z: 12.4 }
export const sleeperPost = { x: fortress.x + sleeper.z, y: fortress.y + 0.045, z: fortress.z - sleeper.x }
