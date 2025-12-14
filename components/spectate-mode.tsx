"use client"

import type React from "react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useEffect, useRef, useState } from "react"
import type { Cube } from "@/lib/game-types"
import { SDG_DATA } from "@/lib/sdg-data"
import { RotateCcw, ZoomIn, ZoomOut, Play, Pause, Trophy } from "lucide-react"
import { GROUND_Y } from "@/lib/game-types"

interface SpectateModeProps {
  cubes: Cube[]
  onBack: () => void
}

export function SpectateMode({ cubes, onBack }: SpectateModeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number>(0)
  const [rotation, setRotation] = useState({ x: -0.3, y: 0 })
  const [zoom, setZoom] = useState(1.2)
  const [autoRotate, setAutoRotate] = useState(true)
  const isDraggingRef = useRef(false)
  const lastMouseRef = useRef({ x: 0, y: 0 })

  type Cube3D = {
    x: number
    y: number
    z: number
    width: number
    height: number
    depth: number
    sdgId: number
    rotation: number
  }

  // Convert 2D game coordinates to 3D spectate coordinates
  const convertTo3D = (cube: Cube): Cube3D => {
    return {
      x: cube.x - 400, // Center around origin
      y: -(GROUND_Y - cube.y - cube.height), // Flip Y and adjust
      z: 0,
      width: cube.width,
      height: cube.height,
      depth: cube.width,
      sdgId: cube.sdgId,
      rotation: cube.rotation,
    }
  }

  const cubes3D = cubes.map(convertTo3D)

  // 3D projection
  const project = (x: number, y: number, z: number) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0, scale: 1 }

    const cosY = Math.cos(rotation.y)
    const sinY = Math.sin(rotation.y)
    const cosX = Math.cos(rotation.x)
    const sinX = Math.sin(rotation.x)

    // Rotate around Y axis
    const tempZ = z * cosY - x * sinY
    const tempX = z * sinY + x * cosY

    // Rotate around X axis
    const rotY = y * cosX - tempZ * sinX
    const rotZ = y * sinX + tempZ * cosX

    // Apply zoom and perspective
    const scale = (800 * zoom) / (800 + rotZ)
    const projX = canvas.width / 2 + tempX * scale
    const projY = canvas.height / 2 - rotY * scale

    return { x: projX, y: projY, scale }
  }

  const drawCube3D = (ctx: CanvasRenderingContext2D, cube: Cube3D) => {
    const sdg = SDG_DATA[cube.sdgId - 1]

    // Define cube vertices - using cube size for all dimensions
    const hw = cube.width / 2
    const hh = cube.height / 2
    const hd = cube.width / 2 // Use width for depth to make square 3D cubes

    const vertices = [
      { x: cube.x - hw, y: cube.y - hh, z: -hd },
      { x: cube.x + hw, y: cube.y - hh, z: -hd },
      { x: cube.x + hw, y: cube.y + hh, z: -hd },
      { x: cube.x - hw, y: cube.y + hh, z: -hd },
      { x: cube.x - hw, y: cube.y - hh, z: hd },
      { x: cube.x + hw, y: cube.y - hh, z: hd },
      { x: cube.x + hw, y: cube.y + hh, z: hd },
      { x: cube.x - hw, y: cube.y + hh, z: hd },
    ]

    const projected = vertices.map((v) => project(v.x, v.y, v.z))

    // Define faces
    const faces = [
      { vertices: [0, 1, 2, 3], color: sdg.color, brightness: 0.9 }, // Front
      { vertices: [4, 5, 6, 7], color: sdg.color, brightness: 0.6 }, // Back
      { vertices: [0, 1, 5, 4], color: sdg.color, brightness: 1.0 }, // Top
      { vertices: [3, 2, 6, 7], color: sdg.color, brightness: 0.7 }, // Bottom
      { vertices: [0, 3, 7, 4], color: sdg.color, brightness: 0.75 }, // Left
      { vertices: [1, 2, 6, 5], color: sdg.color, brightness: 0.85 }, // Right
    ]

    // Draw faces with depth sorting
    faces.forEach((face) => {

      ctx.save()
      ctx.beginPath()
      face.vertices.forEach((i, idx) => {
        if (idx === 0) {
          ctx.moveTo(projected[i].x, projected[i].y)
        } else {
          ctx.lineTo(projected[i].x, projected[i].y)
        }
      })
      ctx.closePath()

      // Apply brightness
      const baseColor = face.color
      const r = Number.parseInt(baseColor.slice(1, 3), 16)
      const g = Number.parseInt(baseColor.slice(3, 5), 16)
      const b = Number.parseInt(baseColor.slice(5, 7), 16)

      ctx.fillStyle = `rgb(${r * face.brightness}, ${g * face.brightness}, ${b * face.brightness})`
      ctx.fill()

      ctx.strokeStyle = "rgba(255, 255, 255, 0.2)"
      ctx.lineWidth = 1
      ctx.stroke()

      // Draw SDG number on front face
      if (face.vertices[0] === 0 && face.vertices[1] === 1) {
        const centerX = (projected[0].x + projected[1].x + projected[2].x + projected[3].x) / 4
        const centerY = (projected[0].y + projected[1].y + projected[2].y + projected[3].y) / 4
        const avgScale = (projected[0].scale + projected[1].scale + projected[2].scale + projected[3].scale) / 4

        ctx.fillStyle = "#ffffff"
        ctx.font = `bold ${16 * avgScale}px Arial`
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText(cube.sdgId.toString(), centerX, centerY)
      }

      ctx.restore()
    })
  }

  const render = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!ctx || !canvas) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // Background
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height)
    gradient.addColorStop(0, "#e0e7ff")
    gradient.addColorStop(1, "#f5f5f8")
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Sort cubes by depth for proper rendering
    const sortedCubes = [...cubes3D].sort((a, b) => {
      const cosY = Math.cos(rotation.y)
      const sinY = Math.sin(rotation.y)
      const zA = a.z * cosY - a.x * sinY
      const zB = b.z * cosY - b.x * sinY
      return zA - zB
    })

    // Draw all cubes
    sortedCubes.forEach((cube) => drawCube3D(ctx, cube))

    // Auto-rotate
    if (autoRotate) {
      setRotation((prev) => ({ ...prev, y: prev.y + 0.005 }))
    }
  }

  useEffect(() => {
    const animate = () => {
      render()
      animationRef.current = requestAnimationFrame(animate)
    }
    animate()

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rotation, zoom, autoRotate, cubes3D])

  const handleMouseDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true
    lastMouseRef.current = { x: e.clientX, y: e.clientY }
    setAutoRotate(false)
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return

    const deltaX = e.clientX - lastMouseRef.current.x
    const deltaY = e.clientY - lastMouseRef.current.y

    setRotation((prev) => ({
      x: Math.max(-Math.PI / 2, Math.min(Math.PI / 2, prev.x + deltaY * 0.01)),
      y: prev.y + deltaX * 0.01,
    }))

    lastMouseRef.current = { x: e.clientX, y: e.clientY }
  }

  const handleMouseUp = () => {
    isDraggingRef.current = false
  }

  const towerHeight = cubes.length > 0 ? Math.max(...cubes.map((c) => GROUND_Y - c.y)) : 0
  const stability = cubes.every((c) => c.isSettled) ? "Stable" : "Unstable"

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-6 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center gap-3">
            <Trophy className="w-12 h-12 text-primary" />
            <h1 className="text-5xl font-bold">Game Complete!</h1>
          </div>
          <p className="text-xl text-muted-foreground">View your tower in 3D glory</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <Card className="p-4">
              <canvas
                ref={canvasRef}
                width={800}
                height={600}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                className="w-full rounded-lg cursor-grab active:cursor-grabbing border-2 border-border"
              />
            </Card>

            <Card className="p-4">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button variant="outline" onClick={() => setAutoRotate(!autoRotate)} className="gap-2">
                  {autoRotate ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {autoRotate ? "Pause" : "Auto Rotate"}
                </Button>

                <Button variant="outline" onClick={() => setZoom((z) => Math.min(3, z + 0.2))} className="gap-2">
                  <ZoomIn className="w-4 h-4" />
                  Zoom In
                </Button>

                <Button variant="outline" onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))} className="gap-2">
                  <ZoomOut className="w-4 h-4" />
                  Zoom Out
                </Button>

                <Button
                  variant="outline"
                  onClick={() => {
                    setRotation({ x: -0.3, y: 0 })
                    setZoom(1.2)
                  }}
                  className="gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset View
                </Button>
              </div>
            </Card>
          </div>

          <div className="space-y-4">
            <Card className="p-6">
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-primary" />
                Tower Stats
              </h3>
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Cubes Stacked</span>
                  <span className="font-bold text-lg">{cubes.length}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Tower Height</span>
                  <span className="font-bold text-lg">{Math.round(towerHeight)}px</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Stability</span>
                  <span className="font-bold text-lg text-primary">{stability}</span>
                </div>
              </div>
            </Card>

            <Card className="p-6">
              <h3 className="font-semibold mb-4">SDGs Represented</h3>
              <div className="grid grid-cols-6 gap-2">
                {SDG_DATA.map((sdg) => {
                  const isUsed = cubes.some((c) => c.sdgId === sdg.id)
                  return (
                    <div
                      key={sdg.id}
                      className="aspect-square rounded-lg flex items-center justify-center text-white font-bold text-sm transition-all"
                      style={{
                        backgroundColor: sdg.color,
                        opacity: isUsed ? 1 : 0.3,
                      }}
                    >
                      {sdg.id}
                    </div>
                  )
                })}
              </div>
            </Card>

            <Card className="p-6 bg-primary/5 border-primary/20">
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                You&apos;ve completed the SDG Tower challenge! Just like these cubes, the 17 Sustainable Development Goals
                build on each other to create a stable, sustainable future.
              </p>
              <Button onClick={onBack} className="w-full" size="lg">
                Play Again
              </Button>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
