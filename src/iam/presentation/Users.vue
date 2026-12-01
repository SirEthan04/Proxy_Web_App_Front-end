<script setup>
import { onMounted, reactive, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import AppLayout from '../../shared/presentation/layouts/AppLayout.vue'
import PageHeader from '../../shared/presentation/components/PageHeader.vue'
import RequestState from '../../shared/presentation/components/RequestState.vue'
import { formatDate } from '../../shared/presentation/utils/presentation.js'
import { t, translateValue } from '../../i18n.js'
import { useUsersStore } from '../application/users.js'
import { useAuthStore } from '../application/auth.js'
import { PERMISSIONS } from '../domain/permissions.js'

const users = useUsersStore()
const auth = useAuthStore()
const selectedId = ref(null)
const created = ref(false)
const draft = reactive({ name: '', email: '', password: '', roleId: '' })
const roleLabel = roleId => translateValue(users.roles.find(role => role.id === roleId)?.name) || t('noRole')
const openDetail = id => {
  selectedId.value = id
  return users.loadDetail(id)
}

async function submit() {
  created.value = false
  try {
    created.value = await users.addUser({ ...draft, roleId: Number(draft.roleId) })
    if (created.value) Object.assign(draft, { name: '', email: '', roleId: '' })
  } finally {
    draft.password = ''
  }
}

onMounted(() => users.loadUsers())
</script>

<template>
  <AppLayout>
    <div class="content">
      <PageHeader :title="t('users')" :description="t('usersSubtitle')">
        <template #actions>
          <Button class="cancel-btn" :disabled="users.loading || users.saving" @click="users.loadUsers()">{{ t('refreshData') }}</Button>
        </template>
      </PageHeader>

      <RequestState :loading="users.loading" :error="users.loadError" @retry="users.loadUsers()" />
      <div v-if="!users.loading && !users.loadError" class="table-scroll" role="region" :aria-label="t('users')" tabindex="0">
        <table>
          <thead>
            <tr><th>{{ t('name') }}</th><th>{{ t('email') }}</th><th>{{ t('role') }}</th><th>Estado</th><th>Detalle</th></tr>
          </thead>
          <tbody>
            <tr v-for="user in users.users" :key="user.id">
              <td>{{ user.name }}</td>
              <td>{{ user.email }}</td>
              <td>{{ roleLabel(user.roleId) }}</td>
              <td><span class="status-pill">{{ user.active ? 'Activo' : 'Inactivo' }}</span></td>
              <td><Button text :disabled="users.detailLoading" :aria-label="'Ver detalle de ' + user.name" @click="openDetail(user.id)">Ver detalle</Button></td>
            </tr>
            <tr v-if="!users.users.length"><td colspan="5" class="empty">{{ t('noUsers') }}</td></tr>
          </tbody>
        </table>
      </div>

      <section v-if="selectedId" class="panel">
        <div class="section-heading">
          <h2>Detalle de usuario</h2>
          <Button text @click="selectedId = null">Cerrar detalle</Button>
        </div>
        <RequestState :loading="users.detailLoading" :error="users.detailError" @retry="users.loadDetail(selectedId)" />
        <dl v-if="users.detail">
          <dt>{{ t('name') }}</dt><dd>{{ users.detail.name }}</dd>
          <dt>{{ t('email') }}</dt><dd>{{ users.detail.email }}</dd>
          <dt>{{ t('role') }}</dt><dd>{{ translateValue(users.detailRole?.name) }}</dd>
          <dt>Estado</dt><dd>{{ users.detail.active ? 'Activo' : 'Inactivo' }}</dd>
          <dt>Fecha de alta</dt><dd>{{ formatDate(users.detail.createdAt) }}</dd>
          <dt>{{ t('id') }}</dt><dd>{{ users.detail.id }}</dd>
        </dl>
      </section>

      <section v-if="auth.can(PERMISSIONS.USERS_CREATE)" class="panel">
        <h2>Crear usuario</h2>
        <form @submit.prevent="submit">
          <fieldset class="form-grid user-fields" :disabled="users.saving || users.loading || !users.roles.length">
            <div class="field">
              <label for="new-user-name">{{ t('name') }}</label>
              <InputText id="new-user-name" v-model="draft.name" maxlength="120" required />
            </div>
            <div class="field">
              <label for="new-user-email">{{ t('email') }}</label>
              <InputText id="new-user-email" v-model="draft.email" type="email" maxlength="180" autocomplete="off" required />
            </div>
            <div class="field">
              <label for="new-user-password">{{ t('password') }}</label>
              <InputText id="new-user-password" v-model="draft.password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required />
            </div>
            <div class="field">
              <label for="new-user-role">{{ t('role') }}</label>
              <select id="new-user-role" v-model="draft.roleId" required>
                <option disabled value="">Selecciona un rol</option>
                <option v-for="role in users.roles" :key="role.id" :value="role.id">{{ translateValue(role.name) }}</option>
              </select>
            </div>
            <div class="form-actions">
              <Button type="submit" class="save-btn" :loading="users.saving">Crear usuario</Button>
            </div>
          </fieldset>
          <p v-if="users.saveError" role="alert">{{ users.saveError }}</p>
          <p v-if="created" role="status">Usuario creado.</p>
        </form>
      </section>
    </div>
  </AppLayout>
</template>

<style scoped>
.user-fields { border: 0; margin: 0; padding: 0; min-inline-size: 0; }
.form-actions { grid-column: 1 / -1; }
</style>
