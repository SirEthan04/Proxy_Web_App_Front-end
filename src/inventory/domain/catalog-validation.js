export function catalogName(value, maximum) {
  const name = value.trim()
  if (!name || name.length > maximum) throw new Error(`Introduce un nombre de hasta ${maximum} caracteres.`)
  return name
}

export function salePriceValue(value) {
  const input = String(value ?? '').trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(input) || Number(input) > 9999999999.99) {
    throw new Error('Introduce un precio entre 0 y 9999999999.99 con hasta dos decimales.')
  }
  return Number(input)
}

export function minimumStockValue(value) {
  const input = String(value ?? '').trim()
  if (!/^\d+$/.test(input) || Number(input) > 2147483647) {
    throw new Error('Introduce un stock mínimo entero entre 0 y 2147483647.')
  }
  return Number(input)
}

export function categoryPayload(name, description) {
  const text = description.trim()
  if (text.length > 255) throw new Error('La descripción admite hasta 255 caracteres.')
  return { name: catalogName(name, 100), description: text || null }
}
