import { supabase, GameSession } from './supabase'

export type { GameSession }

// =============================================================================
// PLAYER NAME MANAGEMENT
// =============================================================================

export function getPlayerName(): string {
  if (typeof window === 'undefined') return 'Anonymous'
  
  const playerName = localStorage.getItem('sdgTowerPlayerName')
  if (playerName) return playerName
  
  const guestName = `Guest_${Math.random().toString(36).substring(2, 8)}`
  localStorage.setItem('sdgTowerPlayerName', guestName)
  return guestName
}

export function setPlayerName(name: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('sdgTowerPlayerName', name)
  }
}

// =============================================================================
// FORMAT HELPERS
// =============================================================================

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

// =============================================================================
// GET LEADERBOARD (from hall_of_fame - always exactly 5 entries)
// Called on: page load, reload, play again
// =============================================================================

export async function getLeaderboard(limit: number = 5): Promise<GameSession[]> {
  console.log('[Leaderboard] Fetching hall of fame...')
  
  const controller = new AbortController()
  const timeoutId = setTimeout(() => {
    console.log('[Leaderboard] Timeout after 3s')
    controller.abort()
  }, 3000)
  
  try {
    const { data, error } = await supabase
      .from('hall_of_fame')
      .select('id, player_name, cubes_stacked, time_elapsed, stage_reached, achieved_at')
      .order('cubes_stacked', { ascending: false })
      .order('time_elapsed', { ascending: true })
      .limit(limit)
      .abortSignal(controller.signal)

    clearTimeout(timeoutId)
    
    if (error) {
      console.error('[Leaderboard] Error:', error.message)
      return []
    }

    if (!data || data.length === 0) {
      console.log('[Leaderboard] No entries in hall of fame')
      return []
    }

    const result = data.map(entry => ({
      id: entry.id,
      player_name: entry.player_name,
      display_name: entry.player_name,
      cubes_stacked: entry.cubes_stacked,
      time_elapsed: entry.time_elapsed,
      stage_reached: entry.stage_reached,
      completed: true,
      created_at: entry.achieved_at
    })) as GameSession[]
    
    console.log('[Leaderboard] Returning', result.length, 'entries')
    return result
  } catch (err: unknown) {
    clearTimeout(timeoutId)
    console.error('[Leaderboard] Fetch failed:', err)
    return []
  }
}

// =============================================================================
// SUBMIT SCORE (only updates if it's a new personal best)
// 
// LOGIC:
// 1. Check if player exists in player_best_scores
// 2. If new player → save score, rebuild hall_of_fame
// 3. If existing player → only update if new score is better
// 4. Priority: cubes_stacked DESC, time_elapsed ASC
// =============================================================================

export async function submitScore(
  cubesStacked: number,
  timeElapsed: number,
  stageReached: number,
  completed: boolean
): Promise<{ submitted: boolean; isNewBest: boolean; message: string }> {
  const playerName = getPlayerName()
  
  console.log('[Score] Submitting for', playerName, ':', cubesStacked, 'cubes,', timeElapsed.toFixed(1), 's')

  try {
    // Get current user ID if logged in
    const { data: { user } } = await supabase.auth.getUser()
    const userId = user?.id || null

    // Call the submit_score function in database
    const { data, error } = await supabase.rpc('submit_score', {
      p_user_id: userId,
      p_player_name: playerName,
      p_cubes_stacked: cubesStacked,
      p_time_elapsed: timeElapsed,
      p_stage_reached: stageReached,
      p_completed: completed
    })

    if (error) {
      console.error('[Score] RPC error:', error.message)
      // Fallback to direct insert
      return await submitScoreFallback(userId, playerName, cubesStacked, timeElapsed, stageReached, completed)
    }

    const result = data as { success: boolean; is_new_best: boolean; is_new_player: boolean; old_score: number; new_score: number }
    
    if (result.is_new_best) {
      console.log('[Score] New personal best!')
      if (result.is_new_player) {
        return {
          submitted: true,
          isNewBest: true,
          message: `🏆 Score saved! ${cubesStacked} cubes in ${formatTime(timeElapsed)}`
        }
      } else {
        return {
          submitted: true,
          isNewBest: true,
          message: `🏆 New personal best! ${cubesStacked} cubes (was ${result.old_score})`
        }
      }
    } else {
      console.log('[Score] Not a new best, current best:', result.old_score)
      return {
        submitted: false,
        isNewBest: false,
        message: `Not your best. Record: ${result.old_score} cubes`
      }
    }
  } catch (err) {
    console.error('[Score] Error:', err)
    return {
      submitted: false,
      isNewBest: false,
      message: 'Error saving score'
    }
  }
}

