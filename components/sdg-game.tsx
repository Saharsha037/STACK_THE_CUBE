"use client"

import { useState } from "react"
import { GameCanvas } from "./game-canvas"
import { GameControls } from "./game-controls"
import { SDGInfoPanel } from "./sdg-info-panel"
import { SpectateMode } from "./spectate-mode"
import { GameHeader } from "./game-header"
import type { Cube } from "@/lib/game-types"

export function SDGGame() {
  const [isSpectating, setIsSpectating] = useState(false)
  const [finalCubes, setFinalCubes] = useState<Cube[]>([])

  const handleGameComplete = (cubes: Cube[]) => {
    setFinalCubes(cubes)
    setIsSpectating(true)
  }

  const handleBackToGame = () => {
    setIsSpectating(false)
    window.location.reload()
  }

  if (isSpectating) {
    return <SpectateMode cubes={finalCubes} onBack={handleBackToGame} />
  }

  return (
    <div className="min-h-screen">
      <GameHeader />

      <div className="flex flex-col lg:flex-row min-h-[calc(100vh-60px)] sm:min-h-[calc(100vh-80px)] gap-3 sm:gap-6 p-2 sm:p-6">
        <div className="flex-1 flex flex-col gap-3 sm:gap-6">
          <GameCanvas onGameComplete={handleGameComplete} />
          <GameControls />
        </div>
        <aside className="lg:w-80 xl:w-96 hidden lg:block">
          <SDGInfoPanel />
        </aside>
      </div>
    </div>
  )
}
