-- =============================================================================
-- SDG Tower Game - Complete Database Schema
-- =============================================================================
-- Run this ONCE in the Supabase SQL Editor
-- Safe to run multiple times (uses IF NOT EXISTS and DROP IF EXISTS)
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============================================================================
-- 1. PROFILES TABLE (User Authentication Data)
-- =============================================================================

-- Create profiles table linked to Supabase auth.users
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL DEFAULT 'Unknown',
  email VARCHAR(255) NOT NULL DEFAULT '',
  college_roll_number VARCHAR(32) NOT NULL DEFAULT 'UNKNOWN',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_profiles_full_name ON profiles(full_name);
CREATE INDEX IF NOT EXISTS idx_profiles_college_roll ON profiles(college_roll_number);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- Enable Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Drop existing policies to avoid conflicts (table exists now)
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;
DROP POLICY IF EXISTS "Public can view profiles" ON profiles;

-- RLS Policies for profiles
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Public can view profiles" ON profiles
  FOR SELECT USING (true);

-- =============================================================================
-- 2. GAME SESSIONS TABLE (Leaderboard & Score Data)
-- =============================================================================

-- Create game_sessions table
CREATE TABLE IF NOT EXISTS game_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  player_name VARCHAR(50) NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  cubes_stacked INTEGER NOT NULL CHECK (cubes_stacked >= 0 AND cubes_stacked <= 17),
  time_elapsed DECIMAL(10, 2) NOT NULL CHECK (time_elapsed >= 0),
  stage_reached INTEGER NOT NULL DEFAULT 1 CHECK (stage_reached >= 1 AND stage_reached <= 6),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_game_sessions_cubes_stacked ON game_sessions(cubes_stacked DESC);
CREATE INDEX IF NOT EXISTS idx_game_sessions_completed ON game_sessions(completed);
CREATE INDEX IF NOT EXISTS idx_game_sessions_created_at ON game_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_sessions_player_name ON game_sessions(player_name);
CREATE INDEX IF NOT EXISTS idx_game_sessions_user_id ON game_sessions(user_id);

-- Enable Row Level Security
ALTER TABLE game_sessions ENABLE ROW LEVEL SECURITY;

-- Drop existing policies to avoid conflicts (table exists now)
DROP POLICY IF EXISTS "Allow public read access" ON game_sessions;
DROP POLICY IF EXISTS "Allow public insert access" ON game_sessions;
DROP POLICY IF EXISTS "Allow auth insert own session" ON game_sessions;
DROP POLICY IF EXISTS "Allow owner delete" ON game_sessions;

-- RLS Policies for game_sessions
CREATE POLICY "Allow public read access" ON game_sessions
  FOR SELECT USING (true);

CREATE POLICY "Allow public insert access" ON game_sessions
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow owner delete" ON game_sessions
  FOR DELETE USING (
    player_name = COALESCE(
      (SELECT college_roll_number FROM profiles WHERE id = auth.uid()),
      ''
    )
    OR (user_id IS NOT NULL AND user_id = auth.uid())
  );

-- =============================================================================
-- 3. HELPER FUNCTIONS
-- =============================================================================

-- Function to auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update profiles.updated_at
DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 4. AUTH TRIGGER (Auto-create profile on signup)
-- =============================================================================

-- Function to handle new user signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, college_roll_number)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Unknown'),
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'college_roll_number', 'UNKNOWN')
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    email = COALESCE(EXCLUDED.email, profiles.email),
    college_roll_number = COALESCE(EXCLUDED.college_roll_number, profiles.college_roll_number);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to auto-create profile when user signs up
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- =============================================================================
-- 5. LEADERBOARD FUNCTION
-- =============================================================================

-- Function to get leaderboard with rank
CREATE OR REPLACE FUNCTION get_leaderboard(limit_count INTEGER DEFAULT 10)
RETURNS TABLE (
  rank BIGINT,
  id UUID,
  player_name VARCHAR,
  cubes_stacked INTEGER,
  time_elapsed DECIMAL,
  stage_reached INTEGER,
  completed BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ROW_NUMBER() OVER (ORDER BY gs.cubes_stacked DESC, gs.time_elapsed ASC) AS rank,
    gs.id,
    gs.player_name,
    gs.cubes_stacked,
    gs.time_elapsed,
    gs.stage_reached,
    gs.completed,
    gs.created_at
  FROM game_sessions gs
  ORDER BY gs.cubes_stacked DESC, gs.time_elapsed ASC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 6. MIGRATION HELPERS (Run if tables already exist)
-- =============================================================================

-- Add full_name column to profiles if it doesn't exist
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'profiles' AND column_name = 'full_name'
  ) THEN
    ALTER TABLE profiles ADD COLUMN full_name VARCHAR(100) NOT NULL DEFAULT 'Unknown';
    CREATE INDEX IF NOT EXISTS idx_profiles_full_name ON profiles(full_name);
  END IF;
END $$;

-- Add user_id column to game_sessions if it doesn't exist
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'game_sessions' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE game_sessions ADD COLUMN user_id UUID REFERENCES auth.users(id);
    CREATE INDEX IF NOT EXISTS idx_game_sessions_user_id ON game_sessions(user_id);
  END IF;
END $$;

-- Create profiles for any existing users who don't have one
INSERT INTO profiles (id, full_name, email, college_roll_number)
SELECT 
  u.id, 
  COALESCE(u.raw_user_meta_data->>'full_name', 'Unknown'),
  COALESCE(u.email, ''),
  COALESCE(u.raw_user_meta_data->>'college_roll_number', 'UNKNOWN')
FROM auth.users u
WHERE u.id NOT IN (SELECT id FROM profiles)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- USAGE NOTES:
-- 1) Run this entire file in Supabase SQL Editor
-- 2) Enable Email Auth in Authentication → Providers
-- 3) Disable email confirmation for testing (optional): 
--    Authentication → Settings → Disable "Confirm email"
-- 4) Test leaderboard: SELECT * FROM get_leaderboard(10);
-- =============================================================================
