import { useState, type ReactNode } from 'react'
import btcAuthPoster from '../../assets/btc-auth-poster.jpg'

type AuthPosterConfig = {
  heading: string
  tagline?: string
  imageAlt?: string
}

type AuthCardProps = {
  title: string
  subtitle: string
  poster?: AuthPosterConfig
  children: ReactNode
}

export function AuthCard({ title, subtitle, poster, children }: AuthCardProps) {
  const card = (
    <section className="cp-auth-card">
      <div className="cp-auth-mark" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8" stroke="white" strokeWidth="1.7" />
          <path d="M14.9 9.1 13.15 13.15 9.1 14.9 10.85 10.85 14.9 9.1Z" fill="white" />
        </svg>
      </div>
      <h1>{title}</h1>
      <p className="cp-auth-sub">{subtitle}</p>
      {children}
    </section>
  )

  if (!poster) {
    return card
  }

  return (
    <div className="cp-auth-shell">
      <aside
        className="cp-auth-poster"
        aria-label={poster.imageAlt ?? 'CoinPilot Bitcoin cryptocurrency poster'}
      >
        <img
          className="cp-auth-poster-img"
          src={btcAuthPoster}
          alt={
            poster.imageAlt ??
            '3D gold Bitcoin coin with glowing orbital ring and market candlestick chart'
          }
        />
        <div className="cp-auth-poster-scrim" aria-hidden="true" />
        <div className="cp-auth-poster-content">
          <div className="cp-auth-poster-brand">
            <svg
              className="cp-auth-poster-icon"
              width="38"
              height="38"
              viewBox="0 0 40 40"
              fill="none"
              aria-hidden="true"
            >
              <rect x="6" y="25" width="5" height="9" rx="1.5" fill="#2fbeea" />
              <rect x="14" y="20" width="5" height="14" rx="1.5" fill="#3ee0a4" />
              <rect x="22" y="16" width="5" height="18" rx="1.5" fill="#2fbeea" />
              <rect x="30" y="11" width="5" height="23" rx="1.5" fill="#4fd0ff" />
              <path
                d="M6.5 18.5 15.5 11.5 22 14.5 33.5 5.5"
                stroke="#4fd0ff"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M27.5 5.5H33.5V11.5"
                stroke="#4fd0ff"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="cp-auth-poster-wordmark">
              Coin<span>Pilot</span>
            </span>
          </div>
          <p className="cp-auth-poster-heading">{poster.heading}</p>
          <p className="cp-auth-poster-tagline">
            {poster.tagline ?? 'Track • Analyze • Trade'}
          </p>
        </div>
      </aside>
      {card}
    </div>
  )
}

type PasswordFieldProps = {
  label: string
  name: string
  placeholder: string
  autoComplete: string
  minLength?: number
}

export function PasswordField({
  label,
  name,
  placeholder,
  autoComplete,
  minLength,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    <label className="cp-auth-field">
      <span>{label}</span>
      <span className="cp-auth-input-wrap">
        <input
          type={visible ? 'text' : 'password'}
          name={name}
          autoComplete={autoComplete}
          placeholder={placeholder}
          minLength={minLength}
          required
        />
        <button
          type="button"
          className="cp-auth-eye"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </span>
    </label>
  )
}

export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.167 6.656 3.58 9 3.58z"
      />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2.2 12S5.8 6.2 12 6.2 21.8 12 21.8 12 18.2 17.8 12 17.8 2.2 12 2.2 12Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.4" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 3.8 20.2 21"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M9.3 9.5A3.2 3.2 0 0 0 14.6 15"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M6.1 6.7C4.2 8 2.7 10 2.2 12c0 0 3.6 5.8 9.8 5.8 1.5 0 2.9-.3 4.1-.9M10.2 6.3A10 10 0 0 1 12 6.2c6.2 0 9.8 5.8 9.8 5.8a16 16 0 0 1-3.1 3.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
