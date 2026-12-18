import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthCard, PasswordField } from '../components/layout/AuthCard'
import API_BASE_URL from '../services/api'

type Step = 'email' | 'otp' | 'password'

interface ApiResponse {
  success?: boolean
  message?: string
  resetToken?: string
}

async function parseJsonSafe(response: Response): Promise<ApiResponse> {
  try {
    return (await response.json()) as ApiResponse
  } catch {
    return {}
  }
}

export function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const navigate = useNavigate()

  async function requestOtp(targetEmail: string, isResend = false) {
    const normalizedEmail = targetEmail.trim()
    setError('')
    setStatusMessage('')
    setLoading(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/forgot-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: normalizedEmail }),
        },
      )

      const result = await parseJsonSafe(response)

      if (!response.ok) {
        throw new Error(result.message || 'Unable to send OTP.')
      }

      setEmail(normalizedEmail)
      setOtp('')
      setStep('otp')
      if (isResend) {
        setStatusMessage('A new 6-digit OTP has been sent if the account exists.')
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function handleRequestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await requestOtp(email, false)
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setStatusMessage('')

    if (!/^\d{6}$/.test(otp)) {
      setError('Please enter a valid 6-digit OTP.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/verify-reset-otp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), otp }),
        },
      )

      const result = await parseJsonSafe(response)

      if (!response.ok) {
        throw new Error(result.message || 'OTP verification failed.')
      }

      if (!result.resetToken) {
        throw new Error('Reset token was not returned by the server.')
      }

      setResetToken(result.resetToken)
      setStep('password')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setStatusMessage('')

    const data = new FormData(event.currentTarget)
    const newPassword = String(data.get('newPassword') ?? '')
    const confirmPassword = String(data.get('confirmPassword') ?? '')

    if (newPassword.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/reset-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            resetToken,
            newPassword,
          }),
        },
      )

      const result = await parseJsonSafe(response)

      if (!response.ok) {
        throw new Error(result.message || 'Password reset failed.')
      }

      navigate('/login', {
        state: {
          message: 'Password reset successfully. Please sign in.',
        },
      })
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard
      title="Forgot Password"
      subtitle="Recover access to your CoinPilot account"
    >
      {step === 'email' && (
        <form key="email-form" className="cp-auth-form" onSubmit={handleRequestOtp}>
          <label className="cp-auth-field">
            <span>Email Address</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="Enter your registered email"
              required
            />
          </label>

          {error && <p className="cp-auth-error" role="alert">{error}</p>}

          <button className="cp-auth-submit" type="submit" disabled={loading}>
            {loading ? 'Sending OTP...' : 'Send OTP'}
          </button>
        </form>
      )}

      {step === 'otp' && (
        <form key="otp-form" className="cp-auth-form" onSubmit={handleVerifyOtp}>
          <p>Enter the 6-digit OTP sent to {email}.</p>

          <label className="cp-auth-field">
            <span>Verification Code</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={otp}
              onChange={(event) =>
                setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="Enter 6-digit OTP"
              required
            />
          </label>

          {statusMessage && <p role="status">{statusMessage}</p>}
          {error && <p className="cp-auth-error" role="alert">{error}</p>}

          <button className="cp-auth-submit" type="submit" disabled={loading}>
            {loading ? 'Verifying...' : 'Verify OTP'}
          </button>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <button
              type="button"
              className="cp-auth-link"
              disabled={loading}
              onClick={() => void requestOtp(email, true)}
            >
              Resend OTP
            </button>

            <button
              type="button"
              className="cp-auth-link"
              disabled={loading}
              onClick={() => {
                setStep('email')
                setOtp('')
                setError('')
                setStatusMessage('')
              }}
            >
              Change email
            </button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form key="password-form" className="cp-auth-form" onSubmit={handleResetPassword}>
          <PasswordField
            label="New Password"
            name="newPassword"
            autoComplete="new-password"
            placeholder="Enter new password"
            minLength={8}
          />

          <PasswordField
            label="Confirm New Password"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Confirm new password"
            minLength={8}
          />

          {error && <p className="cp-auth-error" role="alert">{error}</p>}

          <button className="cp-auth-submit" type="submit" disabled={loading}>
            {loading ? 'Updating Password...' : 'Reset Password'}
          </button>
        </form>
      )}

      <p className="cp-auth-footer">
        Remember your password? <Link to="/login">Back to login</Link>
      </p>
    </AuthCard>
  )
}
