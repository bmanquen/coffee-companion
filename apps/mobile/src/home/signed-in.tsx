import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { useEspressoCatalog } from '../espresso/use-espresso-catalog'
import type { ReactNode } from 'react'
import type { Apis } from '../App'
import type { PrefillSource } from '../espresso/ShotForm'
import type { MethodBrewKind } from '../method-brew/copy'
import type { MethodBrewApi } from '../method-brew/types'

type SignedIn = {
  userId: string
  name: string
  onSignOut: () => void
  signOutError: string | null
  apis: Apis
  brewApi: Record<MethodBrewKind['id'], MethodBrewApi>
  espresso: ReturnType<typeof useEspressoCatalog>
  idempotencyKeys: Map<string, string>
  unresolvedSaves: Map<string, Map<string, PrefillSource>>
  brewSaving: boolean
  markBrewSaving: (form: string, saving: boolean) => void
}

const SignedInContext = createContext<SignedIn | null>(null)

export function useSignedIn() {
  const signedIn = useContext(SignedInContext)
  if (!signedIn)
    throw new Error('useSignedIn must be used inside SignedInProvider')
  return signedIn
}

export function SignedInProvider({
  userId,
  name,
  onSignOut,
  signOutError,
  apis,
  children,
}: {
  userId: string
  name: string
  onSignOut: () => void
  signOutError: string | null
  apis: Apis
  children: ReactNode
}) {
  const espresso = useEspressoCatalog(apis.espresso, userId)
  const idempotencyKeys = useRef(new Map<string, string>())
  const unresolvedSaves = useRef(new Map<string, Map<string, PrefillSource>>())
  const [savingForms, setSavingForms] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const markBrewSaving = useCallback((form: string, saving: boolean) => {
    setSavingForms((current) => {
      if (current.has(form) === saving) return current
      const next = new Set(current)
      if (saving) next.add(form)
      else next.delete(form)
      return next
    })
  }, [])
  return (
    <SignedInContext.Provider
      value={{
        userId,
        name,
        onSignOut,
        signOutError,
        apis,
        brewApi: {
          pourover: apis.pourOver,
          frenchpress: apis.frenchPress,
          aeropress: apis.aeroPress,
          coldbrew: apis.coldBrew,
        },
        espresso,
        idempotencyKeys: idempotencyKeys.current,
        unresolvedSaves: unresolvedSaves.current,
        brewSaving: savingForms.size > 0,
        markBrewSaving,
      }}
    >
      {children}
    </SignedInContext.Provider>
  )
}
