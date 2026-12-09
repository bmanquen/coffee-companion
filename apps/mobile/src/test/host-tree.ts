import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// A React element (which links its owner Fiber) or a Fiber itself; a prop
// that merely has one of these keys is ordinary data.
function isGraphNode(value: object) {
  return (
    !Array.isArray(value) &&
    (('$$typeof' in value && '_owner' in value) ||
      ('stateNode' in value && 'return' in value && 'tag' in value))
  )
}

export function jsonSafe(value: unknown) {
  const ancestors: Array<object> = []
  const seen = new WeakSet<object>()
  return JSON.stringify(
    value,
    function (this: unknown, _key, current) {
      if (typeof current !== 'object' || current === null) return current
      while (
        ancestors.length > 0 &&
        ancestors[ancestors.length - 1] !== this
      ) {
        ancestors.pop()
      }
      if (ancestors.includes(current)) return undefined
      // Fiber owner/return graphs are DAGs; walking them again explodes the dump.
      if (seen.has(current) && isGraphNode(current)) return undefined
      seen.add(current)
      ancestors.push(current)
      return current
    },
    2,
  )
}

export function writeHostTreeArtifacts(
  view: { toJSON: () => unknown },
  dest = process.env.VERIFY_MOBILE_ARTIFACTS,
) {
  if (!dest) return
  const tree = view.toJSON()
  mkdirSync(dest, { recursive: true })
  writeFileSync(join(dest, 'tree.json'), `${jsonSafe(tree)}\n`)
  writeFileSync(join(dest, 'tree.txt'), formatHostTree(tree))
}

export function formatHostTree(
  node: unknown,
  indent = 0,
  ancestors: Array<object> = [],
): string {
  if (node == null) return ''
  if (typeof node === 'string' || typeof node === 'number') {
    return `${' '.repeat(indent)}${node}\n`
  }
  if (typeof node !== 'object') return ''
  if (ancestors.includes(node)) return ''
  if (Array.isArray(node)) {
    ancestors.push(node)
    const body = node
      .map((child) => formatHostTree(child, indent, ancestors))
      .join('')
    ancestors.pop()
    return body
  }
  ancestors.push(node)

  const props: Record<string, unknown> =
    'props' in node && typeof node.props === 'object' ? { ...node.props } : {}
  const type = 'type' in node ? node.type : undefined
  const children = 'children' in node ? node.children : undefined
  const role =
    typeof props.accessibilityRole === 'string'
      ? props.accessibilityRole
      : String(type ?? 'node')
  const name =
    typeof props.accessibilityLabel === 'string' ? props.accessibilityLabel : ''
  const testId = typeof props.testID === 'string' ? props.testID : ''
  const extras = [name ? `"${name}"` : '', testId ? `testID=${testId}` : '']
    .filter(Boolean)
    .join(' ')
  const line = `${' '.repeat(indent)}${role}${extras ? ` ${extras}` : ''}\n`
  const body = formatHostTree(children, indent + 2, ancestors)
  ancestors.pop()
  return line + body
}
