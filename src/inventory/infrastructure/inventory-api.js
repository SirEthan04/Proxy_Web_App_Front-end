import { apiBase } from '../../shared/infrastructure/api-config.js'
import axios from 'axios'
import { attachBearer } from '../../shared/infrastructure/bearer.js'

// Dedicated client: Inventory must never fall back to JSON Server.
export const inventoryApi = attachBearer(axios.create({
  baseURL: apiBase,
  timeout: 10000
}))
export function inventoryError(error) {
  const { status, data } = error.response ?? {}
  if (status === 401) return 'La sesión venció. Inicia sesión nuevamente.'
  if (status === 403) return 'No tienes permisos para realizar esta operación.'
  if (status === 400) return Object.values(data?.errors ?? {}).flat().filter(value => typeof value === 'string').join(' ')
    || data?.title || 'Datos no válidos. Revisa los campos del formulario.'
  if (status === 409) return data?.title || 'Conflicto: el recurso ya existe o fue modificado.'
  if (status === 404) return data?.title || 'No se encontró el recurso solicitado.'
  if (!error.response) return error.isAxiosError && !error.code?.startsWith('ERR_CANCELED')
    ? 'No se pudo conectar con la API de BodeGo.'
    : error.message
  return 'El servidor no pudo completar la operación. Inténtalo nuevamente.'
}
export const getInventoryProducts = () => inventoryApi.get('/products')
export const getInventoryProduct = id => inventoryApi.get(`/products/${encodeURIComponent(id)}`)
export const getProductLots = id => inventoryApi.get(`/products/${encodeURIComponent(id)}/lots`)
export const getLowStockProducts = () => inventoryApi.get('/products/low-stock')
export const createInventoryProduct = product => inventoryApi.post('/products', product)
const productPath = id => `/products/${encodeURIComponent(id)}`
export const getStockCard = (id, params) => inventoryApi.get(productPath(id) + '/stock-card', { params })
export const updateInventoryProduct = (id, body) => inventoryApi.put(productPath(id), body)
export const changeSalePrice = (id, body) => inventoryApi.patch(productPath(id) + '/sale-price', body)
export const changeMinimumStock = (id, body) => inventoryApi.patch(productPath(id) + '/minimum-stock', body)
export const changeProductStatus = (id, body) => inventoryApi.patch(productPath(id) + '/status', body)
export const getCategories = () => inventoryApi.get('/categories')
export const getCategory = id => inventoryApi.get(`/categories/${encodeURIComponent(id)}`)
export const createCategory = category => inventoryApi.post('/categories', category)
const categoryPath = id => `/categories/${encodeURIComponent(id)}`
export const updateCategory = (id, body) => inventoryApi.put(categoryPath(id), body)
export const changeCategoryStatus = (id, body) => inventoryApi.patch(categoryPath(id) + '/status', body)
export const deleteCategory = id => inventoryApi.delete(categoryPath(id))
