export interface Cube {
  id: string
  sdgId: number
  x: number
  y: number
  velocityX: number
  velocityY: number
  rotation: number
  rotationVelocity: number
  width: number
  height: number
  isSettled: boolean
  squashFactor: number
  supportPoints: number // Number of cubes/ground directly supporting this cube
  centerOffsetX: number // How far center of mass is from cube center
  isUnstable: boolean // Whether cube is tilting dangerously
}

export interface GameState {
  cubes: Cube[]
  currentCube: Cube | null
  stage: number
  gravity: number
  wind: number
  timeElapsed: number
  isPaused: boolean
  isCountingDown: boolean
  countdownValue: number
  isGameOver: boolean
  tutorialMode: boolean
  cubesPlaced: number
}

export interface PhysicsConfig {
  gravity: number
  wind: number
  friction: number
  restitution: number
  angularDamping: number
}

export const CUBE_SIZE = 60
export const CANVAS_WIDTH = 800
export const CANVAS_HEIGHT = 1000
export const GROUND_Y = CANVAS_HEIGHT - 50
export const BASE_DROP_ZONE_HEIGHT = Math.floor(CANVAS_HEIGHT * 0.25) // Base: Top 25% is drop zone
export const DROP_ZONE_HEIGHT = BASE_DROP_ZONE_HEIGHT // Default for backward compatibility
export const DROP_ZONE_Y = DROP_ZONE_HEIGHT // Line marking bottom of drop zone
export const CUBES_PER_STAGE = 3
export const TOTAL_CUBES = 17

// Drop zone height DECREASES per stage - very small drop zone = very long fall distance
// Stage 1: 20%, Stage 2: 16%, Stage 3: 12%, Stage 4: 10%, Stage 5: 8%, Stage 6: 6%
export const STAGE_DROP_ZONE_PERCENT = [0.20, 0.16, 0.12, 0.10, 0.08, 0.06]

// Physics with matched gravity and wind for maximum trickiness
// High gravity + strong wind = fast fall with sideways push (hard to aim)
// Low gravity + strong wind = slow fall but drifts a lot (unpredictable)
export const STAGE_PHYSICS: PhysicsConfig[] = [
  { gravity: 0.5, wind: 0, friction: 0.95, restitution: 0.3, angularDamping: 0.98 },       // Stage 1: Normal, no wind (tutorial)
  { gravity: 0.4, wind: 0.15, friction: 0.95, restitution: 0.3, angularDamping: 0.98 },    // Stage 2: Light + wind right
  { gravity: 0.9, wind: -0.20, friction: 0.95, restitution: 0.3, angularDamping: 0.98 },   // Stage 3: Heavy + strong wind left
  { gravity: 0.35, wind: -0.22, friction: 0.94, restitution: 0.28, angularDamping: 0.97 }, // Stage 4: Very light + strong wind left (floaty drift)
  { gravity: 1.1, wind: 0.28, friction: 0.93, restitution: 0.25, angularDamping: 0.96 },   // Stage 5: Max gravity + max wind right (fast & pushed)
  { gravity: 0.3, wind: 0.30, friction: 0.92, restitution: 0.22, angularDamping: 0.95 },   // Stage 6: Min gravity + max wind (slowest but drifts most)
]
