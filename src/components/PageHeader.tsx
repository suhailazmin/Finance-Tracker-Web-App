import type { ReactNode } from 'react'

export default function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    // past phone width the buttons stay beside the title, and a long description wraps instead
    <div className="flex flex-wrap items-end justify-between gap-3 sm:flex-nowrap">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
    </div>
  )
}
