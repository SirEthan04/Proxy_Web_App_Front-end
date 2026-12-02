<script setup>
import Toast from 'primevue/toast'
import ConfirmDialog from 'primevue/confirmdialog'
import { sessionRevision } from './iam/infrastructure/session.js'
</script>

<template>
  <Toast :key="'toast-' + sessionRevision()" />
  <ConfirmDialog :key="'confirm-' + sessionRevision()" />
  <router-view />
</template>
