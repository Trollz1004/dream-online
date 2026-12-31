/**
 * The player's own lights travel with the player. A light that passes close to somebody else would burn their face
 * white, so it dims as it nears them: nobody else ever gets more from it than they would at `clear` metres.
 */
export interface Standing {
  x: number;
  y: number;
  z: number;
  height: number;
}

export function dimNearOthers(
  light: { x: number; y: number; z: number },
  others: readonly Standing[],
  clear: number,
  decay: number,
): number {
  let nearest = clear;
  for (const o of others) {
    const up = Math.max(0, o.y - light.y, light.y - (o.y + o.height));
    nearest = Math.min(nearest, Math.hypot(light.x - o.x, light.z - o.z, up));
  }
  return (nearest / clear) ** decay;
}
