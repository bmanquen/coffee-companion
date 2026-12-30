import { FieldDescription } from '@/components/ui/field'

export function OverCapCount({
  value,
  cap,
}: {
  value: string | null
  cap?: number
}) {
  const length = value?.length ?? 0
  if (cap === undefined || length <= cap) return null
  return (
    <FieldDescription className="tabular-nums">
      {`${length.toLocaleString('en-US')} of ${cap.toLocaleString('en-US')} characters`}
    </FieldDescription>
  )
}
