import { toMinor, lineTotal, totalMinor } from './money.js'
export function validateCart(kind, lines, products, detailed = false) {
  if (!['purchase', 'sale'].includes(kind) || !Array.isArray(lines) || !lines.length) return 'commercialEmptyCart'
  const quantities = new Map()
  const normalized = []
  for (const line of lines) {
    const id = String(line.productId)
    if (!detailed && quantities.has(id)) return 'commercialDuplicate'
    const product = products.find(item => String(item.id) === id)
    if (!product) return 'productNotFound'
    if (line.quantity === null || line.quantity === undefined || typeof line.quantity === 'boolean' || line.quantity === '' || !Number.isSafeInteger(Number(line.quantity)) || Number(line.quantity) <= 0) return 'commercialQuantityError'
    const quantity = Number(line.quantity)
    const unitAmountMinor = toMinor(kind === 'sale' && !detailed ? product.price : line.unitAmount)
    if (unitAmountMinor === null || lineTotal(quantity, unitAmountMinor) === null) return 'commercialAmountError'
    if (product.stock === null || product.stock === undefined || typeof product.stock === 'boolean' || product.stock === '' || !Number.isFinite(Number(product.stock)) || Number(product.stock) < 0) return 'invalidProductStock'
    const totalQuantity = (quantities.get(id) || 0) + quantity
    quantities.set(id, totalQuantity)
    if (kind === 'sale' && totalQuantity > Number(product.stock)) return 'insufficientStock'
    normalized.push({ quantity, unitAmountMinor })
  }
  return totalMinor(normalized) === null ? 'commercialAmountError' : null
}
export function catalogChanged(kind, lines, products) {
  return lines.some(line => {
    const product = products.find(item => String(item.id) === String(line.productId))
    return !product || Number(line.expectedStock) !== Number(product.stock) || kind === 'sale' && toMinor(line.unitAmount) !== toMinor(product.price)
  })
}
