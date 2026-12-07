import { planLimitMessage } from './plan-limit'

export type MappedFormError =
  | { kind: 'field'; name: string; message: string }
  | { kind: 'form'; message: string }
  | { kind: 'plan-limit'; message: string }

export function trpcErrorCode(error: unknown): string | null {
  if (!(error instanceof Error) || !('data' in error)) return null
  const { data } = error
  return typeof data === 'object' &&
    data !== null &&
    'code' in data &&
    typeof data.code === 'string'
    ? data.code
    : null
}

function trpcErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'Something went wrong. Try again.'
}

export function mapMutationError(
  error: unknown,
  fieldByCode: Partial<Record<string, string>> = {},
): MappedFormError | null {
  if (error == null) return null
  const limit = planLimitMessage(error)
  if (limit) return { kind: 'plan-limit', message: limit }

  const message = trpcErrorMessage(error)
  const code = trpcErrorCode(error)
  const field = code ? fieldByCode[code] : undefined
  if (field) return { kind: 'field', name: field, message }
  return { kind: 'form', message }
}

export function formLevelMessage(
  error: unknown,
  fieldByCode: Partial<Record<string, string>> = {},
): string | null {
  const mapped = mapMutationError(error, fieldByCode)
  return mapped?.kind === 'form' ? mapped.message : null
}

type FormLike = {
  setErrorMap: (errorMap: never) => void
  store?: { state: { values: unknown } }
}

const submittedByForm = new WeakMap<object, string>()
const inflightByForm = new WeakSet<object>()

function encodeValues(value: unknown) {
  return JSON.stringify(value)
}

export function rememberSubmittedValues(form: object, value: unknown) {
  submittedByForm.set(form, encodeValues(value))
}

export function submittedValuesKey(form: object) {
  return submittedByForm.get(form)
}

export function applyMutationError(
  form: FormLike,
  error: unknown,
  fieldByCode: Partial<Record<string, string>> = {},
): MappedFormError | null {
  const mapped = mapMutationError(error, fieldByCode)
  if (mapped?.kind === 'field') {
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- FormLike takes never so any form fits; every form accepts an onServer field map
    form.setErrorMap({
      onServer: { fields: { [mapped.name]: mapped.message } },
    } as never)
  }
  return mapped
}

export async function submitFormMutation<T>(
  form: FormLike,
  mutate: (value: T) => Promise<unknown>,
  value: T,
  fieldByCode: Partial<Record<string, string>> = {},
) {
  if (inflightByForm.has(form)) return
  inflightByForm.add(form)
  rememberSubmittedValues(form, form.store?.state.values ?? value)
  try {
    await mutate(value)
  } catch (error) {
    applyMutationError(form, error, fieldByCode)
  } finally {
    inflightByForm.delete(form)
  }
}
