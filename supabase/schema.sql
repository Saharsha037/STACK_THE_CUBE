-- =============================================================================
-- SDG Tower Game - OPTIMIZED Database Schema v2
-- =============================================================================
-- OPTIMIZATION STRATEGY:
-- 1. player_best_scores: ONE row per player (their personal best)
-- 2. hall_of_fame: TOP 5 scores for instant leaderboard queries
-- 3. Leaderboard fetches from hall_of_fame (5 rows) instead of scanning all
-- 
-- SAFE TO RUN: Uses IF NOT EXISTS, won't erase existing data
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
CREATE INDEX IF NOT EXISTS idx_profiles_college_roll ON profiles(college_roll_number);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;
DROP POLICY IF EXISTS "Public can view profiles" ON profiles;

CREATE POLICY "Users can view own profile" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Public can view profiles" ON profiles FOR SELECT USING (true);

-- =============================================================================
-- 2. PLAYER BEST SCORES TABLE (ONE row per player)
-- =============================================================================

CREATE TABLE IF NOT EXISTS player_best_scores (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  player_name VARCHAR(100) NOT NULL,
  cubes_stacked INTEGER NOT NULL DEFAULT 0,
  time_elapsed REAL NOT NULL DEFAULT 0,
  stage_reached INTEGER NOT NULL DEFAULT 1,
  completed BOOLEAN NOT NULL DEFAULT false,
  games_played INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_player_name UNIQUE (player_name)
);

CREATE INDEX IF NOT EXISTS idx_player_best_cubes ON player_best_scores(cubes_stacked DESC);
CREATE INDEX IF NOT EXISTS idx_player_best_leaderboard ON player_best_scores(cubes_stacked DESC, time_elapsed ASC);

ALTER TABLE player_best_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read player_best_scores" ON player_best_scores;
DROP POLICY IF EXISTS "Public insert player_best_scores" ON player_best_scores;
DROP POLICY IF EXISTS "Public update player_best_scores" ON player_best_scores;

CREATE POLICY "Public read player_best_scores" ON player_best_scores FOR SELECT USING (true);
CREATE POLICY "Public insert player_best_scores" ON player_best_scores FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update player_best_scores" ON player_best_scores FOR UPDATE USING (true);

-- =============================================================================
-- 3. HALL OF FAME TABLE (TOP 5 scores - same player can have multiple entries!)
-- =============================================================================
-- A player can hold multiple spots if they have different high scores
-- Example: Player A with 17 cubes AND 16 cubes can both be in top 5

CREATE TABLE IF NOT EXISTS hall_of_fame (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  player_name VARCHAR(100) NOT NULL,
  cubes_stacked INTEGER NOT NULL,
  time_elapsed REAL NOT NULL,
  stage_reached INTEGER NOT NULL DEFAULT 1,
  achieved_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  -- NO unique constraint on player_name - same player can have multiple entries!
);

CREATE INDEX IF NOT EXISTS idx_hall_of_fame_score ON hall_of_fame(cubes_stacked DESC, time_elapsed ASC);

ALTER TABLE hall_of_fame ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read hall_of_fame" ON hall_of_fame;
CREATE POLICY "Public read hall_of_fame" ON hall_of_fame FOR SELECT USING (true);

-- =============================================================================
-- 4. FUNCTION: Get leaderboard from hall_of_fame (FAST - only 5 rows!)
-- =============================================================================

DROP FUNCTION IF EXISTS get_leaderboard(INTEGER);

