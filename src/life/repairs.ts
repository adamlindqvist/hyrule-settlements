export const fullRepairSeconds = 30

export function repairSeconds(loss: number) {
  return Math.round(loss * fullRepairSeconds * 10) / 10
}