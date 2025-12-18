"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Trophy, Clock, Target, CheckCircle, User, Users } from "lucide-react"
import Image from "next/image"

export interface GameOverModalProps {
  isWin: boolean
  cubesPlaced: number
  totalCubes: number
  timeElapsed: number
  stageReached: number
  onRestart: () => void
  onSpectate?: () => void
  failureReason?: "unstable" | "fell-off"
  scoreSubmitStatus?: string | null
  playerName?: string
}

export function GameOverModal({
  isWin,
  cubesPlaced,
  totalCubes,
  timeElapsed,
  stageReached,
  onRestart,
  onSpectate,
  failureReason = "fell-off",
  scoreSubmitStatus,
  playerName,
}: GameOverModalProps) {
  const [confetti, setConfetti] = useState<
    { x: number; y: number; color: string; vx: number; vy: number; life: number }[]
  >([])

  useEffect(() => {
    if (isWin) {
      // Generate confetti particles
      const particles = []
      const colors = [
        "#E5243B",
        "#DDA63A",
        "#4C9F38",
        "#C5192D",
        "#FF3A21",
        "#26BDE2",
        "#FCC30B",
        "#A21942",
        "#FD6925",
        "#DD1367",
      ]

      for (let i = 0; i < 150; i++) {
        particles.push({
          x: Math.random() * window.innerWidth,
          y: -20 - Math.random() * 100,
          color: colors[Math.floor(Math.random() * colors.length)],
          vx: (Math.random() - 0.5) * 4,
          vy: Math.random() * 3 + 2,
          life: 1,
        })
      }
      setConfetti(particles)

      // Animate confetti
      const interval = setInterval(() => {
        setConfetti((prev) =>
          prev
            .map((p) => ({
              ...p,
              x: p.x + p.vx,
              y: p.y + p.vy,
              vy: p.vy + 0.1,
              life: p.life - 0.01,
            }))
            .filter((p) => p.life > 0 && p.y < window.innerHeight),
        )
      }, 16)

      return () => clearInterval(interval)
    }
  }, [isWin])

  const minutes = Math.floor(timeElapsed / 60)
  const seconds = Math.floor(timeElapsed % 60)

  return (
    <>
      {/* Confetti canvas */}
      {isWin && confetti.length > 0 && (
        <div className="fixed inset-0 pointer-events-none z-50">
          {confetti.map((particle, i) => (
            <div
              key={i}
              className="absolute w-2 h-3 rounded-sm"
              style={{
                left: particle.x,
                top: particle.y,
                backgroundColor: particle.color,
                opacity: particle.life,
                transform: `rotate(${particle.x * 2}deg)`,
              }}
            />
          ))}
        </div>
      )}

      {/* Modal overlay */}
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-40 p-2 sm:p-4">
        <Card className="max-w-md w-full p-4 sm:p-8 space-y-4 sm:space-y-6 animate-in zoom-in duration-300 border-0 shadow-2xl bg-white">
          <div className="text-center space-y-3 sm:space-y-4">
            {isWin ? (
              <>
                <div className="flex justify-center">
                  <div className="w-14 h-14 sm:w-20 sm:h-20 bg-gradient-to-br from-pink-500 to-orange-500 rounded-full flex items-center justify-center animate-bounce shadow-lg shadow-pink-500/40">
                    <Trophy className="w-8 h-8 sm:w-12 sm:h-12 text-white" />
                  </div>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-pink-600 to-orange-500 bg-clip-text text-transparent">Congratulations!</h2>
                <p className="text-base sm:text-lg text-gray-600">You successfully stacked all {totalCubes} SDG cubes!</p>
              </>
            ) : (
              <>
                <div className="flex justify-center">
                  <div className="w-14 h-14 sm:w-20 sm:h-20 bg-gradient-to-br from-gray-700 to-gray-900 rounded-full flex items-center justify-center shadow-lg">
                    <Target className="w-8 h-8 sm:w-12 sm:h-12 text-white" />
                  </div>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-gray-800">Game Over</h2>
                <p className="text-base sm:text-lg text-gray-600">
                  {failureReason === "unstable"
                    ? "The cube tipped over! Keep the cubes balanced."
                    : "The cube missed the stack! The base must touch the top of another cube."}
                </p>
              </>
            )}
          </div>

          <div className="space-y-2 sm:space-y-3 bg-gradient-to-br from-pink-50 to-orange-50 p-3 sm:p-4 rounded-xl border border-pink-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-gray-500">
                <Target className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="font-medium text-sm sm:text-base">Cubes Stacked</span>
              </div>
              <span className="font-bold text-gray-800 text-sm sm:text-base">
                {cubesPlaced} / {totalCubes}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-gray-500">
                <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="font-medium text-sm sm:text-base">Time</span>
              </div>
              <span className="font-bold text-gray-800 text-sm sm:text-base">
                {minutes}:{seconds.toString().padStart(2, "0")}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:gap-3">
            {/* Player name and score submit status */}
            {playerName && (
              <div className="flex items-center justify-center gap-2 text-gray-600 text-sm sm:text-base">
                <User className="w-4 h-4" />
                <span>Playing as <strong>{playerName}</strong></span>
              </div>
            )}
            {scoreSubmitStatus && (
              <div className={`flex items-center justify-center gap-2 text-sm sm:text-base py-2 px-3 rounded-lg ${
                scoreSubmitStatus.includes('best') || scoreSubmitStatus.includes('saved') 
                  ? 'bg-green-100 text-green-700' 
                  : scoreSubmitStatus.includes('Not a new') 
                    ? 'bg-gray-100 text-gray-600'
                    : 'bg-blue-100 text-blue-600'
              }`}>
                <CheckCircle className="w-4 h-4" />
                <span>{scoreSubmitStatus}</span>
              </div>
            )}
            
            {/* Join Community QR Code Section - Clickable */}
            <a 
              href="https://chat.whatsapp.com/Dpn4AjyuqKF4zi08IcFxHe" 
              target="_blank" 
              rel="noopener noreferrer"
              className="block bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl p-3 sm:p-4 shadow-lg hover:from-green-600 hover:to-emerald-700 transition-all duration-300 hover:scale-[1.02] cursor-pointer"
            >
              <div className="flex items-center justify-center gap-2 mb-2">
                <Users className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                <span className="text-white font-bold text-sm sm:text-base">Join Our Community!</span>
              </div>
              <div className="bg-white rounded-lg p-2 sm:p-3 flex flex-col items-center">
                <Image 
                  src="/hult_qr.png" 
                  alt="Join Hult Prize at KCE WhatsApp" 
                  width={120} 
                  height={120}
                  className="w-24 h-24 sm:w-28 sm:h-28 object-contain"
                />
                <p className="text-[10px] sm:text-xs text-gray-600 mt-1 text-center font-medium">
                  Scan to join <span className="text-green-600 font-bold">Hult Prize</span> at KCE
                </p>
              </div>
            </a>
            
            <div className="flex gap-2 sm:gap-3">
              <Button onClick={onRestart} className="flex-1 bg-gradient-to-r from-pink-500 to-orange-500 hover:from-pink-600 hover:to-orange-600 text-white font-bold shadow-md text-sm sm:text-base" size="lg">
                Play Again
              </Button>
              {isWin && onSpectate && (
                <Button onClick={onSpectate} variant="outline" className="flex-1 bg-white border-2 border-pink-200 text-pink-600 hover:bg-pink-50 font-bold text-sm sm:text-base" size="lg">
                  View in 3D
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
    </>
  )
}