// Fallback when RPC is not available
async function submitScoreFallback(
  userId: string | null,
  playerName: string,
  cubesStacked: number,
  timeElapsed: number,
  stageReached: number,
  completed: boolean
): Promise<{ submitted: boolean; isNewBest: boolean; message: string }> {
  console.log('[Score Fallback] Using direct database operations...')

  try {
    // Get player's current best
    const { data: existing } = await supabase
      .from('player_best_scores')
      .select('cubes_stacked, time_elapsed')
      .eq('player_name', playerName)
      .single()

    // Check if this is a new personal best
    const isNewBest = !existing || 
      cubesStacked > existing.cubes_stacked ||
      (cubesStacked === existing.cubes_stacked && timeElapsed < existing.time_elapsed)

    if (!isNewBest) {
      return {
        submitted: false,
        isNewBest: false,
        message: `Not your best. Record: ${existing?.cubes_stacked} cubes`
      }
    }

    // Upsert the score
    const { error } = await supabase
      .from('player_best_scores')
      .upsert({
        user_id: userId,
        player_name: playerName,
        cubes_stacked: cubesStacked,
        time_elapsed: timeElapsed,
        stage_reached: stageReached,
        completed: completed,
        updated_at: new Date().toISOString()
      }, { onConflict: 'player_name' })

    if (error) {
      console.error('[Score Fallback] Error:', error)
      return {
        submitted: false,
        isNewBest: false,
        message: 'Failed to save score'
      }
    }

    // Rebuild hall of fame
    await supabase.rpc('rebuild_hall_of_fame')

    return {
      submitted: true,
      isNewBest: true,
      message: existing 
        ? `🏆 New personal best! ${cubesStacked} cubes (was ${existing.cubes_stacked})`
        : `🏆 Score saved! ${cubesStacked} cubes`
    }
  } catch (err) {
    console.error('[Score Fallback] Error:', err)
    return {
      submitted: false,
      isNewBest: false,
      message: 'Error saving score'
    }
  }
}

// =============================================================================
// ALIASES (for backward compatibility)
// =============================================================================

export const autoSubmitScore = submitScore

export async function saveGameSession(
  playerName: string,
  cubesStacked: number,
  timeElapsed: number,
  stageReached: number,
  completed: boolean
): Promise<GameSession | null> {
  // Set player name and submit
  setPlayerName(playerName)
  const result = await submitScore(cubesStacked, timeElapsed, stageReached, completed)
  
  if (result.submitted) {
    return {
      player_name: playerName,
      cubes_stacked: cubesStacked,
      time_elapsed: timeElapsed,
      stage_reached: stageReached,
      completed: completed
    } as GameSession
  }
  return null
}

// =============================================================================
// GET PLAYER'S PERSONAL BEST
// =============================================================================

export async function getPlayerBestScore(playerName: string): Promise<GameSession | null> {
  const { data, error } = await supabase
    .from('player_best_scores')
    .select('*')
    .eq('player_name', playerName)
    .single()

  if (error || !data) {
    return null
  }

  return {
    ...data,
    display_name: data.player_name
  } as GameSession
}

// =============================================================================
// CLEAR LEADERBOARD CACHE (call after score submission)
// =============================================================================

let cachedLeaderboard: GameSession[] | null = null
let lastFetchTime = 0

export function clearLeaderboardCache(): void {
  cachedLeaderboard = null
  lastFetchTime = 0
  console.log('[Leaderboard] Cache cleared')
}

export async function getLeaderboardCached(limit: number = 5): Promise<GameSession[]> {
  const now = Date.now()
  const CACHE_DURATION = 10000 // 10 seconds
  
  if (cachedLeaderboard && (now - lastFetchTime) < CACHE_DURATION) {
    return cachedLeaderboard
  }
  
  const data = await getLeaderboard(limit)
  cachedLeaderboard = data
  lastFetchTime = now
  return data
}
