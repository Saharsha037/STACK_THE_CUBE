-- =============================================================================
-- SDG Tower Game - OPTIMIZED Database Schema v3
-- =============================================================================
-- 
-- SAFE TO RUN: Preserves all existing data, only adds/updates what's needed
-- 
-- LOGIC FLOW:
-- 1. Player finishes game → Check if beats their personal best
-- 2. If NOT better → Do nothing (don't update anything)
-- 3. If BETTER → Update player_best_scores with new score
-- 4. Check if new score beats anyone in hall_of_fame (top 5)
-- 5. If YES → Rebuild hall_of_fame with new top 5
-- 
-- PRIORITY: cubes_stacked DESC, time_elapsed ASC (more cubes wins, faster time breaks ties)
-- 
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============================================================================
-- 1. PROFILES TABLE (User Authentication Data)
-- =============================================================================

CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL DEFAULT 'Unknown',
  email VARCHAR(255) NOT NULL DEFAULT '',
  college_roll_number VARCHAR(32) NOT NULL DEFAULT 'UNKNOWN',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_full_name ON profiles(full_name);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view profiles" ON profiles;
CREATE POLICY "Public can view profiles" ON profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;
CREATE POLICY "Users can insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);

-- =============================================================================
-- 2. PLAYER BEST SCORES TABLE (ONE row per player - their personal best)
-- =============================================================================

CREATE TABLE IF NOT EXISTS player_best_scores (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  player_name VARCHAR(100) NOT NULL UNIQUE,
  cubes_stacked INTEGER NOT NULL DEFAULT 0,
  time_elapsed REAL NOT NULL DEFAULT 0,
  stage_reached INTEGER NOT NULL DEFAULT 1,
  completed BOOLEAN NOT NULL DEFAULT false,
  games_played INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_best_cubes ON player_best_scores(cubes_stacked DESC, time_elapsed ASC);

ALTER TABLE player_best_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read player_best_scores" ON player_best_scores;
CREATE POLICY "Public read player_best_scores" ON player_best_scores FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert player_best_scores" ON player_best_scores;
CREATE POLICY "Public insert player_best_scores" ON player_best_scores FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update player_best_scores" ON player_best_scores;
CREATE POLICY "Public update player_best_scores" ON player_best_scores FOR UPDATE USING (true);

-- =============================================================================
-- 3. HALL OF FAME TABLE (TOP 5 scores - the leaderboard)
-- =============================================================================

CREATE TABLE IF NOT EXISTS hall_of_fame (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  player_name VARCHAR(100) NOT NULL,
  cubes_stacked INTEGER NOT NULL,
  time_elapsed REAL NOT NULL,
  stage_reached INTEGER NOT NULL DEFAULT 1,
  achieved_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hall_of_fame_rank ON hall_of_fame(cubes_stacked DESC, time_elapsed ASC);

ALTER TABLE hall_of_fame ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read hall_of_fame" ON hall_of_fame;
CREATE POLICY "Public read hall_of_fame" ON hall_of_fame FOR SELECT USING (true);

-- =============================================================================
-- 4. FUNCTION: Check if score is better (higher cubes, or same cubes + faster time)
-- =============================================================================

DROP FUNCTION IF EXISTS is_better_score(INTEGER, REAL, INTEGER, REAL);

CREATE OR REPLACE FUNCTION is_better_score(
  new_cubes INTEGER,
  new_time REAL,
  old_cubes INTEGER,
  old_time REAL
) RETURNS BOOLEAN AS $$
BEGIN
  -- More cubes = better
  IF new_cubes > old_cubes THEN
    RETURN TRUE;
  END IF;
  -- Same cubes but faster time = better
  IF new_cubes = old_cubes AND new_time < old_time THEN
    RETURN TRUE;
  END IF;
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- =============================================================================
-- 5. FUNCTION: Rebuild Hall of Fame (Top 5 from player_best_scores)
-- =============================================================================

DROP FUNCTION IF EXISTS rebuild_hall_of_fame();

CREATE OR REPLACE FUNCTION rebuild_hall_of_fame()
RETURNS VOID AS $$
BEGIN
  -- Clear and rebuild with exactly top 5
  DELETE FROM hall_of_fame;
  
  INSERT INTO hall_of_fame (player_name, cubes_stacked, time_elapsed, stage_reached, achieved_at)
  SELECT player_name, cubes_stacked, time_elapsed, stage_reached, updated_at
  FROM player_best_scores
  ORDER BY cubes_stacked DESC, time_elapsed ASC
  LIMIT 5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- 6. FUNCTION: Submit score (only updates if personal best)
-- =============================================================================

DROP FUNCTION IF EXISTS submit_score(UUID, VARCHAR, INTEGER, REAL, INTEGER, BOOLEAN);

CREATE OR REPLACE FUNCTION submit_score(
  p_user_id UUID,
  p_player_name VARCHAR(100),
  p_cubes_stacked INTEGER,
  p_time_elapsed REAL,
  p_stage_reached INTEGER,
  p_completed BOOLEAN
) RETURNS JSON AS $$
DECLARE
  v_existing RECORD;
  v_is_new_best BOOLEAN := FALSE;
  v_is_new_player BOOLEAN := FALSE;
  v_old_cubes INTEGER := 0;
BEGIN
  -- Check if player exists
  SELECT id, cubes_stacked, time_elapsed 
  INTO v_existing
  FROM player_best_scores 
  WHERE player_name = p_player_name;
  
  IF v_existing IS NULL THEN
    -- NEW PLAYER: Insert their first score
    v_is_new_player := TRUE;
    v_is_new_best := TRUE;
    
    INSERT INTO player_best_scores (
      user_id, player_name, cubes_stacked, time_elapsed, 
      stage_reached, completed, games_played
    ) VALUES (
      p_user_id, p_player_name, p_cubes_stacked, p_time_elapsed,
      p_stage_reached, p_completed, 1
    );
    
  ELSE
    -- EXISTING PLAYER: Check if new score is better
    v_old_cubes := v_existing.cubes_stacked;
    v_is_new_best := is_better_score(p_cubes_stacked, p_time_elapsed, v_existing.cubes_stacked, v_existing.time_elapsed);
    
    IF v_is_new_best THEN
      -- Update with new personal best
      UPDATE player_best_scores 
      SET cubes_stacked = p_cubes_stacked,
          time_elapsed = p_time_elapsed,
          stage_reached = p_stage_reached,
          completed = p_completed,
          games_played = games_played + 1,
          updated_at = NOW(),
          user_id = COALESCE(p_user_id, user_id)
      WHERE player_name = p_player_name;
    ELSE
      -- Just increment games played, don't update score
      UPDATE player_best_scores 
      SET games_played = games_played + 1,
          updated_at = NOW()
      WHERE player_name = p_player_name;
    END IF;
  END IF;
  
  -- Rebuild hall of fame if this was a new best score
  IF v_is_new_best THEN
    PERFORM rebuild_hall_of_fame();
  END IF;
  
  -- Return result
  RETURN json_build_object(
    'success', TRUE,
    'is_new_best', v_is_new_best,
    'is_new_player', v_is_new_player,
    'old_score', v_old_cubes,
    'new_score', p_cubes_stacked
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- 7. FUNCTION: Get leaderboard (returns hall of fame)
-- =============================================================================

DROP FUNCTION IF EXISTS get_leaderboard(INTEGER);

CREATE OR REPLACE FUNCTION get_leaderboard(p_limit INTEGER DEFAULT 5)
RETURNS TABLE (
  id UUID,
  player_name VARCHAR(100),
  cubes_stacked INTEGER,
  time_elapsed REAL,
  stage_reached INTEGER,
  achieved_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    hof.id,
    hof.player_name,
    hof.cubes_stacked,
    hof.time_elapsed,
    hof.stage_reached,
    hof.achieved_at
  FROM hall_of_fame hof
  ORDER BY hof.cubes_stacked DESC, hof.time_elapsed ASC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- 8. GRANT PERMISSIONS
-- =============================================================================

GRANT EXECUTE ON FUNCTION submit_score TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_leaderboard TO anon, authenticated;
GRANT EXECUTE ON FUNCTION rebuild_hall_of_fame TO anon, authenticated;
GRANT EXECUTE ON FUNCTION is_better_score TO anon, authenticated;

-- =============================================================================
-- 9. INITIALIZE: Build hall of fame from existing data
-- =============================================================================

SELECT rebuild_hall_of_fame();

-- =============================================================================
-- SUMMARY:
-- =============================================================================
-- 
-- TABLES:
--   player_best_scores: 1 row per player (their personal best only)
--   hall_of_fame: Exactly 5 rows (top 5 players)
--
-- FLOW:
--   1. submit_score() called when game ends
--   2. Checks if new score beats player's personal best
--   3. If NOT better → only increment games_played
--   4. If BETTER → update personal best, rebuild hall_of_fame
--
-- PRIORITY:
--   1. Most cubes stacked (higher = better)
--   2. Fastest time (lower = better) - for tiebreaker
--
-- =============================================================================
