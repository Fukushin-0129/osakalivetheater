'use client'

import type { ReactNode } from 'react'

export default function TicketDetailsLink({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <a href="#my-tickets" className={className} onClick={() => {
      const details = document.getElementById('my-tickets')
      if (details instanceof HTMLDetailsElement) details.open = true
    }}>
      {children}
    </a>
  )
}
