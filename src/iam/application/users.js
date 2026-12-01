import { defineStore } from 'pinia'
import * as api from '../infrastructure/user-api.js'
import { sessionRevision } from '../infrastructure/session.js'

export const useUsersStore = defineStore('users', {
  state: () => ({
    users: [],
    roles: [],
    detail: null,
    detailRole: null,
    loading: false,
    loadError: null,
    detailLoading: false,
    detailError: null,
    saving: false,
    saveError: null
  }),
  actions: {
    async loadUsers() {
      if (this.loading || this.saving) return
      const revision = sessionRevision()
      this.loading = true
      this.loadError = null
      try {
        const [users, roles] = await Promise.all([api.getUsers(), api.getRoles()])
        if (revision !== sessionRevision()) return
        this.users = users.data
        this.roles = roles.data
      } catch (error) {
        if (revision === sessionRevision()) this.loadError = api.usersError(error)
      } finally {
        if (revision === sessionRevision()) this.loading = false
      }
    },
    async loadDetail(id) {
      if (this.detailLoading) return
      const revision = sessionRevision()
      this.detail = null
      this.detailRole = null
      this.detailError = null
      this.detailLoading = true
      try {
        const { data: user } = await api.getUser(id)
        if (revision !== sessionRevision()) return
        const { data: role } = await api.getRole(user.roleId)
        if (revision !== sessionRevision()) return
        this.detail = user
        this.detailRole = role
      } catch (error) {
        if (revision === sessionRevision()) this.detailError = api.usersError(error)
      } finally {
        if (revision === sessionRevision()) this.detailLoading = false
      }
    },
    async addUser(user) {
      if (this.saving || this.loading) return false
      const revision = sessionRevision()
      this.saving = true
      this.saveError = null
      try {
        const { data } = await api.createUser(user)
        if (revision !== sessionRevision()) return false
        this.users.push(data)
        return true
      } catch (error) {
        if (revision === sessionRevision()) this.saveError = api.usersError(error)
        return false
      } finally {
        if (revision === sessionRevision()) this.saving = false
      }
    }
  }
})
