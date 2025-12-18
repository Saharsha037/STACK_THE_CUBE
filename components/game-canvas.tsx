"use client"

import type React from "react"
import { useEffect, useRef, useState, useCallback } from "react"
import { SDG_DATA } from "@/lib/sdg-data"
import {
  CUBE_SIZE,
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  GROUND_Y,
  CUBES_PER_STAGE,
  TOTAL_CUBES,
  STAGE_PHYSICS,
  STAGE_DROP_ZONE_PERCENT,
  type Cube,
  type GameState,
} from "@/lib/game-types"
import { StageCountdown } from "./stage-countdown"
import { GameOverModal } from "./game-over-modal"
import { autoSubmitScore, getPlayerName, clearLeaderboardCache } from "@/lib/leaderboard-service"
import { refreshLeaderboard } from "./top-scorers"

interface GameCanvasProps {
  onGameComplete: (cubes: Cube[]) => void
  onRestart: () => void
}

export function GameCanvas({ onGameComplete, onRestart }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  
  // Shuffle physics patterns for this game session (random order each game)
  // Initialize with STAGE_PHYSICS order, will be shuffled in useEffect to avoid hydration mismatch
  const shuffledPhysicsRef = useRef<typeof STAGE_PHYSICS>([...STAGE_PHYSICS])
  const hasShuffledRef = useRef(false)
  
  const gameStateRef = useRef<GameState>({
    cubes: [],
    currentCube: null,
    stage: 0,
    gravity: STAGE_PHYSICS[0].gravity, // Use default, will be updated after shuffle
    wind: STAGE_PHYSICS[0].wind,
    timeElapsed: 0,
    isPaused: false,
    isCountingDown: false,
    countdownValue: 3,
    isGameOver: false,
    tutorialMode: false,
    cubesPlaced: 0,
  })
  const animationFrameRef = useRef<number>(0)
  const lastTimeRef = useRef<number>(0)
  const [dropX, setDropX] = useState<number>(CANVAS_WIDTH / 2)
  const [gameState, setGameState] = useState<GameState>(gameStateRef.current)
  const [showCountdown, setShowCountdown] = useState(false)
  const stageTransitionRef = useRef(false)
  const cubesInCurrentStageRef = useRef(0) // Track cubes placed in current stage
  const [showGameOver, setShowGameOver] = useState(false)
  const [isWin, setIsWin] = useState(false)
  const [failureReason, setFailureReason] = useState<"unstable" | "fell-off">("fell-off")
  const cameraOffsetRef = useRef<number>(0) // Camera Y offset for following the stack
  const [highScore, setHighScore] = useState(0) // Track highest cubes stacked
  const [scoreSubmitStatus, setScoreSubmitStatus] = useState<string | null>(null) // Auto-submit status message
  const scoreSubmittedRef = useRef(false) // Prevent duplicate submissions

  // Get drop zone height based on current stage (increases each stage)
  const getDropZoneHeight = (stage: number) => {
    const safeStage = Math.min(stage, STAGE_DROP_ZONE_PERCENT.length - 1)
    return Math.floor(CANVAS_HEIGHT * STAGE_DROP_ZONE_PERCENT[safeStage])
  }

  const createCube = (x: number, sdgId: number, stage: number): Cube => {
    const dropZoneHeight = getDropZoneHeight(stage)
    return {
      id: Math.random().toString(36).substr(2, 9),
      sdgId,
      x,
      y: dropZoneHeight - CUBE_SIZE,
      velocityX: 0,
      velocityY: 0,
      rotation: 0,
      rotationVelocity: 0,
      width: CUBE_SIZE,
      height: CUBE_SIZE,
      isSettled: false,
      squashFactor: 1,
      supportPoints: 0,
      centerOffsetX: 0,
      isUnstable: false,
    }
  }

  const checkCollision = (cube1: Cube, cube2: Cube): boolean => {
    return (
      cube1.x < cube2.x + cube2.width &&
      cube1.x + cube1.width > cube2.x &&
      cube1.y < cube2.y + cube2.height &&
      cube1.y + cube1.height > cube2.y
    )
  }

  const drawCubeFace = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, sdgId: number) => {
    const sdg = SDG_DATA[sdgId - 1]

    ctx.fillStyle = sdg.color
    ctx.fillRect(x, y, size, size)

    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)"
    ctx.lineWidth = 2
    ctx.strokeRect(x, y, size, size)

    ctx.fillStyle = "#ffffff"
    ctx.font = `bold ${size * 0.25}px Arial`
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(sdgId.toString(), x + size / 2, y + size * 0.3)

    ctx.font = `${size * 0.12}px Arial`
    const words = sdg.title.split(" ")
    words.forEach((word, i) => {
      ctx.fillText(word, x + size / 2, y + size * 0.55 + i * size * 0.15)
    })

    ctx.font = `${size * 0.2}px Arial`
    ctx.fillText(sdg.icon, x + size / 2, y + size * 0.85)
  }

  const updatePhysics = (cube: Cube, deltaTime: number, state: GameState) => {
    if (cube.isSettled) {
      return // Settled cubes don't move
    }

    const safeStage = Math.min(state.stage, shuffledPhysicsRef.current.length - 1)
    const physics = shuffledPhysicsRef.current[safeStage]

    // Apply gravity - no rotation, just vertical drop
    cube.velocityY += physics.gravity * deltaTime * 60
    cube.velocityX += physics.wind * deltaTime * 60

    // Calculate next position
    const nextX = cube.x + cube.velocityX * deltaTime * 60
    const nextY = cube.y + cube.velocityY * deltaTime * 60

    // No rotation - keep cubes straight
    cube.rotation = 0
    cube.rotationVelocity = 0

    // Check collision with ground first
    if (nextY + cube.height >= GROUND_Y) {
      cube.y = GROUND_Y - cube.height
      cube.x = nextX
      cube.velocityY = 0
      cube.velocityX = 0
      cube.squashFactor = 0.85
      cube.isSettled = true
      
      // SDG 1 can land on ground, all others must land on preceding cube
      if (cube.sdgId > 1) {
        // Game over - cube landed on ground instead of on the preceding cube
        state.isGameOver = true
        setIsWin(false)
        setFailureReason("fell-off")
        setShowGameOver(true)
      }
      return
    }

    // Check collision with other settled cubes BEFORE moving
    let landed = false
    let landedOnCorrectCube = false
    const precedingCubeNumber = cube.sdgId - 1
    
    for (const otherCube of state.cubes) {
      if (otherCube.id === cube.id || !otherCube.isSettled) continue

      // Check if next position would collide
      const wouldCollide = (
        nextX < otherCube.x + otherCube.width &&
        nextX + cube.width > otherCube.x &&
        nextY < otherCube.y + otherCube.height &&
        nextY + cube.height > otherCube.y
      )

      if (wouldCollide) {
        // Check if coming from above (landing on top)
        const cubeBottom = cube.y + cube.height
        const otherTop = otherCube.y
        
        if (cubeBottom <= otherTop + 5 && cube.velocityY > 0) {
          // Land on top - snap to top of other cube
          cube.y = otherCube.y - cube.height
          cube.x = nextX // Allow horizontal movement
          cube.velocityY = 0
          cube.velocityX = 0
          cube.squashFactor = 0.9
          cube.isSettled = true
          landed = true
          
          // Check if landed on the correct preceding cube
          if (otherCube.sdgId === precedingCubeNumber) {
            landedOnCorrectCube = true
          }
          break
        }
      }
    }
    
    // If landed on wrong cube = game over
    if (landed && !landedOnCorrectCube && cube.sdgId > 1) {
      state.isGameOver = true
      setIsWin(false)
      setFailureReason("fell-off")
      setShowGameOver(true)
    }

    // If not landed, apply movement
    if (!landed) {
      cube.x = nextX
      cube.y = nextY
    }

    if (cube.squashFactor < 1) {
      cube.squashFactor = Math.min(1, cube.squashFactor + deltaTime * 3)
    }

    if (cube.x < 0) {
      cube.x = 0
      cube.velocityX *= -0.5
    }
    if (cube.x + cube.width > CANVAS_WIDTH) {
      cube.x = CANVAS_WIDTH - cube.width
      cube.velocityX *= -0.5
    }

    if (cube.y > CANVAS_HEIGHT + 50) {
      state.isGameOver = true
      setIsWin(false)
      setFailureReason("fell-off")
      setShowGameOver(true)
      return
    }
  }

  const gameLoop = (currentTime: number) => {
    const deltaTime = lastTimeRef.current ? (currentTime - lastTimeRef.current) / 1000 : 0
    lastTimeRef.current = currentTime

    const state = gameStateRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")

    if (!ctx || !canvas) return

    // Only count time after first cube is placed
    if (!state.isPaused && !state.isCountingDown && !state.isGameOver && state.cubesPlaced > 0) {
      state.timeElapsed += deltaTime
    }

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

    // Get current drop zone height based on stage
    const dropZoneHeight = getDropZoneHeight(state.stage)
    const dropZoneY = dropZoneHeight

    // Calculate camera offset - keep only 4 cubes visible at bottom
    // When more than 4 cubes, shift view up to show only top 4 cubes
    const settledCubes = state.cubes.filter(c => c.isSettled)
    if (settledCubes.length > 4) {
      // Sort cubes by Y position (lowest Y = highest on screen)
      const sortedByHeight = [...settledCubes].sort((a, b) => a.y - b.y)
      // Get the 4th cube from top (index 3)
      const fourthCubeFromTop = sortedByHeight[3]
      
      // We want the bottom of the 4th cube to be near the ground line
      // So shift everything down by the difference
      const targetOffset = GROUND_Y - (fourthCubeFromTop.y + fourthCubeFromTop.height) - 20
      // Smoothly interpolate camera (negative = shift view up)
      cameraOffsetRef.current += (targetOffset - cameraOffsetRef.current) * 0.1
    } else {
      // Reset camera when 4 or fewer cubes
      cameraOffsetRef.current += (0 - cameraOffsetRef.current) * 0.1
    }

    const cameraY = cameraOffsetRef.current

    // Draw non-interactive area (below drop zone) with gradient
    const bgGradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT)
    bgGradient.addColorStop(0, '#fff5f5')
    bgGradient.addColorStop(0.5, '#ffffff')
    bgGradient.addColorStop(1, '#fff0f5')
    ctx.fillStyle = bgGradient
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

    // Draw drop zone area with pink gradient highlight
    const dropZoneGradient = ctx.createLinearGradient(0, 0, 0, dropZoneHeight)
    dropZoneGradient.addColorStop(0, 'rgba(236, 72, 153, 0.15)')
    dropZoneGradient.addColorStop(1, 'rgba(251, 146, 60, 0.1)')
    ctx.fillStyle = dropZoneGradient
    ctx.fillRect(0, 0, CANVAS_WIDTH, dropZoneHeight)

    // Draw drop zone boundary line with gradient
    ctx.strokeStyle = '#ec4899'
    ctx.lineWidth = 3
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.moveTo(0, dropZoneY)
    ctx.lineTo(CANVAS_WIDTH, dropZoneY)
    ctx.stroke()

    // Label for drop zone
    ctx.fillStyle = '#be185d'
    ctx.font = 'bold 22px Arial'
    ctx.textAlign = 'center'
    ctx.fillText('DROP ZONE - Click anywhere here to drop cube', CANVAS_WIDTH / 2, 30)

    // Draw ground (adjusted for camera) with gradient
    const groundGradient = ctx.createLinearGradient(0, GROUND_Y + cameraY, 0, CANVAS_HEIGHT)
    groundGradient.addColorStop(0, '#9ca3af')
    groundGradient.addColorStop(1, '#6b7280')
    ctx.fillStyle = groundGradient
    ctx.fillRect(0, GROUND_Y + cameraY, CANVAS_WIDTH, CANVAS_HEIGHT - GROUND_Y)

    state.cubes.forEach((cube) => {
      if (!state.isPaused && !state.isCountingDown && !state.isGameOver) {
        updatePhysics(cube, deltaTime, state)
      }

      ctx.save()
      // Apply camera offset to cube position
      ctx.translate(cube.x + cube.width / 2, cube.y + cube.height / 2 + cameraY)
      // No rotation - cubes stay straight
      ctx.scale(1, cube.squashFactor)

      drawCubeFace(ctx, -cube.width / 2, -cube.height / 2, cube.width, cube.sdgId)

      ctx.restore()
    })

    // Show preview cube only in drop zone area - NO preview, cube appears on click
    // Draw guide line from cursor position if mouse is in drop zone
    if (state.currentCube && dropX > 0) {
      // Draw a subtle vertical guide line
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.4)'
      ctx.lineWidth = 2
      ctx.setLineDash([8, 8])
      ctx.beginPath()
      ctx.moveTo(dropX, 0)
      ctx.lineTo(dropX, GROUND_Y + cameraY)
      ctx.stroke()
      ctx.setLineDash([])
      
      // Draw a small crosshair at cursor position
      ctx.strokeStyle = '#ec4899'
      ctx.lineWidth = 2
      const crosshairSize = 15
      ctx.beginPath()
      ctx.moveTo(dropX - crosshairSize, dropZoneY / 2)
      ctx.lineTo(dropX + crosshairSize, dropZoneY / 2)
      ctx.moveTo(dropX, dropZoneY / 2 - crosshairSize)
      ctx.lineTo(dropX, dropZoneY / 2 + crosshairSize)
      ctx.stroke()
      
      // Show which cube will be dropped (small indicator)
      ctx.globalAlpha = 0.3
      drawCubeFace(ctx, dropX - CUBE_SIZE / 4, 35, CUBE_SIZE / 2, state.currentCube.sdgId)
      ctx.globalAlpha = 1
    }

    // Stage transition after 3 cubes in current stage (when all cubes are settled)
    if (
      cubesInCurrentStageRef.current >= CUBES_PER_STAGE &&
      !stageTransitionRef.current &&
      state.stage < shuffledPhysicsRef.current.length - 1 &&
      state.cubes.every((c) => c.isSettled) &&
      !state.isGameOver
    ) {
      stageTransitionRef.current = true
      cubesInCurrentStageRef.current = 0 // Reset counter for next stage
      state.isPaused = true
      state.isCountingDown = true
      state.stage++
      // Apply new physics immediately (with bounds check) - use shuffled order
      const safeStage = Math.min(state.stage, shuffledPhysicsRef.current.length - 1)
      state.gravity = shuffledPhysicsRef.current[safeStage].gravity
      state.wind = shuffledPhysicsRef.current[safeStage].wind
      setShowCountdown(true)
      setGameState({ ...state })
    }

    // Win condition: all 17 cubes placed and settled
    if (
      state.cubesPlaced >= TOTAL_CUBES &&
      !state.isGameOver &&
      state.cubes.every((c) => c.isSettled)
    ) {
      state.isGameOver = true
      setIsWin(true)
      setTimeout(() => {
        setShowGameOver(true)
      }, 500)
    }

    // Update state periodically for UI
    if (Math.random() < 0.1) {
      setGameState({ ...state })
    }

    animationFrameRef.current = requestAnimationFrame(gameLoop)
  }

  const handleCountdownComplete = () => {
    const state = gameStateRef.current
    state.isPaused = false
    state.isCountingDown = false
    // Bounds check for stage - use shuffled physics
    const safeStage = Math.min(state.stage, shuffledPhysicsRef.current.length - 1)
    state.gravity = shuffledPhysicsRef.current[safeStage].gravity
    state.wind = shuffledPhysicsRef.current[safeStage].wind
    stageTransitionRef.current = false
    setShowCountdown(false)
    setGameState({ ...state })
  }

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    // Calculate scale factors for responsive canvas
    const scaleX = CANVAS_WIDTH / rect.width
    const scaleY = CANVAS_HEIGHT / rect.height
    
    // Get click position in canvas/screen coordinates
    const clickX = (e.clientX - rect.left) * scaleX
    const clickY = (e.clientY - rect.top) * scaleY
    
    const state = gameStateRef.current

    // Don't allow interaction during pause, countdown, or game over
    if (state.isGameOver || state.isPaused || state.isCountingDown) return

    // Get current drop zone height (in screen coordinates)
    const dropZoneHeight = getDropZoneHeight(state.stage)
    
    // ONLY allow dropping if click is within drop zone (y <= dropZoneHeight)
    if (clickY > dropZoneHeight) {
      return // Click was outside drop zone - do nothing
    }

    // Prevent spam clicking - only allow drop when ALL previous cubes are settled
    const allCubesSettled = state.cubes.every(c => c.isSettled)
    if (!allCubesSettled) return

    // Drop cube from exact click position
    if (state.currentCube) {
      // Clamp X to keep cube fully on screen
      const cubeX = Math.max(0, Math.min(CANVAS_WIDTH - CUBE_SIZE, clickX - CUBE_SIZE / 2))
      
      // Convert screen Y to world Y by subtracting camera offset
      // Camera offset is positive when camera has shifted up (viewing higher parts of tower)
      // When camera shifts up, we need to spawn cube at a lower world Y (higher position)
      const cameraOffset = cameraOffsetRef.current
      const screenY = Math.max(0, Math.min(dropZoneHeight - CUBE_SIZE, clickY - CUBE_SIZE / 2))
      // World Y = Screen Y - Camera Offset (since rendering adds cameraY to positions)
      const worldY = screenY - cameraOffset
      
      // Create the dropped cube at correct WORLD position
      const droppedCube: Cube = {
        ...state.currentCube,
        x: cubeX,
        y: worldY,
        velocityX: 0,
        velocityY: 0,
        isSettled: false
      }
      
      state.cubes.push(droppedCube)
      state.cubesPlaced++
      cubesInCurrentStageRef.current++
      
      // Prepare next cube
      if (state.cubesPlaced < TOTAL_CUBES) {
        const nextSdgId = (state.cubesPlaced % TOTAL_CUBES) + 1
        state.currentCube = createCube(CANVAS_WIDTH / 2, nextSdgId, state.stage)
      } else {
        state.currentCube = null
      }
      
      setGameState({ ...state })
    }
  }

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = CANVAS_WIDTH / rect.width
    const scaleY = CANVAS_HEIGHT / rect.height
    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY
    const state = gameStateRef.current

    // Only track mouse movement in the drop zone (dynamic based on stage)
    const dropZoneHeight = getDropZoneHeight(state.stage)
    if (state.currentCube && y <= dropZoneHeight) {
      setDropX(Math.max(CUBE_SIZE / 2, Math.min(CANVAS_WIDTH - CUBE_SIZE / 2, x)))
    }
  }

  // Touch event handlers for mobile
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas || e.touches.length === 0) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = CANVAS_WIDTH / rect.width
    const scaleY = CANVAS_HEIGHT / rect.height
    const touch = e.touches[0]
    const x = (touch.clientX - rect.left) * scaleX
    const y = (touch.clientY - rect.top) * scaleY

    // Update drop position
    const state = gameStateRef.current
    const dropZoneHeight = getDropZoneHeight(state.stage)
    if (state.currentCube && y <= dropZoneHeight) {
      setDropX(Math.max(CUBE_SIZE / 2, Math.min(CANVAS_WIDTH - CUBE_SIZE / 2, x)))
    }
  }

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = CANVAS_WIDTH / rect.width
    const scaleY = CANVAS_HEIGHT / rect.height
    const touch = e.changedTouches[0]
    
    // Get touch position in canvas/screen coordinates
    const touchX = (touch.clientX - rect.left) * scaleX
    const touchY = (touch.clientY - rect.top) * scaleY
    
    const state = gameStateRef.current

    if (state.isGameOver || state.isPaused || state.isCountingDown) return

    const dropZoneHeight = getDropZoneHeight(state.stage)
    
    // ONLY allow dropping if touch is within drop zone
    if (touchY > dropZoneHeight) return

    // Prevent spam - only drop when all cubes are settled
    const allCubesSettled = state.cubes.every(c => c.isSettled)
    if (!allCubesSettled) return

    if (state.currentCube) {
      // Clamp X to keep cube fully on screen
      const cubeX = Math.max(0, Math.min(CANVAS_WIDTH - CUBE_SIZE, touchX - CUBE_SIZE / 2))
      
      // Convert screen Y to world Y by subtracting camera offset
      const cameraOffset = cameraOffsetRef.current
      const screenY = Math.max(0, Math.min(dropZoneHeight - CUBE_SIZE, touchY - CUBE_SIZE / 2))
      const worldY = screenY - cameraOffset
      
      const droppedCube: Cube = {
        ...state.currentCube,
        x: cubeX,
        y: worldY,
        velocityX: 0,
        velocityY: 0,
        isSettled: false
      }
      
      state.cubes.push(droppedCube)
      state.cubesPlaced++
      cubesInCurrentStageRef.current++

      if (state.cubesPlaced < TOTAL_CUBES) {
        const nextSdgId = (state.cubesPlaced % TOTAL_CUBES) + 1
        state.currentCube = createCube(CANVAS_WIDTH / 2, nextSdgId, state.stage)
      } else {
        state.currentCube = null
      }

      setGameState({ ...state })
    }
  }

  const handleRestart = () => {
    // Clear leaderboard cache and refresh to get latest hall of fame
    clearLeaderboardCache()
    refreshLeaderboard()
    
    // Use the onRestart callback from parent to trigger key-based remount
    // This avoids window.location.reload() which can cause loading deadlocks
    onRestart()
  }

  const handleSpectate = () => {
    if (isWin) {
      onGameComplete(gameStateRef.current.cubes)
    }
  }

  useEffect(() => {
    // Shuffle physics on client side only (after hydration) to avoid mismatch
    if (!hasShuffledRef.current) {
      shuffledPhysicsRef.current = [...STAGE_PHYSICS].sort(() => Math.random() - 0.5)
      hasShuffledRef.current = true
      
      // Update game state with shuffled physics for stage 0
      const state = gameStateRef.current
      state.gravity = shuffledPhysicsRef.current[0].gravity
      state.wind = shuffledPhysicsRef.current[0].wind
      setGameState({ ...state })
    }
    
    // Load high score from localStorage
    const savedHighScore = localStorage.getItem('sdgTowerHighScore')
    if (savedHighScore) {
      setHighScore(parseInt(savedHighScore, 10))
    }
    
    const state = gameStateRef.current
    const nextSdgId = (state.cubesPlaced % TOTAL_CUBES) + 1
    state.currentCube = createCube(CANVAS_WIDTH / 2, nextSdgId, state.stage)

    animationFrameRef.current = requestAnimationFrame(gameLoop)

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  
  // Update high score when cubes placed increases
  useEffect(() => {
    if (gameState.cubesPlaced > highScore) {
      setHighScore(gameState.cubesPlaced)
      localStorage.setItem('sdgTowerHighScore', gameState.cubesPlaced.toString())
    }
  }, [gameState.cubesPlaced, highScore])

  // Auto-submit score when game ends
  useEffect(() => {
    if (showGameOver && !scoreSubmittedRef.current) {
      scoreSubmittedRef.current = true
      setScoreSubmitStatus("Saving score...")
      
      autoSubmitScore(
        gameState.cubesPlaced,
        gameState.timeElapsed,
        gameState.stage + 1,
        isWin
      ).then((result) => {
        setScoreSubmitStatus(result.message)
        
        // Refresh leaderboard if score was submitted (new best)
        if (result.isNewBest) {
          clearLeaderboardCache()
          refreshLeaderboard()
        }
        
        // Clear message after 5 seconds
        setTimeout(() => {
          setScoreSubmitStatus(null)
        }, 5000)
      })
    }
  }, [showGameOver, gameState.cubesPlaced, gameState.timeElapsed, gameState.stage, isWin])

  return (
    <div className="flex flex-col gap-2 sm:gap-4">
      <div className="flex flex-col items-center gap-2 sm:gap-4 w-full px-1 sm:px-2">
        {/* Stats bar: Large cube count in center, timer on right */}
        <div className="w-full max-w-[900px] flex items-center justify-between px-1 sm:px-2">
          <div className="w-12 sm:w-20">
            {/* Empty for layout balance */}
          </div>
          <div className="flex items-center gap-2 sm:gap-6">
            {/* Current Score */}
            <div className="flex flex-col items-center">
              <div className="text-4xl sm:text-6xl font-black bg-gradient-to-r from-pink-600 to-orange-500 bg-clip-text text-transparent">
                {gameState.cubesPlaced}
              </div>
              <div className="text-xs sm:text-sm text-gray-500 font-medium">/ {TOTAL_CUBES} cubes</div>
            </div>
            {/* High Score */}
            <div className="flex flex-col items-center bg-gradient-to-br from-amber-50 to-yellow-100 px-2 sm:px-4 py-1 sm:py-2 rounded-lg sm:rounded-xl border-2 border-amber-300 shadow-md">
              <div className="text-[10px] sm:text-xs font-bold text-amber-600 uppercase tracking-wide">Best</div>
              <div className="text-xl sm:text-3xl font-black text-amber-500">
                {highScore}
              </div>
            </div>
          </div>
          <div className="text-base sm:text-2xl font-mono font-bold text-gray-800 bg-white/80 px-2 sm:px-4 py-1 sm:py-2 rounded-lg sm:rounded-xl shadow-md border border-pink-200">
            {Math.floor(gameState.timeElapsed / 60)}:
            {Math.floor(gameState.timeElapsed % 60)
              .toString()
              .padStart(2, "0")}
          </div>
        </div>
        {/* Main game area with sidebar */}
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 w-full max-w-[900px] justify-center">
          {/* Mobile compact indicators - shown only on small screens */}
          <div className="flex sm:hidden justify-center gap-2 w-full">
            {/* Gravity */}
            <div className="bg-gradient-to-br from-pink-500 to-pink-600 rounded-lg px-3 py-1.5 shadow-md flex items-center gap-1.5">
              <span className="text-sm">⬇️</span>
              <span className="text-white text-sm font-bold">{gameState.gravity.toFixed(1)}</span>
            </div>
            {/* Wind */}
            <div className="bg-gradient-to-br from-orange-400 to-orange-500 rounded-lg px-3 py-1.5 shadow-md flex items-center gap-1.5">
              <span className="text-sm">{gameState.wind > 0 ? "➡️" : gameState.wind < 0 ? "⬅️" : "•"}</span>
              <span className="text-white text-sm font-bold">{Math.abs(gameState.wind).toFixed(2)}</span>
            </div>
            {/* Stage */}
            <div className="bg-gradient-to-br from-gray-800 to-gray-900 rounded-lg px-3 py-1.5 shadow-md flex items-center gap-1.5">
              <span className="text-white text-xs font-medium">Stage</span>
              <span className="text-white text-sm font-bold">{gameState.stage + 1}</span>
            </div>
            {/* Current SDG - Mobile */}
            {gameState.currentCube && (
              <div 
                className="rounded-lg px-3 py-1.5 shadow-md flex items-center gap-1.5"
                style={{ backgroundColor: SDG_DATA[gameState.currentCube.sdgId - 1].color }}
              >
                <span className="text-lg">{SDG_DATA[gameState.currentCube.sdgId - 1].icon}</span>
                <span className="text-white text-sm font-bold">#{gameState.currentCube.sdgId}</span>
              </div>
            )}
          </div>
          
          {/* Left sidebar - Gravity and Wind indicators - Hidden on mobile */}
          <div className="hidden sm:flex flex-col gap-2 sm:gap-3 min-w-[70px] sm:min-w-[85px]">
            {/* Gravity indicator */}
            <div className="bg-gradient-to-br from-pink-500 to-pink-600 rounded-lg sm:rounded-xl p-2 sm:p-3 shadow-lg border-2 border-pink-300">
              <div className="text-white text-[8px] sm:text-[10px] font-bold opacity-90 mb-1 tracking-wide">GRAVITY</div>
              <div className="flex items-center gap-1">
                <span className="text-base sm:text-xl">⬇️</span>
                <span className="text-white text-base sm:text-xl font-bold">{gameState.gravity.toFixed(1)}</span>
              </div>
              <div className="mt-1 sm:mt-1.5 h-1 sm:h-1.5 bg-white/30 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-white rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, (gameState.gravity / 1.2) * 100)}%` }}
                />
              </div>
            </div>
            {/* Wind indicator */}
            <div className="bg-gradient-to-br from-orange-400 to-orange-500 rounded-lg sm:rounded-xl p-2 sm:p-3 shadow-lg border-2 border-orange-300">
              <div className="text-white text-[8px] sm:text-[10px] font-bold opacity-90 mb-1 tracking-wide">WIND</div>
              <div className="flex items-center gap-1">
                <span className="text-base sm:text-xl">{gameState.wind > 0 ? "➡️" : gameState.wind < 0 ? "⬅️" : "•"}</span>
                <span className="text-white text-base sm:text-xl font-bold">{Math.abs(gameState.wind).toFixed(2)}</span>
              </div>
              <div className="mt-1 sm:mt-1.5 h-1 sm:h-1.5 bg-white/30 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-white rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, (Math.abs(gameState.wind) / 0.35) * 100)}%` }}
                />
              </div>
            </div>
            {/* Stage indicator */}
            <div className="bg-gradient-to-br from-gray-800 to-gray-900 rounded-lg sm:rounded-xl p-2 sm:p-3 shadow-lg border-2 border-gray-600">
              <div className="text-white text-[8px] sm:text-[10px] font-bold opacity-90 mb-1 tracking-wide">STAGE</div>
              <div className="text-white text-xl sm:text-2xl font-bold text-center">
                {gameState.stage + 1}
              </div>
              <div className="text-white/60 text-[8px] sm:text-[10px] text-center font-medium">of {shuffledPhysicsRef.current.length}</div>
            </div>
          </div>
          {/* Canvas */}
          <div className="relative flex-1 flex items-center justify-center" style={{ height: 'calc(100vh - 280px)', minHeight: '400px', maxHeight: '700px' }}>
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            onClick={handleCanvasClick}
            onMouseMove={handleCanvasMouseMove}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="border-2 sm:border-4 border-pink-200 rounded-xl sm:rounded-2xl shadow-xl sm:shadow-2xl cursor-crosshair bg-gradient-to-b from-orange-50/50 via-white to-pink-50/30 touch-none"
            style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto' }}
          />
          </div>
          {/* Right sidebar - Current dropping cube info - Hidden on mobile */}
          {gameState.currentCube && (
            <div className="hidden sm:flex flex-col gap-2 sm:gap-3 min-w-[80px] sm:min-w-[100px] max-w-[100px] sm:max-w-[120px]">
              <div 
                className="rounded-lg sm:rounded-xl p-2 sm:p-3 shadow-lg border-2 transition-all duration-300"
                style={{ 
                  backgroundColor: SDG_DATA[gameState.currentCube.sdgId - 1].color,
                  borderColor: `${SDG_DATA[gameState.currentCube.sdgId - 1].color}88`
                }}
              >
                <div className="text-white text-[8px] sm:text-[10px] font-bold opacity-90 mb-1 tracking-wide">DROPPING</div>
                <div className="text-2xl sm:text-3xl text-center mb-1">
                  {SDG_DATA[gameState.currentCube.sdgId - 1].icon}
                </div>
                <div className="text-white text-lg sm:text-xl font-bold text-center">
                  #{gameState.currentCube.sdgId}
                </div>
                <div className="text-white text-[8px] sm:text-[10px] font-medium text-center mt-1 leading-tight opacity-90">
                  {SDG_DATA[gameState.currentCube.sdgId - 1].shortTitle}
                </div>
              </div>
              <div className="bg-white rounded-lg sm:rounded-xl p-2 sm:p-3 shadow-md border border-pink-100">
                <div className="text-[9px] sm:text-[11px] text-gray-600 leading-relaxed">
                  {SDG_DATA[gameState.currentCube.sdgId - 1].description}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <StageCountdown 
        visible={showCountdown} 
        stage={gameState.stage} 
        gravity={gameState.gravity}
        wind={gameState.wind}
        onComplete={handleCountdownComplete} 
      />

      {showGameOver && (
        <GameOverModal
          isWin={isWin}
          cubesPlaced={gameState.cubesPlaced}
          totalCubes={TOTAL_CUBES}
          timeElapsed={gameState.timeElapsed}
          stageReached={gameState.stage + 1}
          onRestart={handleRestart}
          onSpectate={isWin ? handleSpectate : undefined}
          failureReason={failureReason}
          scoreSubmitStatus={scoreSubmitStatus}
          playerName={getPlayerName()}
        />
      )}
    </div>
  )
}
