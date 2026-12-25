/**
 * Returns null for positions that the original bedroom collision system owns,
 * true for walkable in-scene ensuite positions and false for blocked positions.
 * No THREE dependency: the doorway geometry is unit-testable without WebGL.
 */
export function ensuitePassable({
  x, z, radius, opened, rearZ, doorX, doorWidth,
  left, right, back, fixtureBounds = []
}) {
  if (z < rearZ - .95) return null;
  const minX = doorX - doorWidth / 2 + radius;
  const maxX = doorX + doorWidth / 2 - radius;
  const inDoorway = x > minX && x < maxX;
  // Allow the visitor to approach the visible door from inside the room.
  // The original room clamp is narrower than the shared wall position.
  if (z < rearZ - .18 - radius) return inDoorway ? true : null;
  // Actual door and frame: the visitor cannot phase through a closed leaf.
  if (z < rearZ + .35 + radius) return inDoorway && opened;
  // Once past the doorway, the bathroom shell and furniture own collision.
  if (z > back - .16 - radius || x < left + .16 + radius || x > right - .16 - radius) return false;
  return !fixtureBounds.some(([x0, x1, z0, z1]) => {
    const nearX = Math.max(x0, Math.min(x, x1));
    const nearZ = Math.max(z0, Math.min(z, z1));
    return Math.hypot(x - nearX, z - nearZ) < radius;
  });
}
