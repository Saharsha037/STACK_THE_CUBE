"use client"

import { createContext, useContext, useEffect, useState, ReactNode } from "react"
import { supabase } from "./supabase"
import { setPlayerName } from "./leaderboard-service"
import { User, Session } from "@supabase/supabase-js"

export interface UserProfile {
  id: string
  full_name: string
  email: string
  college_roll_number: string
  created_at?: string
}

interface AuthContextType {
  user: User | null
  profile: UserProfile | null
  session: Session | null
  loading: boolean
  signUp: (email: string, password: string, fullName: string, collegeRollNumber: string) => Promise<{ error: Error | null }>
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  // Fetch user profile from profiles table
  const fetchProfile = async (userId: string): Promise<UserProfile | null> => {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single()

    if (error) {
      // PGRST116 = no rows returned (profile doesn't exist yet)
      if (error.code === "PGRST116") {
        console.log("Profile not found for user, may need to create one")
      } else {
        console.error("Error fetching profile:", error.message, error.code, error.details)
      }
      return null
    }
    return data as UserProfile
  }

  useEffect(() => {
    // Safety timeout - if auth takes too long, stop loading anyway
    const safetyTimeout = setTimeout(() => {
      console.warn('[Auth] Safety timeout triggered - stopping loading state')
      setLoading(false)
    }, 3000) // 3 second max wait

    // Get initial session - don't block on profile fetch
    supabase.auth.getSession().then(({ data: { session } }) => {
      clearTimeout(safetyTimeout)
      setSession(session)
      setUser(session?.user ?? null)
      // Set loading false immediately - don't wait for profile
      setLoading(false)
      
      // Fetch profile in background (non-blocking)
      if (session?.user) {
        fetchProfile(session.user.id).then((profile) => {
          setProfile(profile)
          // Set player name for leaderboard (use full name)
          if (profile?.full_name) {
            setPlayerName(profile.full_name)
          }
        })
      }
    }).catch((err) => {
      console.error('[Auth] Failed to get session:', err)
      clearTimeout(safetyTimeout)
      setLoading(false)
    })

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        setSession(session)
        setUser(session?.user ?? null)
        // Set loading false immediately
        setLoading(false)
        
        if (session?.user) {
          // Fetch profile in background
          const profile = await fetchProfile(session.user.id)
          setProfile(profile)
          // Set player name for leaderboard (use full name)
          if (profile?.full_name) {
            setPlayerName(profile.full_name)
          }
        } else {
          setProfile(null)
        }
      }
    )

    return () => {
      clearTimeout(safetyTimeout)
      subscription.unsubscribe()
    }
  }, [])

  const signUp = async (email: string, password: string, fullName: string, collegeRollNumber: string) => {
    try {
      // Sign up the user
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            college_roll_number: collegeRollNumber,
          },
        },
      })

      if (error) throw error

      // Create profile in profiles table
      if (data.user) {
        const { error: profileError } = await supabase
          .from("profiles")
          .insert([
            {
              id: data.user.id,
              full_name: fullName,
              email: email,
              college_roll_number: collegeRollNumber,
            },
          ])

        if (profileError) {
          console.error("Error creating profile:", profileError)
          // Don't throw - user is created, profile can be fixed later
        }
      }

      return { error: null }
    } catch (error) {
      return { error: error as Error }
    }
  }

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })
      if (error) throw error
      return { error: null }
    } catch (error) {
      return { error: error as Error }
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
    setSession(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        loading,
        signUp,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
