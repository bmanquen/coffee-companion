import { screen } from '@testing-library/react-native'

function widthOf(style: unknown): unknown {
  if (Array.isArray(style)) {
    return style.reduce<unknown>(
      (width, entry) => widthOf(entry) ?? width,
      undefined,
    )
  }
  return style && typeof style === 'object' && 'width' in style
    ? style.width
    : undefined
}

export function symbolBox() {
  const found: Array<{ size: number; width: unknown }> = []
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    if (
      'type' in node &&
      node.type === 'ViewManagerAdapter_SymbolModule' &&
      'props' in node &&
      node.props &&
      typeof node.props === 'object' &&
      'size' in node.props &&
      typeof node.props.size === 'number' &&
      'style' in node.props
    ) {
      found.push({ size: node.props.size, width: widthOf(node.props.style) })
    }
    if ('children' in node) walk(node.children)
  }
  walk(screen.toJSON())
  return found[0]
}
