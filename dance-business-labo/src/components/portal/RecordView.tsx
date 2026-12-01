'use client'

import { useEffect, useRef, type ReactNode } from 'react'

export default function RecordView({ studentId, id, revision, readAt, children }: {
  studentId: string
  id: string
  revision: string | null
  readAt: string | null
  children: ReactNode
}) {
  const element = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!revision || readAt || !element.current) return
    let pending = false
    let completed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let visible = false
    async function markRead() {
      if (pending || completed || !visible || document.visibilityState !== 'visible') return
      pending = true
      try {
        const response = await fetch('/api/portal/records/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId, id, revision }),
        })
        completed = response.ok
      } catch {
        // Retry on the next visible interval after a network interruption.
      } finally {
        pending = false
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      clearTimeout(timer)
      if (visible) timer = setTimeout(() => void markRead(), 1000)
    })
    observer.observe(element.current)
    const retry = setInterval(() => void markRead(), 15000)
    return () => { observer.disconnect(); clearTimeout(timer); clearInterval(retry) }
  }, [studentId, id, revision, readAt])

  return <div ref={element} className="bg-white rounded-xl shadow-sm p-5">{children}</div>
}
