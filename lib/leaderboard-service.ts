import { supabase, GameSession } from './supabase'

export type { GameSession }

// Get player name from localStorage (set during auth)
export function getPlayerName(): string {
  if (typeof window === 'undefined') return 'Anonymous'
  
  const playerName = localStorage.getItem('sdgTowerPlayerName')
  if (playerName) return playerName
  
  const guestName = `Guest_${Math.random().toString(36).substring(2, 8)}`
  localStorage.setItem('sdgTowerPlayerName', guestName)
  return guestName
}

// Set player name in localStorage (called after login with full name)
export function setPlayerName(name: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('sdgTowerPlayerName', name)
  }
}

// Format time for display
function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

// =============================================================================
// OPTIMIZED: Get leaderboard from hall_of_fame (only 5 rows - INSTANT!)
// =============================================================================

export async function getLeaderboard(limit: number = 5): Promise<GameSession[]> {
  console.log('[Leaderboard] Fetching top', limit, 'scores from hall_of_fame...')
  
  const controller = new AbortController()
  const timeoutId = setTimeout(() => {
    console.log('[Leaderboard] Aborting after 3s timeout')
    controller.abort()
  }, 3000)
  
  try {
    // Fetch from hall_of_fame - only 5 rows, instant query!
    const { data, error } = await supabase
      .from('hall_of_fame')
      .select('id, player_name, cubes_stacked, time_elapsed, stage_reached, achieved_at')
      .order('cubes_stacked', { ascending: false })
      .order('time_elapsed', { ascending: true })
      .limit(limit)
      .abortSignal(controller.signal)

    clearTimeout(timeoutId)
    
    if (error) {
      console.log('[Leaderboard] hall_of_fame error, falling back:', error.message)
      return await getLeaderboardFallback(limit)
    }

    if (!data || data.length === 0) {
      console.log('[Leaderboard] No data in hall_of_fame, trying fallback')
      return await getLeaderboardFallback(limit)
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
    
    console.log('[Leaderboard] Returning', result.length, 'entries from hall_of_fame')
    return result
  } catch (err: unknown) {
    clearTimeout(timeoutId)
    if (err instanceof Error && err.name === 'AbortError') {
      console.log('[Leaderboard] Request aborted due to timeout')
    } else {
      console.error('[Leaderboard] Fetch failed:', err)
    }
    return []
  }
}

// Fallback to old game_sessions table
async function getLeaderboardFallback(limit: number): Promise<GameSession[]> {
  console.log('[Leaderboard Fallback] Trying game_sessions table...')
  
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 3000)
  
  try {
    const { data, error } = await supabase
      .from('game_sessions')
      .select('id, player_name, cubes_stacked, time_elapsed, stage_reached, completed, created_at')
      .order('cubes_stacked', { ascending: false })
      .order('time_elapsed', { ascending: true })
      .limit(limit)
      .abortSignal(controller.signal)

    clearTimeout(timeoutId)

    if (error) {
      console.error('[Leaderboard Fallback] Error:', error.message)
      return []
    }

    console.log('[Leaderboard Fallback] Got', data?.length || 0, 'entries')
    return (data || []).map(session => ({
      ...session,
      display_name: session.player_name
    })) as GameSession[]
  } catch (err) {
    clearTimeout(timeoutId)
    console.error('[Leaderboard Fallback] Failed:', err)
    return []
  }
}

// =============================================================================
// OPTIMIZED: Submit score using upsert function (only if best score)
// =============================================================================

export async function autoSubmitScore(
  cubesStacked: number,
  timeElapsed: number,
  stageReached: number,
  completed: boolean
): Promise<{ submitted: boolean; isNewBest: boolean; message: string }> {
  try {
    const playerName = getPlayerName()
    
    // Get current user ID if logged in
    const { data: { user } } = await supabase.auth.getUser()
    const userId = user?.id || null

    console.log('[Score] Checking score for', playerName, ':', cubesStacked, 'cubes')

    // First, check if this is a new best by fetching current best
    const { data: currentBest } = await supabase
      .from('player_best_scores')
      .select('cubes_stacked, time_elapsed')
      .eq('player_name', playerName)
      .single()

    // Determine if this is a new best score
    const isNewBest = !currentBest || 
      cubesStacked > currentBest.cubes_stacked ||
      (cubesStacked === currentBest.cubes_stacked && timeElapsed < currentBest.time_elapsed)

    if (!isNewBest) {
      console.log('[Score] Not a new best, skipping update')
      return {
        submitted: false,
        isNewBest: false,
        message: `Not a new best. Your record: ${currentBest?.cubes_stacked} cubes`
      }
    }

    console.log('[Score] New best! Submitting score...')

    // Try using the optimized upsert function
    const { error: rpcError } = await supabase.rpc('upsert_player_score', {
      p_user_id: userId,
      p_player_name: playerName,
      p_cubes_stacked: cubesStacked,
      p_time_elapsed: timeElapsed,
      p_stage_reached: stageReached,
      p_completed: completed
    })

    if (!rpcError) {
      console.log('[Score] Saved via upsert_player_score')
      return {
        submitted: true,
        isNewBest: true,
        message: currentBest 
          ? `🏆 New personal best! ${cubesStacked} cubes (was ${currentBest.cubes_stacked})`
          : `🏆 Score saved! ${cubesStacked} cubes`
      }
    }

    console.log('[Score] RPC not available, using fallback:', rpcError.message)
    
    // Fallback: Use old method with game_sessions table
    return await autoSubmitScoreFallback(playerName, cubesStacked, timeElapsed, stageReached, completed)
  } catch (err) {
    console.error('[Score] Auto-submit error:', err)
    return {
      submitted: false,
      isNewBest: false,
      message: 'Error submitting score'
    }
  }
}

