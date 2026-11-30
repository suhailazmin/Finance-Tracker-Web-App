import { createElement } from 'react'
import { iconForName } from '../lib/categoryIcons'
import { cn } from '@/lib/utils'
import type { Category } from '../lib/types'

// Tinted rounded square with the category's icon, in the category's own colour
export default function CategoryIcon({ category, className }: { category?: Category; className?: string }) {
  const color = category?.color ?? '#7b8a82'
  return (
    <span
      className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', className)}
      style={{ backgroundColor: `color-mix(in srgb, ${color} 14%, var(--card))`, color }}
      aria-hidden="true"
    >
      {createElement(iconForName(category?.name), { className: 'size-[18px]' })}
    </span>
  )
}
