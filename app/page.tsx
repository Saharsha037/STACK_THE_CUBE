"use client"

import { SDGGame } from "@/components/sdg-game"
import { ProtectedRoute } from "@/components/protected-route"
import { UserHeader } from "@/components/user-header"

export default function Home() {
  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gradient-to-br from-orange-50 via-pink-50 to-white">
        <UserHeader />
        <SDGGame />
      </main>
    </ProtectedRoute>
  )
}
