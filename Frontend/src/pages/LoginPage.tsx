
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { GoogleLogin } from '@react-oauth/google'
import { AuthCard, PasswordField } from '../components/layout/AuthCard'
import API_BASE_URL from '../services/api'
import { resetLiveMarketSocket } from '../services/liveMarket'

interface LoginResponse {
  success: boolean
  message: string
  token?: string
  user?: {
    id: string
    fullName: string
    email: string
    role: 'user' | 'admin'
  }
}

const TERMS_REQUIRED_ERROR =
  'Please agree to the CoinPilot Terms of Service to continue.'

export function LoginPage() {
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  const successMessage = location.state?.message as string | undefined

  // Email and Password Login
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!acceptedTerms) {
      setError(TERMS_REQUIRED_ERROR)
      return
    }

    const data = new FormData(event.currentTarget)

    const email = String(data.get('email') ?? '')
    const password = String(data.get('password') ?? '')

    setError('')
    setLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      })

      const result: LoginResponse = await response.json()

      if (!response.ok) {
        throw new Error(result.message || 'Login failed.')
      }

      if (!result.token || !result.user) {
        throw new Error('Invalid login response from server.')
      }

      localStorage.setItem('token', result.token)
      localStorage.setItem('user', JSON.stringify(result.user))
      resetLiveMarketSocket()

      navigate('/')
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

  async function handleGoogleSuccess(credential: string | undefined) {
    if (!acceptedTerms) {
      setError(TERMS_REQUIRED_ERROR)
      return
    }

    if (!credential) {
      setError('Google did not return an ID token.')
      return
    }

    setError('')
    setLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/google`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ credential }),
      })

      const result: LoginResponse = await response.json()

      if (!response.ok) {
        throw new Error(result.message || 'Google login failed.')
      }

      if (!result.token || !result.user) {
        throw new Error('Invalid login response from server.')
      }

      localStorage.setItem('token', result.token)
      localStorage.setItem('user', JSON.stringify(result.user))
      resetLiveMarketSocket()

      navigate('/')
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
      title="Sign in to CoinPilot"
      subtitle="Crypto Market Intelligence & Portfolio Tracker"
      poster={{
        heading: 'Welcome Back!',
        tagline: 'Track • Analyze • Trade',
      }}
    >
      <form className="cp-auth-form" onSubmit={handleSubmit}>
        {successMessage && (
          <p role="status">{successMessage}</p>
        )}

        <label className="cp-auth-field">
          <span>Email Address</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="alex.rivera@coinpilot.io"
            required
          />
        </label>

        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
        />

        <div className="cp-auth-row">
          <Link to="/forgot-password" className="cp-auth-link">
            Forgot password?
          </Link>
        </div>

        {error && (
          <p className="cp-auth-error" role="alert">
            {error}
          </p>
        )}

        <label className="cp-auth-check cp-auth-terms">
          <input
            type="checkbox"
            name="terms"
            checked={acceptedTerms}
            onChange={(e) => {
              const checked = e.target.checked
              setAcceptedTerms(checked)
              if (checked && error === TERMS_REQUIRED_ERROR) {
                setError('')
              }
            }}
            required
          />
          <span>I agree to the CoinPilot Terms of Service</span>
        </label>

        <button
          type="submit"
          className="cp-auth-submit"
          disabled={loading}
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>

        <div className="cp-auth-or" role="separator">
          OR
        </div>

        <div className="google-signin-button">
          <GoogleLogin
            onSuccess={(credentialResponse) => {
              handleGoogleSuccess(credentialResponse.credential)
            }}
            onError={() => {
              setError('Google login failed. Please try again.')
            }}
          />
        </div>
      </form>

      <p className="cp-auth-footer">
        Don&apos;t have an account?{' '}
        <Link to="/register">Create an account</Link>
      </p>
    </AuthCard>
  )
}
