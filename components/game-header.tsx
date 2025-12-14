"use client"
import { Target } from "lucide-react"

export function GameHeader() {
  return (
    <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-40">
      <div className="container mx-auto px-3 sm:px-6 py-2 sm:py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-primary flex items-center justify-center">
              <Target className="w-4 h-4 sm:w-6 sm:h-6 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-lg sm:text-2xl font-bold">SDG Tower</h1>
              <p className="text-xs sm:text-sm text-muted-foreground hidden sm:block">Build balance, learn sustainability</p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <div className="text-center">
              <div className="font-bold text-2xl text-foreground">17</div>
              <div className="text-xs">Goals</div>
            </div>
            <div className="text-center">
              <div className="font-bold text-2xl text-foreground">6</div>
              <div className="text-xs">Stages</div>
            </div>
            <div className="text-center">
              <div className="font-bold text-2xl text-foreground">∞</div>
              <div className="text-xs">Learning</div>
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
