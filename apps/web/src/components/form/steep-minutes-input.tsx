import { Field, FieldContent, FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { fromSeconds, toSeconds } from '@/lib/duration'
import { FormLabel } from './form-label'
import { useFieldError } from './use-field-error'
import { useFieldRequired } from './use-field-required'

// Hours + minutes boxes for Cold Brew. The column is still whole minutes
// (no migration); this input converts at the edge: minutes × 60 into
// fromSeconds / toSeconds, then back to minutes for the form. Placeholders
// name the timeframe: one visible label covers both boxes.
export function SteepMinutesInput({
  value,
  onChange,
  onBlur,
}: {
  value: number | string | null
  onChange: (minutes: number | null) => void
  onBlur: () => void
}) {
  const { hours, minutes } = fromSeconds(
    value === null || value === '' ? null : Number(value) * 60,
  )
  const setSteep = (h: string, m: string) => {
    const seconds = toSeconds(h, m, '')
    onChange(seconds == null ? null : seconds / 60)
  }
  const required = useFieldRequired()
  const error = useFieldError()

  return (
    <Field data-invalid={error.shown || undefined}>
      <FormLabel htmlFor="steepTimeHours" required={required}>
        Steep Time
      </FormLabel>
      <FieldContent>
        <div className="flex gap-2">
          <Input
            id="steepTimeHours"
            aria-label="Steep Time (hours)"
            type="number"
            inputMode="numeric"
            placeholder="hours"
            value={hours}
            onBlur={onBlur}
            onChange={(e) => setSteep(e.target.value, minutes)}
            aria-invalid={error.invalid || undefined}
            aria-describedby={error.describedBy}
            aria-required={required || undefined}
          />
          <Input
            aria-label="Steep Time (minutes)"
            type="number"
            inputMode="numeric"
            placeholder="minutes"
            value={minutes}
            onBlur={onBlur}
            onChange={(e) => setSteep(hours, e.target.value)}
            aria-invalid={error.invalid || undefined}
            aria-describedby={error.describedBy}
            aria-required={required || undefined}
          />
        </div>
        {error.shown && (
          <FieldError id={error.errorId}>{error.messages.join(', ')}</FieldError>
        )}
      </FieldContent>
    </Field>
  )
}
