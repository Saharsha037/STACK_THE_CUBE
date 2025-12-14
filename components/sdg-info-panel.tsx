"use client"

import { Card } from "@/components/ui/card"
import { useState, useEffect, useRef } from "react"
import { SDG_DATA } from "@/lib/sdg-data"
import { Globe } from "lucide-react"
import { TopScorers } from "./top-scorers"

export function SDGInfoPanel() {
  const [selectedSDG, setSelectedSDG] = useState(1)
  const resumeTimerRef = useRef<NodeJS.Timeout | null>(null)

  // Auto-rotate SDG icons every 2.5 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setSelectedSDG(prev => prev >= 17 ? 1 : prev + 1)
    }, 2500)

    return () => clearInterval(interval)
  }, [])

  // Handle user selection - show for 4 seconds then resume auto-rotation
  const handleSDGSelect = (sdgId: number) => {
    setSelectedSDG(sdgId)
    
    // Clear any existing resume timer
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current)
    }
  }

  const sdg = SDG_DATA[selectedSDG - 1]

  return (
    <div className="space-y-4">
      {/* Current SDG Display */}
      <Card className="p-4 overflow-hidden bg-white shadow-xl border-0 relative" style={{ borderLeftWidth: 5, borderLeftColor: sdg.color }}>
        <div className="space-y-3">
          {/* Header with icon and title */}
          <div className="flex items-center gap-3">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shadow-lg transition-all duration-500"
              style={{ backgroundColor: sdg.color }}
            >
              {sdg.icon}
            </div>
            <div className="flex-1">
              <div className="text-[10px] font-bold bg-gradient-to-r from-pink-600 to-orange-500 bg-clip-text text-transparent uppercase tracking-widest">
                SDG Goal {sdg.id}
              </div>
              <h3 className="font-bold text-base leading-tight text-gray-800">{sdg.shortTitle}</h3>
            </div>
          </div>

          {/* Description */}
          <div className="bg-gradient-to-r from-pink-50 to-orange-50 rounded-lg p-3 border border-pink-100">
            <p className="text-sm text-gray-700 leading-relaxed">{sdg.description}</p>
          </div>

          {/* All 17 Goals Grid */}
          <div>
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Explore All Goals</div>
            <div className="grid grid-cols-6 gap-1.5">
              {SDG_DATA.map((s) => (
                <button
                  key={s.id}
                  onClick={() => handleSDGSelect(s.id)}
                  className="aspect-square rounded-md text-white font-bold text-xs transition-all duration-300 hover:scale-110 active:scale-95"
                  style={{
                    backgroundColor: s.color,
                    opacity: selectedSDG === s.id ? 1 : 0.5,
                    transform: selectedSDG === s.id ? "scale(1.15)" : "scale(1)",
                    boxShadow: selectedSDG === s.id ? `0 4px 15px ${s.color}66` : '0 1px 3px rgba(0,0,0,0.1)',
                  }}
                  title={s.shortTitle}
                >
                  {s.id}
                </button>
              ))}
            </div>
          </div>
        </div>
        
        {/* Animated progress bar showing auto-rotation */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-100">
          <div 
            className="h-full bg-gradient-to-r from-pink-500 to-orange-400 transition-all"
            style={{ 
              width: `${(selectedSDG / 17) * 100}%`,
              transition: 'width 0.3s ease-out'
            }}
          />
        </div>
      </Card>

      {/* About SDGs Card */}
      <Card className="p-4 bg-gradient-to-br from-pink-50 via-white to-orange-50 border-0 shadow-lg">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-pink-500 to-orange-400 flex items-center justify-center flex-shrink-0 shadow-md">
            <Globe className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="font-bold text-gray-800 text-sm mb-1">About the SDGs</h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              The 17 Sustainable Development Goals are the world&apos;s shared plan to end poverty, protect the planet, and ensure prosperity for all by 2030.
            </p>
          </div>
        </div>
      </Card>

      {/* Top Scorers Leaderboard */}
      <TopScorers />
    </div>
  )
}
