"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Trophy, Clock, Target, Medal, Crown } from "lucide-react"
import { getLeaderboard, GameSession } from "@/lib/leaderboard-service"

export function Leaderboard() {
  const [entries, setEntries] = useState<GameSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchLeaderboard() {
      try {
        const data = await getLeaderboard(10)
        setEntries(data)
      } catch (err) {
        setError("Failed to load leaderboard")
        console.error(err)
      } finally {
        setLoading(false)
      }
    }

    fetchLeaderboard()
  }, [])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const getRankIcon = (rank: number) => {
    switch (rank) {
      case 1:
        return <Crown className="w-5 h-5 text-yellow-500" />
      case 2:
        return <Medal className="w-5 h-5 text-gray-400" />
      case 3:
        return <Medal className="w-5 h-5 text-amber-600" />
      default:
        return <span className="w-5 h-5 text-center text-gray-500 font-bold text-sm">{rank}</span>
    }
  }

  const getRankStyle = (rank: number) => {
    switch (rank) {
      case 1:
        return "bg-gradient-to-r from-yellow-50 to-amber-50 border-yellow-200"
      case 2:
        return "bg-gradient-to-r from-gray-50 to-slate-50 border-gray-200"
      case 3:
        return "bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200"
      default:
        return "bg-white border-gray-100"
    }
  }

  if (loading) {
    return (
      <Card className="p-6 bg-white shadow-lg border-0">
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-pink-500"></div>
        </div>
      </Card>
    )
  }

  if (error) {
    return (
      <Card className="p-6 bg-white shadow-lg border-0">
        <div className="text-center text-red-500">{error}</div>
      </Card>
    )
  }

  return (
    <Card className="p-4 sm:p-6 bg-white shadow-xl border-0 overflow-hidden">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-500 to-orange-500 flex items-center justify-center shadow-lg">
          <Trophy className="w-5 h-5 text-white" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-800">Leaderboard</h2>
          <p className="text-xs text-gray-500">Top SDG Tower builders</p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <Target className="w-12 h-12 mx-auto mb-2 opacity-30" />
          <p>No scores yet. Be the first!</p>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry, index) => (
            <div
              key={entry.id}
              className={`flex items-center gap-3 p-3 rounded-xl border transition-all hover:scale-[1.02] ${getRankStyle(index + 1)}`}
            >
              <div className="w-8 h-8 flex items-center justify-center">
                {getRankIcon(index + 1)}
              </div>
              
              <div className="flex-1 min-w-0">
                <div className="font-bold text-gray-800 truncate">
                  {entry.player_name}
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  <span className="flex items-center gap-1">
                    <Target className="w-3 h-3" />
                    {entry.cubes_stacked}/17
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatTime(entry.time_elapsed)}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <div className="text-2xl font-black bg-gradient-to-r from-pink-600 to-orange-500 bg-clip-text text-transparent">
                  {entry.cubes_stacked}
                </div>
                <div className="text-[10px] text-gray-400 uppercase font-medium">cubes</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
