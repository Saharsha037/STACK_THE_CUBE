"use client"

import { Card } from "@/components/ui/card"
import { MousePointer2, Hand, Layers, AlertTriangle } from "lucide-react"

export function GameControls() {
  return (
    <Card className="p-6">
      <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
        <Hand className="w-5 h-5 text-primary" />
        How to Play
      </h2>
      <div className="space-y-4">
        <div className="flex items-start gap-4">
          <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold flex-shrink-0">
            1
          </div>
          <div>
            <div className="font-semibold mb-1 flex items-center gap-2">
              <MousePointer2 className="w-4 h-4" />
              Position the Cube
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Move your mouse across the canvas to choose where you want to drop the cube
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4">
          <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold flex-shrink-0">
            2
          </div>
          <div>
            <div className="font-semibold mb-1 flex items-center gap-2">
              <Hand className="w-4 h-4" />
              Drop the Cube
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Click once to lock position, then click again to release and watch it fall
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4">
          <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold flex-shrink-0">
            3
          </div>
          <div>
            <div className="font-semibold mb-1 flex items-center gap-2">
              <Layers className="w-4 h-4" />
              Build Your Tower
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Stack all 17 SDG cubes carefully to build a stable tower without toppling
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4">
          <div className="w-8 h-8 rounded-full bg-accent text-accent-foreground flex items-center justify-center font-bold flex-shrink-0">
            !
          </div>
          <div>
            <div className="font-semibold mb-1 flex items-center gap-2 text-accent">
              <AlertTriangle className="w-4 h-4" />
              Watch the Physics
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Gravity and wind change after every 3 cubes! Check the environment indicators above
            </p>
          </div>
        </div>
      </div>
      
      {/* Developer Credit */}
      <div className="mt-6 pt-4 border-t border-gray-100">
        <p className="text-xs text-center text-gray-400 mb-1">
          Developed by - <span className="font-semibold text-pink-500">Tech Team</span>
        </p>
        <p className="text-[10px] text-center text-gray-400">
          Saharsha Shiwakoti, Sujal Shrestha, Sudin Hada, Sumeet Karki, Rohan Singh, Dipesh Singh
        </p>
      </div>
    </Card>
  )
}
