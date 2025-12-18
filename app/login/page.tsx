"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Eye, EyeOff, LogIn, UserPlus, Loader2, GraduationCap } from "lucide-react"

export default function LoginPage() {
  const router = useRouter()
  const { signIn, signUp } = useAuth()
  
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fullName, setFullName] = useState("")
  const [collegeRollNumber, setCollegeRollNumber] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Validate college roll number format: KCE081B__ 001
  // Validate college roll number format: KCE081BCT039 or KCE081BCO 001
  const validateRollNumber = (roll: string): boolean => {
    // Format: KCE + 3 digits + B + 2-3 chars + optional space + 2-3 digits
    // Examples: KCE081BCT039, KCE081BCO 001, KCE081BCS001
    const pattern = /^KCE\d{3}B[A-Z]{2,3}\s?\d{2,3}$/i
    return pattern.test(roll)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    setLoading(true)

    try {
      if (isLogin) {
        // Login
        const { error } = await signIn(email, password)
        if (error) {
          setError(error.message)
        } else {
          router.push("/")
        }
      } else {
        // Sign up
        if (!validateRollNumber(collegeRollNumber)) {
          setError("Invalid roll number format. Example: KCE081BCT039")
          setLoading(false)
          return
        }

        if (fullName.trim().length < 2) {
          setError("Please enter your full name")
          setLoading(false)
          return
        }

        const { error } = await signUp(email, password, fullName.trim(), collegeRollNumber)
        if (error) {
          setError(error.message)
        } else {
          setSuccess("Account created! Please check your email to verify your account.")
          setIsLogin(true)
        }
      }
    } catch (err) {
      setError("An unexpected error occurred")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-pink-50 to-white flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-6 shadow-2xl border-0 bg-white">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-gradient-to-br from-pink-500 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg">
              <GraduationCap className="w-8 h-8 text-white" />
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-pink-600 to-orange-500 bg-clip-text text-transparent">
            SDG Tower
          </h1>
          <p className="text-gray-500 text-sm">
            {isLogin ? "Sign in to continue playing" : "Create your account to start playing"}
          </p>
        </div>

        {/* Error/Success Messages */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
            {success}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Email */}
          <div className="space-y-2">
            <Label htmlFor="email" className="text-gray-700 font-medium">
              Email Address
            </Label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com"
              required
              className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent transition-all"
            />
          </div>

          {/* Full Name - Only for Sign Up */}
          {!isLogin && (
            <div className="space-y-2">
              <Label htmlFor="fullName" className="text-gray-700 font-medium">
                Full Name
              </Label>
              <input
                id="fullName"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="John Doe"
                required
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent transition-all"
              />
            </div>
          )}

          {/* College Roll Number - Only for Sign Up */}
          {!isLogin && (
            <div className="space-y-2">
              <Label htmlFor="rollNumber" className="text-gray-700 font-medium">
                College Roll Number
              </Label>
              <input
                id="rollNumber"
                type="text"
                value={collegeRollNumber}
                onChange={(e) => setCollegeRollNumber(e.target.value.toUpperCase())}
                placeholder="KCE081BCT039"
                required
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent transition-all font-mono"
              />
              <p className="text-xs text-gray-400">e.g., KCE081BCT039 or KCE081BCO 001</p>
            </div>
          )}

          {/* Password */}
          <div className="space-y-2">
            <Label htmlFor="password" className="text-gray-700 font-medium">
              Password
            </Label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                className="w-full px-4 py-3 pr-12 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-transparent transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
            {!isLogin && (
              <p className="text-xs text-gray-400">Minimum 6 characters</p>
            )}
          </div>

          {/* Submit Button */}
          <Button
            type="submit"
            disabled={loading}
            className="w-full py-6 bg-gradient-to-r from-pink-500 to-orange-500 hover:from-pink-600 hover:to-orange-600 text-white font-bold text-lg rounded-xl shadow-lg shadow-pink-500/30 transition-all"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isLogin ? (
              <>
                <LogIn className="w-5 h-5 mr-2" />
                Sign In
              </>
            ) : (
              <>
                <UserPlus className="w-5 h-5 mr-2" />
                Create Account
              </>
            )}
          </Button>
        </form>

        {/* Toggle Login/Signup */}
        <div className="text-center">
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin)
              setError(null)
              setSuccess(null)
            }}
            className="text-sm text-gray-500 hover:text-pink-600 transition-colors"
          >
            {isLogin ? (
              <>Don&apos;t have an account? <span className="font-semibold text-pink-600">Sign up</span></>
            ) : (
              <>Already have an account? <span className="font-semibold text-pink-600">Sign in</span></>
            )}
          </button>
        </div>

        {/* College Branding */}
        <div className="pt-4 border-t border-gray-100">
          <p className="text-xs text-center text-gray-400">
            Powered by <span className="font-semibold text-pink-500">Khwopa College of Engineering</span>
          </p>
        </div>
      </Card>
    </div>
  )
}
