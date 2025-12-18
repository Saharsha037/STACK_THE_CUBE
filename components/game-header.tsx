"use client"
import Image from "next/image"

export function GameHeader() {
  return (
    <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-40">
      <div className="container mx-auto px-3 sm:px-6 py-2 sm:py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl overflow-hidden">
              <Image 
                src="/stack_logo.png" 
                alt="SDG Tower Logo" 
                width={48} 
                height={48}
                className="w-full h-full object-contain"
              />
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
