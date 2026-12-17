'use client'

import { env } from '@my-car-tracker/env/web'
import { useEffect, useImperativeHandle, useRef } from 'react'

const SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

/** Sem a site key (dev) o captcha não aparece e o servidor também não exige o token. */
export const CAPTCHA_SITE_KEY = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''

export const isCaptchaEnabled = CAPTCHA_SITE_KEY.length > 0

/** Header que o plugin `captcha` do Better Auth lê para validar o token. */
export function captchaHeaders(token: string | null) {
  return token ? { 'x-captcha-response': token } : undefined
}

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string
      language?: string
      size?: 'normal' | 'flexible' | 'compact'
      callback: (token: string) => void
      'expired-callback': () => void
      'error-callback': () => void
    }
  ) => string
  reset: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)

  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')

    script.src = SCRIPT_URL
    script.async = true
    script.onload = () =>
      window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error('Turnstile indisponível'))
    script.onerror = () => {
      scriptPromise = null
      reject(new Error('Falha ao carregar o captcha'))
    }

    document.head.appendChild(script)
  })

  return scriptPromise
}

export interface CaptchaHandle {
  reset: () => void
}

interface CaptchaProps {
  ref?: React.Ref<CaptchaHandle>
  /** Token válido, ou null quando expira ou falha */
  onChange: (token: string | null) => void
}

export function Captcha({ ref, onChange }: CaptchaProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)
  const onChangeRef = useRef(onChange)

  onChangeRef.current = onChange

  useImperativeHandle(ref, () => ({
    reset: () => {
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current)
      }

      onChangeRef.current(null)
    }
  }))

  useEffect(() => {
    if (!isCaptchaEnabled) return

    let cancelled = false

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return

        widgetIdRef.current = turnstile.render(containerRef.current, {
          sitekey: CAPTCHA_SITE_KEY,
          language: 'pt-br',
          size: 'flexible',
          callback: (token) => onChangeRef.current(token),
          'expired-callback': () => onChangeRef.current(null),
          'error-callback': () => onChangeRef.current(null)
        })
      })
      .catch(() => onChangeRef.current(null))

    return () => {
      cancelled = true

      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current)
      }

      widgetIdRef.current = null
    }
  }, [])

  if (!isCaptchaEnabled) return null

  return (
    <div
      data-slot="captcha"
      ref={containerRef}
      className="min-h-[65px] w-full"
    />
  )
}
