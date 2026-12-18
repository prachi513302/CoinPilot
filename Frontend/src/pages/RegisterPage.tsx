
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthCard, PasswordField } from '../components/layout/AuthCard'
import API_BASE_URL from '../services/api'

interface RegisterResponse {
  success: boolean
  message: string
}

export function RegisterPage() {
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [email,setEmail] = useState('')

  const navigate = useNavigate()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const data = new FormData(event.currentTarget)

    const fullName = String(data.get('fullName') ?? '')
    const email = String(data.get('email') ?? '')
    const password = String(data.get('password') ?? '')
    const confirm = String(data.get('confirmPassword') ?? '')

    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }

    setError('')
    setLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fullName,
          email,
          password,
        }),
      })

      const result: RegisterResponse = await response.json()

      if (!response.ok) {
        throw new Error(result.message || 'Registration failed.')
      }

      navigate('/login', {
        state: { message: 'Registration successful! Please log in.' },
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard
      title="Create CoinPilot Account"
      subtitle="Start tracking crypto markets and personal portfolios"
      poster={{
        heading: 'Join CoinPilot!',
        tagline: 'Track • Analyze • Trade',
      }}
    >
      <form className="cp-auth-form" onSubmit={handleSubmit}>
        <label className="cp-auth-field">
          <span>Full Name</span>
          <input
            type="text"
            name="fullName"
            autoComplete="name"
            placeholder="Alex Rivera"
            required
          />
        </label>

        <label className="cp-auth-field">
          <span>Email Address</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value.toLowerCase())}
            placeholder="Enter your email"
            required
          />
        </label>

        <PasswordField
          label="Password"
          name="password"
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
          minLength={8}
        />

        <PasswordField
          label="Confirm Password"
          name="confirmPassword"
          autoComplete="new-password"
          placeholder="Re-enter password"
          minLength={8}
        />

        {error && (
          <p className="cp-auth-error" role="alert">
            {error}
          </p>
        )}

        <label className="cp-auth-check cp-auth-terms">
          <input type="checkbox" name="terms" required />
          {/* <span className="cp-auth-box" aria-hidden="true" /> */}
          <span>I agree to the CoinPilot Terms of Service</span>
        </label>

        <button
          type="submit"
          className="cp-auth-submit"
          disabled={loading}
        >
          {loading ? 'Creating Account...' : 'Create Account'}
        </button>
      </form>

      <p className="cp-auth-footer">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </AuthCard>
  )
}
