import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Types for our database tables
export interface LeaderboardEntry {
  id?: string
  player_name: string
  cubes_stacked: number
  time_elapsed: number
  completed: boolean
  created_at?: string
}

export interface GameSession {
  id?: string
  player_name: string
  display_name?: string  // Full name from profiles table
  cubes_stacked: number
  time_elapsed: number
  stage_reached: number
  completed: boolean
  created_at?: string
}