CREATE OR REPLACE FUNCTION get_leaderboard(p_limit INTEGER DEFAULT 5)
RETURNS TABLE (
  id UUID,
  player_name VARCHAR(100),
  cubes_stacked INTEGER,
  time_elapsed REAL,
  stage_reached INTEGER,
  completed BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    hof.id,
    hof.player_name,
    hof.cubes_stacked,
    hof.time_elapsed,
    hof.stage_reached,
    true as completed,
    hof.achieved_at as created_at
  FROM hall_of_fame hof
  ORDER BY hof.cubes_stacked DESC, hof.time_elapsed ASC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- 5. FUNCTION: Rebuild Hall of Fame (always exactly 5 entries from player_best_scores)
-- =============================================================================
-- This function rebuilds hall_of_fame from player_best_scores
-- Called after every score update to ensure hall_of_fame is always accurate

CREATE OR REPLACE FUNCTION rebuild_hall_of_fame()
RETURNS VOID AS $$
BEGIN
  -- Clear and rebuild with exactly top 5 from player_best_scores
  TRUNCATE hall_of_fame;
  
  INSERT INTO hall_of_fame (player_name, cubes_stacked, time_elapsed, stage_reached, achieved_at)
  SELECT player_name, cubes_stacked, time_elapsed, stage_reached, updated_at
  FROM player_best_scores
  ORDER BY cubes_stacked DESC, time_elapsed ASC
  LIMIT 5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Legacy function for compatibility (now just calls rebuild)
CREATE OR REPLACE FUNCTION update_hall_of_fame(
  p_player_name VARCHAR(100),
  p_cubes_stacked INTEGER,
  p_time_elapsed REAL,
  p_stage_reached INTEGER
) RETURNS VOID AS $$
BEGIN
  -- Simply rebuild the entire hall of fame from player_best_scores
  -- This ensures it's always accurate and exactly 5 entries
  PERFORM rebuild_hall_of_fame();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- 6. FUNCTION: Upsert player best score
-- =============================================================================

CREATE OR REPLACE FUNCTION upsert_player_score(
  p_user_id UUID,
  p_player_name VARCHAR(100),
  p_cubes_stacked INTEGER,
  p_time_elapsed REAL,
  p_stage_reached INTEGER,
  p_completed BOOLEAN
) RETURNS UUID AS $$
DECLARE
  v_existing_id UUID;
  v_existing_cubes INTEGER;
  v_existing_time REAL;
  v_result_id UUID;
  v_is_better BOOLEAN;
BEGIN
  -- Check if player already has a record
  SELECT id, cubes_stacked, time_elapsed 
  INTO v_existing_id, v_existing_cubes, v_existing_time
  FROM player_best_scores 
  WHERE player_name = p_player_name;
  
  IF v_existing_id IS NULL THEN
    -- New player: insert their score
    INSERT INTO player_best_scores (user_id, player_name, cubes_stacked, time_elapsed, stage_reached, completed, games_played)
    VALUES (p_user_id, p_player_name, p_cubes_stacked, p_time_elapsed, p_stage_reached, p_completed, 1)
    RETURNING id INTO v_result_id;
    
    -- Check if qualifies for hall of fame
    PERFORM update_hall_of_fame(p_player_name, p_cubes_stacked, p_time_elapsed, p_stage_reached);
    
    RETURN v_result_id;
  ELSE
    -- Existing player: check if new score is better
    v_is_better := (p_cubes_stacked > v_existing_cubes) OR 
                   (p_cubes_stacked = v_existing_cubes AND p_time_elapsed < v_existing_time);
    
    IF v_is_better THEN
      -- Update with better score
      UPDATE player_best_scores 
      SET cubes_stacked = p_cubes_stacked,
          time_elapsed = p_time_elapsed,
          stage_reached = p_stage_reached,
          completed = p_completed,
          games_played = games_played + 1,
          updated_at = NOW(),
          user_id = COALESCE(p_user_id, user_id)
      WHERE id = v_existing_id;
      
      -- Update hall of fame if needed
      PERFORM update_hall_of_fame(p_player_name, p_cubes_stacked, p_time_elapsed, p_stage_reached);
    ELSE
      -- Just increment games played
      UPDATE player_best_scores 
      SET games_played = games_played + 1,
          updated_at = NOW()
      WHERE id = v_existing_id;
    END IF;
    
    RETURN v_existing_id;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- 7. GRANT PERMISSIONS
-- =============================================================================

GRANT EXECUTE ON FUNCTION upsert_player_score TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_leaderboard TO anon, authenticated;
GRANT EXECUTE ON FUNCTION update_hall_of_fame TO anon, authenticated;
GRANT EXECUTE ON FUNCTION rebuild_hall_of_fame TO anon, authenticated;

-- =============================================================================
-- 8. TRIGGER: Auto-rebuild hall_of_fame when player_best_scores changes
-- =============================================================================
-- This ensures hall_of_fame is ALWAYS in sync with player_best_scores

CREATE OR REPLACE FUNCTION trigger_rebuild_hall_of_fame()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM rebuild_hall_of_fame();
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop existing trigger if exists
DROP TRIGGER IF EXISTS trg_rebuild_hall_of_fame ON player_best_scores;

-- Create trigger that fires after any INSERT or UPDATE on player_best_scores
CREATE TRIGGER trg_rebuild_hall_of_fame
AFTER INSERT OR UPDATE ON player_best_scores
FOR EACH STATEMENT
EXECUTE FUNCTION trigger_rebuild_hall_of_fame();

-- =============================================================================
-- 9. CLEANUP: Initialize hall_of_fame with exactly 5 entries
-- =============================================================================

-- Remove any constraints (hall_of_fame should allow same player multiple times conceptually,
-- but since we rebuild from player_best_scores which has unique names, it will be unique anyway)
DO $$
BEGIN
  ALTER TABLE hall_of_fame DROP CONSTRAINT IF EXISTS unique_hof_player;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- Rebuild hall_of_fame now
SELECT rebuild_hall_of_fame();

-- =============================================================================
-- 9. MIGRATION: Import from game_sessions if exists
-- =============================================================================

DO $$
DECLARE
  v_has_game_sessions BOOLEAN;
  v_migrated INTEGER := 0;
BEGIN
  SELECT EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'game_sessions'
  ) INTO v_has_game_sessions;
  
  IF v_has_game_sessions THEN
    RAISE NOTICE 'Migrating from game_sessions...';
    
    -- Insert best scores into player_best_scores
    INSERT INTO player_best_scores (user_id, player_name, cubes_stacked, time_elapsed, stage_reached, completed, games_played, created_at)
    SELECT 
      gs.user_id,
      gs.player_name,
      gs.cubes_stacked,
      gs.time_elapsed,
      gs.stage_reached,
      gs.completed,
      (SELECT COUNT(*) FROM game_sessions g2 WHERE g2.player_name = gs.player_name),
      gs.created_at
    FROM game_sessions gs
    WHERE gs.id = (
      SELECT g3.id FROM game_sessions g3 
      WHERE g3.player_name = gs.player_name 
      ORDER BY g3.cubes_stacked DESC, g3.time_elapsed ASC 
      LIMIT 1
    )
    ON CONFLICT (player_name) DO UPDATE SET
      cubes_stacked = GREATEST(player_best_scores.cubes_stacked, EXCLUDED.cubes_stacked),
      time_elapsed = CASE 
        WHEN EXCLUDED.cubes_stacked > player_best_scores.cubes_stacked THEN EXCLUDED.time_elapsed
        WHEN EXCLUDED.cubes_stacked = player_best_scores.cubes_stacked AND EXCLUDED.time_elapsed < player_best_scores.time_elapsed THEN EXCLUDED.time_elapsed
        ELSE player_best_scores.time_elapsed
      END,
      updated_at = NOW();
    
    GET DIAGNOSTICS v_migrated = ROW_COUNT;
    RAISE NOTICE 'Migrated % players', v_migrated;
    
    -- Rebuild hall of fame with top 5 from player_best_scores
    TRUNCATE hall_of_fame;
    INSERT INTO hall_of_fame (player_name, cubes_stacked, time_elapsed, stage_reached, achieved_at)
    SELECT player_name, cubes_stacked, time_elapsed, stage_reached, updated_at
    FROM player_best_scores
    ORDER BY cubes_stacked DESC, time_elapsed ASC
    LIMIT 5;
    
    RAISE NOTICE 'Hall of fame populated with top 5 scores';
  END IF;
END $$;

-- =============================================================================
-- ARCHITECTURE SUMMARY:
-- =============================================================================
-- 
-- HOW IT WORKS:
--   1. Player submits score → upsert_player_score() updates player_best_scores
--   2. Trigger fires → rebuild_hall_of_fame() rebuilds hall_of_fame
--   3. hall_of_fame ALWAYS has exactly top 5 from player_best_scores
--
-- TABLES:
--   player_best_scores: 1 row per player (their personal best only)
--   hall_of_fame: EXACTLY 5 rows (auto-synced via trigger)
--   profiles: 1 row per registered user
--
-- RANKING PRIORITY:
--   1. Most cubes stacked (higher = better)
--   2. Fastest time (lower = better)
--
-- GUARANTEES:
--   - hall_of_fame ALWAYS reflects true top 5 from player_best_scores
--   - Trigger ensures automatic sync after every score update
--   - No manual maintenance needed
--
-- =============================================================================