// Fallback submit using old game_sessions table
async function autoSubmitScoreFallback(
  playerName: string,
  cubesStacked: number,
  timeElapsed: number,
  stageReached: number,
  completed: boolean
): Promise<{ submitted: boolean; isNewBest: boolean; message: string }> {
  try {
    // Get player's current best
    const { data: existingData } = await supabase
      .from('game_sessions')
      .select('*')
      .eq('player_name', playerName)
      .order('cubes_stacked', { ascending: false })
      .limit(1)

    const existingBest = existingData?.[0] as GameSession | undefined

    // Check if this is a new personal best
    const isNewBest = !existingBest || 
      cubesStacked > existingBest.cubes_stacked ||
      (cubesStacked === existingBest.cubes_stacked && timeElapsed < existingBest.time_elapsed)

    if (!isNewBest) {
      return {
        submitted: false,
        isNewBest: false,
        message: `Not a new best. Your record: ${existingBest?.cubes_stacked} cubes in ${formatTime(existingBest?.time_elapsed || 0)}`
      }
    }

    // Delete old record if exists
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
      console.error('[Score Fallback] Error saving:', error)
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
        ? `🏆 New personal best! ${cubesStacked} cubes (was ${existingBest.cubes_stacked})`
        : `🏆 Score saved! ${cubesStacked} cubes`
    }
  } catch (err) {
    console.error('[Score Fallback] Error:', err)
    return {
      submitted: false,
      isNewBest: false,
      message: 'Error submitting score'
    }
  }
}

// =============================================================================
// Get player's best score
// =============================================================================

export async function getPlayerBestScore(playerName: string): Promise<GameSession | null> {
  // Try new table first
  const { data: newData, error: newError } = await supabase
    .from('player_best_scores')
    .select('*')
    .eq('player_name', playerName)
    .limit(1)

  if (!newError && newData && newData.length > 0) {
    return newData[0] as GameSession
  }

  // Fallback to old table
  const { data, error } = await supabase
    .from('game_sessions')
    .select('*')
    .eq('player_name', playerName)
    .order('cubes_stacked', { ascending: false })
    .limit(1)

  if (error) {
    console.error('Error fetching best score:', error)
    return null
  }

  return data && data.length > 0 ? data[0] as GameSession : null
}

// =============================================================================
// Get Hall of Fame (top scores of all time)
// =============================================================================

export async function getHallOfFame(limit: number = 10): Promise<GameSession[]> {
  const { data, error } = await supabase
    .from('hall_of_fame')
    .select('id, player_name, cubes_stacked, time_elapsed, stage_reached, achieved_at')
    .order('cubes_stacked', { ascending: false })
    .order('time_elapsed', { ascending: true })
    .limit(limit)

  if (error) {
    console.log('[HallOfFame] Table not available yet')
    return []
  }

  return (data || []).map(entry => ({
    ...entry,
    display_name: entry.player_name,
    created_at: entry.achieved_at,
    completed: true
  })) as GameSession[]
}

// =============================================================================
// Save game session (legacy function for SubmitScoreModal compatibility)
// =============================================================================

export async function saveGameSession(session: {
  player_name: string
  cubes_stacked: number
  time_elapsed: number
  stage_reached: number
  completed: boolean
}): Promise<void> {
  // Get current user ID if logged in
  const { data: { user } } = await supabase.auth.getUser()
  const userId = user?.id || null

  // Use the optimized upsert function
  const { error: rpcError } = await supabase.rpc('upsert_player_score', {
    p_user_id: userId,
    p_player_name: session.player_name,
    p_cubes_stacked: session.cubes_stacked,
    p_time_elapsed: session.time_elapsed,
    p_stage_reached: session.stage_reached,
    p_completed: session.completed
  })

  if (rpcError) {
    console.log('[SaveGameSession] RPC not available, using direct insert')
    
    // Fallback: direct insert to player_best_scores
    const { error } = await supabase
      .from('player_best_scores')
      .upsert({
        user_id: userId,
        player_name: session.player_name,
        cubes_stacked: session.cubes_stacked,
        time_elapsed: session.time_elapsed,
        stage_reached: session.stage_reached,
        completed: session.completed,
        games_played: 1
      }, { onConflict: 'player_name' })

    if (error) {
      console.error('[SaveGameSession] Error:', error)
      throw error
    }
  }
}
