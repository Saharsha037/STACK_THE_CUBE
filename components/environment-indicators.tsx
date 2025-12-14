"use client"

import { Card } from "@/components/ui/card"
import { Wind, Gauge } from "lucide-react"

interface EnvironmentIndicatorsProps {
  gravity: number
  wind: number
  stage: number
  maxStage: number
}

export function EnvironmentIndicators({ gravity, wind, stage, maxStage }: EnvironmentIndicatorsProps) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-2">
          <Gauge className="w-5 h-5 text-primary" />
          <div>
            <div className="text-xs text-muted-foreground">Gravity</div>
            <div className="text-sm font-semibold">{gravity.toFixed(1)}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Wind className="w-5 h-5 text-accent" />
          <div>
            <div className="text-xs text-muted-foreground">Wind</div>
            <div className="text-sm font-semibold flex items-center gap-1">
              {wind > 0 ? "→" : wind < 0 ? "←" : "−"}
              <span>{Math.abs(wind).toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-5 h-5 bg-primary rounded-full flex items-center justify-center text-white text-xs font-bold">
            {stage + 1}
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Stage</div>
            <div className="text-sm font-semibold">
              {stage + 1} / {maxStage}
            </div>
          </div>
        </div>
      </div>
    </Card>
  )
}
