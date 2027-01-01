import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { ComponentProps } from 'react'

export function PageCard({ className, ...props }: ComponentProps<'div'>) {
  return (
    <Card
      className={cn(
        'flex w-full flex-col gap-4 bg-white p-6 @max-3xs:border-0 @max-3xs:bg-transparent @max-3xs:p-0 @max-3xs:shadow-none',
        className,
      )}
      {...props}
    />
  )
}
