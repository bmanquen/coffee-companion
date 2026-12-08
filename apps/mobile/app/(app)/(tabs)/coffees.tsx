import { router } from 'expo-router'
import { useState } from 'react'
import { Keyboard } from 'react-native'
import { CoffeeList } from '../../../src/coffees/CoffeeList'
import { useSignedIn } from '../../../src/home/signed-in'
import type { Href } from 'expo-router'

function pushOverList(href: Href) {
  Keyboard.dismiss()
  router.push(href)
}

export default function CoffeesTab() {
  const { apis, userId } = useSignedIn()
  const [search, setSearch] = useState('')
  return (
    <CoffeeList
      api={apis.coffees}
      userId={userId}
      search={search}
      onSearch={setSearch}
      onOpen={(coffee) => pushOverList(`/coffees/${coffee.id}`)}
      onAdd={() => pushOverList('/coffees/new')}
    />
  )
}
