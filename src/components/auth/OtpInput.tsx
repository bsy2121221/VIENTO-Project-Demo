import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/format'

/** Six single-digit boxes. Supports typing, backspace, arrow keys and pasting the whole code (and SMS autofill). */
export function OtpInput({
  value,
  onChange,
  onComplete,
  disabled,
  invalid,
  idPrefix = 'otp',
}: {
  value: string
  onChange: (v: string) => void
  onComplete?: (v: string) => void
  disabled?: boolean
  invalid?: boolean
  idPrefix?: string
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([])
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '')

  useEffect(() => {
    refs.current[0]?.focus()
  }, [])

  const setAt = (index: number, digit: string) => {
    const next = (value.slice(0, index) + digit + value.slice(index + 1)).replace(/\D/g, '').slice(0, 6)
    onChange(next)
    if (next.length === 6) onComplete?.(next)
  }

  const onInput = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '')
    if (!clean) return
    if (clean.length > 1) {
      // Paste or SMS autofill of the whole code.
      const next = clean.slice(0, 6)
      onChange(next)
      refs.current[Math.min(next.length, 5)]?.focus()
      if (next.length === 6) onComplete?.(next)
      return
    }
    setAt(index, clean)
    refs.current[index + 1]?.focus()
  }

  const onKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault()
      if (digits[index]) onChange(value.slice(0, index) + value.slice(index + 1))
      else if (index > 0) {
        onChange(value.slice(0, index - 1) + value.slice(index))
        refs.current[index - 1]?.focus()
      }
    } else if (e.key === 'ArrowLeft') refs.current[index - 1]?.focus()
    else if (e.key === 'ArrowRight') refs.current[index + 1]?.focus()
  }

  return (
    <div className="flex justify-between gap-2" role="group" aria-label="One-time password">
      {digits.map((d, i) => (
        <input
          key={i}
          id={i === 0 ? idPrefix : undefined}
          ref={(el) => {
            refs.current[i] = el
          }}
          value={d}
          onChange={(e) => onInput(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={i === 0 ? 6 : 1}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          className={cn('input h-12 w-11 px-0 text-center text-lg font-bold sm:h-14 sm:w-12', invalid && 'border-red-400')}
        />
      ))}
    </div>
  )
}

/** Seconds left, counting down from `seconds` each time `resetKey` changes. */
export function useCountdown(seconds: number, resetKey: unknown) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    setLeft(seconds)
    if (seconds <= 0) return
    const id = window.setInterval(() => setLeft((l) => (l <= 1 ? 0 : l - 1)), 1000)
    return () => window.clearInterval(id)
  }, [seconds, resetKey])
  return left
}
