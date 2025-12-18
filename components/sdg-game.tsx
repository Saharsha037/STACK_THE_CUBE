"use client"

import { useState, useCallback } from "react"
import { GameCanvas } from "./game-canvas"
import { GameControls } from "./game-controls"
import { SDGInfoPanel } from "./sdg-info-panel"
import { SpectateMode } from "./spectate-mode"
import { GameHeader } from "./game-header"
import type { Cube } from "@/lib/game-types"

export function SDGGame() {
  const [isSpectating, setIsSpectating] = useState(false)
  const [finalCubes, setFinalCubes] = useState<Cube[]>([])
  // Key to force re-mount GameCanvas on restart (avoids window.location.reload deadlock)
  const [gameKey, setGameKey] = useState(0)

  const handleGameComplete = (cubes: Cube[]) => {
    setFinalCubes(cubes)
    setIsSpectating(true)
  }

  const handleBackToGame = useCallback(() => {
    setIsSpectating(false)
    // Increment key to force fresh GameCanvas mount - no network calls needed
    setGameKey(k => k + 1)
  }, [])

  // Callback passed to GameCanvas for Play Again
  const handleRestart = useCallback(() => {
    // Increment key to force fresh GameCanvas mount - instant, no reload
    setGameKey(k => k + 1)
  }, [])

  if (isSpectating) {
    return <SpectateMode cubes={finalCubes} onBack={handleBackToGame} />
  }

  return (
    <div className="min-h-screen">
      <GameHeader />

      <div className="flex flex-col lg:flex-row min-h-[calc(100vh-60px)] sm:min-h-[calc(100vh-80px)] gap-3 sm:gap-6 p-2 sm:p-6">
        <div className="flex-1 flex flex-col gap-3 sm:gap-6">
          <GameCanvas key={gameKey} onGameComplete={handleGameComplete} onRestart={handleRestart} />
          <GameControls />
        </div>
        {/* SDG Info Panel - shows below on mobile, sidebar on desktop */}
        <aside className="w-full lg:w-80 xl:w-96">
          <SDGInfoPanel />
        </aside>
      </div>
    </div>
  )
}
