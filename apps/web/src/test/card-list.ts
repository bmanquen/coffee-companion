export function cardList(container: HTMLElement): HTMLElement {
  const list = container.querySelector('div.lg\\:hidden')
  if (!(list instanceof HTMLElement)) throw new Error('No card list rendered')
  return list
}
