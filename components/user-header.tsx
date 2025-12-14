"use client"

import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { LogOut, User } from "lucide-react"

export function UserHeader() {
  const { profile, signOut } = useAuth()

  if (!profile) return null

  return (
    <div className="w-full flex justify-end p-2 sm:p-4">
      <div className="flex items-center gap-2 bg-white/90 backdrop-blur-sm px-3 py-2 rounded-xl shadow-lg border border-pink-100">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-gradient-to-br from-pink-500 to-orange-500 rounded-full flex items-center justify-center">
            <User className="w-4 h-4 text-white" />
          </div>
          <div className="hidden sm:block">
            <p className="text-xs font-bold text-gray-800 truncate max-w-[120px]">
              {profile.full_name || 'Player'}
            </p>
            <p className="text-[10px] text-gray-500 truncate max-w-[120px]">
              {profile.college_roll_number}
            </p>
          </div>
        </div>
        <Button
          onClick={signOut}
          variant="ghost"
          size="sm"
          className="text-gray-500 hover:text-red-500 hover:bg-red-50 p-2"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" />
        </Button>
      </div>
    </div>
  )
}
