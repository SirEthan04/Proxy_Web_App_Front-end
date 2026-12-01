import { onScopeDispose, ref, watch } from 'vue'
import { sessionRevision } from '../../../iam/infrastructure/session.js'
import { inventoryError } from '../../../inventory/infrastructure/inventory-api.js'

export function useSessionRequest(errorMessage = inventoryError) {
  const data = ref(null)
  const error = ref(null)
  const busy = ref(false)
  let sequence = 0
  function reset() {
    sequence++
    data.value = null
    error.value = null
    busy.value = false
  }
  watch(sessionRevision, reset, { flush: 'sync' })
  onScopeDispose(reset)
  async function run(request) {
    const current = ++sequence
    const revision = sessionRevision()
    const valid = () => current === sequence && revision === sessionRevision()
    busy.value = true
    error.value = null
    try {
      const { data: result } = await request()
      if (!valid()) return undefined
      data.value = result ?? null
      return result ?? true
    } catch (failure) {
      if (valid()) error.value = errorMessage(failure)
      return undefined
    } finally {
      if (valid()) busy.value = false
    }
  }
  return { data, error, busy, run, reset }
}
