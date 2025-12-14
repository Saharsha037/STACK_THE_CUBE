import { supabase, LeaderboardEntry, GameSession } from './supabase'

export type { GameSession }

// Get player name from localStorage (set during auth)
export function getPlayerName(): string {
  if (typeof window === 'undefined') return 'Anonymous'
  
  // First try to get the college roll number (set after login)
  const collegeRoll = localStorage.getItem('sdgTowerCollegeRoll')
  if (collegeRoll) return collegeRoll
  
  // Fallback to player name or generate anonymous one
  let playerName = localStorage.getItem('sdgTowerPlayerName')
  if (!playerName) {
    playerName = `Guest_${Math.random().toString(36).substring(2, 8)}`
    localStorage.setItem('sdgTowerPlayerName', playerName)
  }
  return playerName
}

// Set player name in localStorage (called after login with college roll)
export function setPlayerName(name: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('sdgTowerCollegeRoll', name)
    localStorage.setItem('sdgTowerPlayerName', name)
  }
}

// Get player's best score from Supabase
export async function getPlayerBestScore(playerName: string): Promise<GameSession | null> {
  const { data, error } = await supabase
    .from('game_sessions')
    .select('*')
    .eq('player_name', playerName)
    .order('cubes_stacked', { ascending: false })
    .order('time_elapsed', { ascending: true })
    .limit(1)

  if (error) {
    console.error('Error fetching player best:', error)
    return null
  }

  return data && data.length > 0 ? data[0] as GameSession : null
}

// Check if new score is better than existing best
function isNewScoreBetter(newCubes: number, newTime: number, existingBest: GameSession | null): boolean {
  if (!existingBest) return true
  
  // More cubes is always better
  if (newCubes > existingBest.cubes_stacked) return true
  
  // Same cubes but faster time is better
  if (newCubes === existingBest.cubes_stacked && newTime < existingBest.time_elapsed) return true
  
  return false
}

// Auto-submit score - only saves if it's a new personal best
export async function autoSubmitScore(
  cubesStacked: number,
  timeElapsed: number,
  stageReached: number,
  completed: boolean
): Promise<{ submitted: boolean; isNewBest: boolean; message: string }> {
  try {
    const playerName = getPlayerName()
    
    // Get player's current best
    const existingBest = await getPlayerBestScore(playerName)
    
    // Check if this is a new best
    if (!isNewScoreBetter(cubesStacked, timeElapsed, existingBest)) {
      return {
        submitted: false,
        isNewBest: false,
        message: `Not a new best. Your record: ${existingBest?.cubes_stacked} cubes in ${formatTime(existingBest?.time_elapsed || 0)}`
      }
    }
    
    // If player has an existing record, delete it first (keep only best)
    if (existingBest) {
      await supabase
        .from('game_sessions')
        .delete()
        .eq('player_name', playerName)
    }
    
    // Insert new best score
    const { error } = await supabase
      .from('game_sessions')
      .insert([{
        player_name: playerName,
        cubes_stacked: cubesStacked,
        time_elapsed: timeElapsed,
        stage_reached: stageReached,
        completed: completed
      }])

    if (error) {
      console.error('Error saving score:', error)
      return {
        submitted: false,
        isNewBest: false,
        message: 'Failed to save score'
      }
    }

    return {
      submitted: true,
      isNewBest: true,
      message: existingBest 
        ? `New personal best! ${cubesStacked} cubes (was ${existingBest.cubes_stacked})`
        : `Score saved! ${cubesStacked} cubes`
    }
  } catch (err) {
    console.error('Auto-submit error:', err)
    return {
      submitted: false,
      isNewBest: false,
      message: 'Error submitting score'
    }
  }
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

// Save a game session to the database (legacy - for manual submission)
export async function saveGameSession(session: Omit<GameSession, 'id' | 'created_at'>) {
  const { data, error } = await supabase
    .from('game_sessions')
    .insert([session])
    .select()
    .single()

  if (error) {
    console.error('Error saving game session:', error)
    throw error
  }

  return data
}

// Get top scores for leaderboard
export async function getLeaderboard(limit: number = 10) {
  const { data, error } = await supabase
    .from('game_sessions')
    .select('*')
    .order('cubes_stacked', { ascending: false })
    .order('time_elapsed', { ascending: true })
    .limit(limit)

  if (error) {
    console.error('Error fetching leaderboard:', error)
    throw error
  }

  return data as GameSession[]
}
