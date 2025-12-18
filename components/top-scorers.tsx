"use client"

import { useEffect, useState, useCallback } from "react"
import { Trophy, RefreshCw } from "lucide-react"
import { getLeaderboard, GameSession } from "@/lib/leaderboard-service"

// Cache leaderboard in memory to avoid refetching on every mount
let cachedLeaderboard: GameSession[] | null = null
let lastFetchTime = 0
const CACHE_DURATION = 30000 // 30 seconds

export function TopScorers() {
  const [entries, setEntries] = useState<GameSession[]>(cachedLeaderboard || [])
  const [loading, setLoading] = useState(!cachedLeaderboard)
  const [refreshing, setRefreshing] = useState(false)

  const fetchLeaderboard = useCallback(async (force = false) => {
    const now = Date.now()
    console.log('[TopScorers] fetchLeaderboard called, force:', force)
    
    // Use cache if available and not expired (unless forced)
    if (!force && cachedLeaderboard && (now - lastFetchTime) < CACHE_DURATION) {
      console.log('[TopScorers] Using cached data:', cachedLeaderboard.length, 'entries')
      setEntries(cachedLeaderboard)
      setLoading(false)
      return
    }

    if (force) setRefreshing(true)
    
    try {
      console.log('[TopScorers] Fetching from API...')
      const data = await getLeaderboard(5)
      console.log('[TopScorers] Got data:', data?.length || 0, 'entries')
      cachedLeaderboard = data
      lastFetchTime = Date.now()
      setEntries(data)
    } catch (err) {
      console.error("[TopScorers] Failed to load leaderboard:", err)
      // On error, show empty state instead of infinite loading
      setEntries([])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    // Fetch immediately (uses cache if available)
    fetchLeaderboard()
    
    // Safety timeout - if still loading after 4 seconds, show empty state
    const safetyTimeout = setTimeout(() => {
      if (loading) {
        console.warn('[TopScorers] Safety timeout triggered')
        setLoading(false)
        setEntries([])
      }
    }, 4000)
    
    // Refresh every 30 seconds
    const interval = setInterval(() => fetchLeaderboard(true), 30000)
    return () => {
      clearInterval(interval)
      clearTimeout(safetyTimeout)
    }
  }, [fetchLeaderboard, loading])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  if (loading) {
    return (
      <div className="bg-gradient-to-br from-amber-50 to-yellow-50 rounded-xl p-4 border border-amber-200">
        <div className="flex items-center gap-2 mb-3">
          <Trophy className="w-4 h-4 text-amber-500" />
          <span className="text-sm font-bold text-amber-700">Top Scorers</span>
        </div>
        <div className="flex justify-center py-4">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-amber-500"></div>
        </div>
      </div>
    )
  }

  if (entries.length === 0) {
    return (
      <div className="bg-gradient-to-br from-amber-50 to-yellow-50 rounded-xl p-4 border border-amber-200">
        <div className="flex items-center gap-2 mb-3">
          <Trophy className="w-4 h-4 text-amber-500" />
          <span className="text-sm font-bold text-amber-700">Top Scorers</span>
        </div>
        <p className="text-xs text-gray-500 text-center py-2">No scores yet. Be the first!</p>
      </div>
    )
  }

  return (
    <div className="bg-gradient-to-br from-amber-50 to-yellow-50 rounded-xl p-4 border border-amber-200">
      <div className="flex items-center gap-2 mb-3">
        <Trophy className="w-4 h-4 text-amber-500" />
        <span className="text-sm font-bold text-amber-700">Top 5 Scorers</span>
      </div>
      
      {/* Table Header */}
      <div className="grid grid-cols-[1.5rem_1fr_3rem_3rem] gap-2 text-[10px] font-bold text-gray-500 uppercase tracking-wide mb-2 px-1">
        <span>#</span>
        <span>Name</span>
        <span className="text-center">Cubes</span>
        <span className="text-center">Time</span>
      </div>
      
      {/* Table Body */}
      <div className="space-y-1.5">
        {entries.map((entry, index) => (
          <div 
            key={entry.id} 
            className={`grid grid-cols-[1.5rem_1fr_3rem_3rem] gap-2 items-center text-xs py-1.5 px-1 rounded-lg ${
              index === 0 ? 'bg-yellow-100 border border-yellow-300' : 
              index === 1 ? 'bg-gray-100 border border-gray-200' :
              index === 2 ? 'bg-amber-100 border border-amber-200' :
              'bg-white/50'
            }`}
          >
            <span className={`font-bold ${
              index === 0 ? 'text-yellow-600' : 
              index === 1 ? 'text-gray-500' :
              index === 2 ? 'text-amber-600' :
              'text-gray-400'
            }`}>
              {index + 1}
            </span>
            <span className="font-medium text-gray-800 truncate" title={entry.display_name || entry.player_name}>
              {entry.display_name || entry.player_name}
            </span>
            <span className="text-center font-bold text-pink-600">
              {entry.cubes_stacked}
            </span>
            <span className="text-center text-gray-600 font-mono text-[10px]">
              {formatTime(entry.time_elapsed)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
