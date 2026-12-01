import { defineStore } from 'pinia'
import { useAuthStore } from '../../iam/application/auth.js'
import { PERMISSIONS } from '../../iam/domain/permissions.js'
import { requireCurrentSession, sessionRevision } from '../../iam/infrastructure/session.js'
import { catalogName, categoryPayload, minimumStockValue, salePriceValue } from '../domain/catalog-validation.js'
import * as api from '../infrastructure/inventory-api.js'

const requestState = () => ({ id: null, sequence: 0, loading: false, error: null })
const listRequests = new WeakMap()

function invalidate(state) {
  listRequests.delete(state)
  state.sequence++
  state.loading = false
  state.error = null
}

export const useProductsStore = defineStore('real-inventory', {
  state: () => ({
    products: [], categories: [], lowStockIds: [], productDetail: null, lots: [], categoryDetail: null,
    productList: requestState(), categoryList: requestState(), lowStock: requestState(),
    detail: requestState(), lotList: requestState(), categoryLookup: requestState(),
    saving: false
  }),
  getters: {
    loading: state => state.productList.loading,
    loadError: state => state.productList.error,
    activeCategories: state => state.categories.filter(category => category.active)
  },
  actions: {
    adapt(product) {
      return {
        ...product,
        price: product.salePrice,
        category: this.categories.find(category => category.id === product.categoryId)?.name || '',
        status: product.stock <= 0 ? 'Sin stock' : product.stock <= product.minimumStock ? 'Stock bajo' : 'Activo'
      }
    },
    refreshCategoryNames() {
      this.products = this.products.map(product => this.adapt(product))
      if (this.productDetail) this.productDetail = this.adapt(this.productDetail)
    },
    async read(state, id, request, apply) {
      const revision = sessionRevision()
      const sequence = ++state.sequence
      state.id = id
      state.loading = true
      state.error = null
      const current = () => revision === sessionRevision() && sequence === state.sequence
      try {
        const { data } = await request()
        requireCurrentSession(revision)
        if (current()) apply(data)
      } catch (error) {
        if (current()) state.error = api.inventoryError(error)
        throw error
      } finally {
        if (current()) state.loading = false
      }
    },
    readList(state, request, apply) {
      const pending = listRequests.get(state)
      if (pending) return pending
      const result = this.read(state, null, request, apply).finally(() => {
        if (listRequests.get(state) === result) listRequests.delete(state)
      })
      listRequests.set(state, result)
      return result
    },
    async loadProducts() {
      const revision = sessionRevision()
      await Promise.all([
        this.readList(this.productList, api.getInventoryProducts, rows => {
          this.products = rows.map(product => this.adapt(product))
        }),
        this.loadCategories().catch(() => {})
      ])
      requireCurrentSession(revision)
    },
    loadCategories() {
      return this.readList(this.categoryList, api.getCategories, rows => {
        this.categories = rows
        this.refreshCategoryNames()
      })
    },
    loadLowStock() {
      return this.readList(this.lowStock, api.getLowStockProducts, rows => {
        this.lowStockIds = rows.map(product => product.id)
      })
    },
    loadProduct(id) {
      if (this.detail.id !== id) this.productDetail = null
      return this.read(this.detail, id, () => api.getInventoryProduct(id), product => {
        this.productDetail = this.adapt(product)
      })
    },
    loadLots(id) {
      if (this.lotList.id !== id) this.lots = []
      return this.read(this.lotList, id, () => api.getProductLots(id), lots => { this.lots = lots })
    },
    loadCategory(id) {
      if (this.categoryLookup.id !== id) this.categoryDetail = null
      return this.read(this.categoryLookup, id, () => api.getCategory(id), category => { this.categoryDetail = category })
    },
    activeCategoryId(id) {
      if (!this.activeCategories.some(category => category.id === id)) throw new Error('Selecciona una categoría activa.')
      return id
    },
    storeProduct(product) {
      const item = this.adapt(product)
      const index = this.products.findIndex(row => row.id === item.id)
      if (index === -1) this.products.push(item)
      else this.products[index] = item

      if (this.detail.id === item.id) {
        invalidate(this.detail)
        this.productDetail = item
      }
      invalidate(this.productList)
      invalidate(this.lowStock)
      this.lowStockIds = this.lowStockIds.filter(id => id !== item.id)
      if (item.stock <= item.minimumStock) this.lowStockIds.push(item.id)
    },
    storeCategory(category) {
      const index = this.categories.findIndex(row => row.id === category.id)
      if (index === -1) this.categories.push(category)
      else this.categories[index] = category
      invalidate(this.categoryList)
      if (this.categoryLookup.id === category.id) {
        invalidate(this.categoryLookup)
        this.categoryDetail = category
      }
      this.refreshCategoryNames()
    },
    async save(permission, request, apply) {
      useAuthStore().requirePermission(permission)
      const revision = sessionRevision()
      if (this.saving) throw new Error('Hay una operación de catálogo en curso.')
      this.saving = true
      try {
        const { data } = await request()
        requireCurrentSession(revision)
        apply(data)
        return data
      } catch (error) {
        requireCurrentSession(revision)
        throw error
      } finally {
        if (revision === sessionRevision()) this.saving = false
      }
    },
    addProduct(draft) {
      return this.save(PERMISSIONS.PRODUCTS_CREATE, () => api.createInventoryProduct({
        name: catalogName(draft.name, 150), categoryId: this.activeCategoryId(draft.categoryId),
        salePrice: salePriceValue(draft.price), minimumStock: minimumStockValue(draft.minimumStock)
      }), product => this.storeProduct(product))
    },
    updateProduct(id, draft, expectedVersion) {
      return this.save(PERMISSIONS.PRODUCTS_EDIT, () => api.updateInventoryProduct(id, {
        name: catalogName(draft.name, 150), categoryId: this.activeCategoryId(draft.categoryId), expectedVersion
      }), product => this.storeProduct(product))
    },
    changeSalePrice(id, price, expectedVersion) {
      return this.save(PERMISSIONS.PRODUCTS_EDIT, () => api.changeSalePrice(id, {
        salePrice: salePriceValue(price), expectedVersion
      }), product => this.storeProduct(product))
    },
    changeMinimumStock(id, minimumStock, expectedVersion) {
      return this.save(PERMISSIONS.PRODUCTS_EDIT, () => api.changeMinimumStock(id, {
        minimumStock: minimumStockValue(minimumStock), expectedVersion
      }), product => this.storeProduct(product))
    },
    changeProductStatus(id, active, expectedVersion) {
      return this.save(PERMISSIONS.PRODUCTS_EDIT, () => api.changeProductStatus(id, { active, expectedVersion }),
        product => this.storeProduct(product))
    },
    addCategory(name, description) {
      return this.save(PERMISSIONS.CATEGORIES_WRITE, () => api.createCategory(categoryPayload(name, description)),
        category => this.storeCategory(category))
    },
    updateCategory(id, name, description) {
      return this.save(PERMISSIONS.CATEGORIES_WRITE, () => api.updateCategory(id, categoryPayload(name, description)),
        category => this.storeCategory(category))
    },
    changeCategoryStatus(id, active) {
      return this.save(PERMISSIONS.CATEGORIES_WRITE, () => api.changeCategoryStatus(id, { active }),
        category => this.storeCategory(category))
    },
    deleteCategory(id) {
      return this.save(PERMISSIONS.CATEGORIES_WRITE, () => api.deleteCategory(id), () => {
        invalidate(this.categoryList)
        this.categories = this.categories.filter(category => category.id !== id)
        if (this.categoryLookup.id === id) {
          invalidate(this.categoryLookup)
          this.categoryDetail = null
        }
        this.refreshCategoryNames()
      })
    }
  }
})
