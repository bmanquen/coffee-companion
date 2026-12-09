import { useIsMutating } from '@tanstack/react-query'
import { createContext, useContext, useRef } from 'react'
import { useEspressoCatalog } from '../espresso/use-espresso-catalog'
import { METHOD_BREW_SAVE_KEY } from '../method-brew/MethodBrewForm'
import type { ReactNode } from 'react'
import type { Apis } from '../App'
import type { PrefillSource } from '../espresso/ShotForm'
import type { MethodBrewKind } from '../method-brew/copy'
import type { MethodBrewApi } from '../method-brew/types'

type SignedIn = {
  userId: string
  name: string
  email: string
  onSignOut: () => void
  signOutError: string | null
  apis: Apis
  brewApi: Record<MethodBrewKind['id'], MethodBrewApi>
  espresso: ReturnType<typeof useEspressoCatalog>
  idempotencyKeys: Map<string, string>
  unresolvedSaves: Map<string, Map<string, PrefillSource>>
  brewSaving: boolean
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
  email,
  onSignOut,
  signOutError,
  apis,
  children,
}: {
  userId: string
  name: string
  email: string
  onSignOut: () => void
  signOutError: string | null
  apis: Apis
  children: ReactNode
}) {
  const espresso = useEspressoCatalog(apis.espresso, userId)
  const idempotencyKeys = useRef(new Map<string, string>())
  const unresolvedSaves = useRef(new Map<string, Map<string, PrefillSource>>())
  const brewSaves = useIsMutating({ mutationKey: [METHOD_BREW_SAVE_KEY] })
  return (
    <SignedInContext.Provider
      value={{
        userId,
        name,
        email,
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
        brewSaving: brewSaves > 0,
      }}
    >
      {children}
    </SignedInContext.Provider>
  )
}
