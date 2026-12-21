import { ANSWER_TARGET_DISCLAIMER } from '@safar/shared'
import { cn } from '@/lib/utils'

export function TargetDisclaimer({ className }: { className?: string }) {
  return (
    <p className={cn('rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground', className)}>
      {ANSWER_TARGET_DISCLAIMER}
    </p>
  )
}
