import { createLucideIcon } from 'lucide-react'

export const CoffeeBean = createLucideIcon('coffee-bean', [
  [
    'ellipse',
    {
      cx: '12',
      cy: '12',
      rx: '9.5',
      ry: '7',
      transform: 'rotate(-45 12 12)',
      key: 'outline',
    },
  ],
  [
    'path',
    {
      d: 'M4.9 13C8.4 10 15.6 14 19.1 11',
      transform: 'rotate(-45 12 12)',
      key: 'crease',
    },
  ],
])
