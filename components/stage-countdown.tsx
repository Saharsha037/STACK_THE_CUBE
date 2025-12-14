"use client"

import { Wind, ArrowDown, ArrowLeft, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"

interface StageCountdownProps {
  visible: boolean
  stage: number
  gravity: number
  wind: number
  onComplete: () => void
}

export function StageCountdown({ visible, stage, gravity, wind, onComplete }: StageCountdownProps) {
  if (!visible) return null

  const windDirection = wind > 0 ? "right" : wind < 0 ? "left" : "none"
  
  // Display stage number is 1-indexed (stage 0 = "Stage 1")
  const displayStage = stage + 1

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in p-4">
      <div className="text-center space-y-4 sm:space-y-8 max-w-sm sm:max-w-md w-full">
        <div className="space-y-1 sm:space-y-2">
          <div className="text-3xl sm:text-5xl font-black text-transparent bg-gradient-to-r from-pink-400 to-orange-400 bg-clip-text animate-in slide-in-from-bottom-4">Stage {displayStage}</div>
          <div className="text-base sm:text-xl text-white/70">New challenges ahead!</div>
        </div>

        <div className="bg-white/10 backdrop-blur-md rounded-xl sm:rounded-2xl p-4 sm:p-6 space-y-3 sm:space-y-4 animate-in slide-in-from-bottom-6 delay-150 border border-white/20">
          <div className="text-xs sm:text-sm uppercase tracking-wider text-pink-300 font-bold">New Conditions</div>

          <div className="grid grid-cols-2 gap-2 sm:gap-4">
            {/* Gravity indicator */}
            <div className="flex flex-col items-center gap-1 sm:gap-2 p-2 sm:p-4 bg-gradient-to-br from-pink-500/20 to-pink-600/20 rounded-lg sm:rounded-xl border border-pink-400/30">
              <div className="flex items-center gap-1 sm:gap-2">
                <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5 text-pink-400" />
                <span className="text-[10px] sm:text-xs text-white/70 uppercase font-bold">Gravity</span>
              </div>
              <div className="text-2xl sm:text-3xl font-bold text-white">{gravity.toFixed(1)}</div>
            </div>

            {/* Wind indicator */}
            <div className="flex flex-col items-center gap-1 sm:gap-2 p-2 sm:p-4 bg-gradient-to-br from-orange-400/20 to-orange-500/20 rounded-lg sm:rounded-xl border border-orange-400/30">
              <div className="flex items-center gap-1 sm:gap-2">
                <Wind className="w-4 h-4 sm:w-5 sm:h-5 text-orange-400" />
                <span className="text-[10px] sm:text-xs text-white/70 uppercase font-bold">Wind</span>
              </div>
              <div className="flex items-center gap-1">
                {windDirection === "left" && <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5 text-orange-400" />}
                <span className="text-2xl sm:text-3xl font-bold text-white">{Math.abs(wind).toFixed(2)}</span>
                {windDirection === "right" && <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-orange-400" />}
              </div>
              <div className="text-[10px] sm:text-xs text-orange-400 font-bold">
                {windDirection === "none" ? "No Wind" : windDirection === "right" ? "→ Right" : "← Left"}
              </div>
            </div>
          </div>
        </div>

        <Button 
          onClick={onComplete}
          size="lg"
          className="bg-gradient-to-r from-pink-500 to-orange-500 hover:from-pink-600 hover:to-orange-600 text-white text-base sm:text-lg px-6 sm:px-10 py-4 sm:py-6 animate-in slide-in-from-bottom-8 delay-300 shadow-lg shadow-pink-500/30 font-bold rounded-xl w-full sm:w-auto"
        >
          Continue
        </Button>
      </div>
    </div>
  )
}
