"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Trophy, Send, X } from "lucide-react"
import { saveGameSession } from "@/lib/leaderboard-service"

interface SubmitScoreModalProps {
  cubesStacked: number
  timeElapsed: number
  stageReached: number
  completed: boolean
  onClose: () => void
  onSubmitted: () => void
}

export function SubmitScoreModal({
  cubesStacked,
  timeElapsed,
  stageReached,
  completed,
  onClose,
  onSubmitted,
}: SubmitScoreModalProps) {
  const [playerName, setPlayerName] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!playerName.trim()) {
      setError("Please enter your name")
      return
    }

    if (playerName.trim().length < 2) {
      setError("Name must be at least 2 characters")
      return
    }

    if (playerName.trim().length > 20) {
      setError("Name must be 20 characters or less")
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      await saveGameSession({
        player_name: playerName.trim(),
        cubes_stacked: cubesStacked,
        time_elapsed: timeElapsed,
        stage_reached: stageReached,
        completed: completed,
      })
      
      setSubmitted(true)
      setTimeout(() => {
        onSubmitted()
      }, 1500)
    } catch (err) {
      console.error("Failed to submit score:", err)
      setError("Failed to submit score. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  if (submitted) {
    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <Card className="max-w-sm w-full p-6 text-center animate-in zoom-in bg-white border-0 shadow-2xl">
          <div className="w-16 h-16 bg-gradient-to-br from-green-400 to-green-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
            <Trophy className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Score Submitted!</h2>
          <p className="text-gray-500">Check the leaderboard to see your ranking</p>
        </Card>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <Card className="max-w-sm w-full p-6 animate-in zoom-in bg-white border-0 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-pink-500 to-orange-500 rounded-xl flex items-center justify-center">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            <h2 className="text-xl font-bold text-gray-800">Submit Score</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        <div className="bg-gradient-to-br from-pink-50 to-orange-50 rounded-xl p-4 mb-4 border border-pink-100">
          <div className="flex justify-between items-center">
            <div>
              <div className="text-xs text-gray-500 uppercase font-medium">Cubes Stacked</div>
              <div className="text-3xl font-black bg-gradient-to-r from-pink-600 to-orange-500 bg-clip-text text-transparent">
                {cubesStacked}/17
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-gray-500 uppercase font-medium">Time</div>
              <div className="text-2xl font-bold text-gray-700">{formatTime(timeElapsed)}</div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Your Name
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPlayerName(e.target.value)}
              placeholder="Enter your name"
              maxLength={20}
              className="w-full h-10 px-3 py-2 text-sm rounded-md border border-pink-200 focus:border-pink-400 focus:ring-2 focus:ring-pink-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              disabled={submitting}
            />
            {error && (
              <p className="text-red-500 text-sm mt-1">{error}</p>
            )}
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="flex-1 border-gray-200"
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="flex-1 bg-gradient-to-r from-pink-500 to-orange-500 hover:from-pink-600 hover:to-orange-600 text-white"
              disabled={submitting}
            >
              {submitting ? (
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
              ) : (
                <>
                  <Send className="w-4 h-4 mr-2" />
                  Submit
                </>
              )}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
