import { appearance, applyAppearance, artwork, workspaceDefaults } from './art.js'

const channel = 'avatar-studio-v1'
const table = 'pairs'

export class RevisionConflict extends Error {}

// Cross-tab delivery is optional. A blocked channel cannot undo a committed write.
function connect() {
  try { return new BroadcastChannel(channel) }
  catch { return null }
}

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(channel, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(table)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Compare revisions inside the write transaction to avoid silently losing another tab's edits.
async function transaction(key, change) {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(table, change ? 'readwrite' : 'readonly')
      const store = tx.objectStore(table)
      const read = store.get(key)
      let result
      read.onsuccess = () => {
        result = read.result ?? { revision: 0, current: {} }
        result.current = workspaceDefaults(result.current)
        if (!change) return
        try {
          result = change(result)
          store.put(result, key)
        } catch (error) {
          reject(error)
          tx.abort()
        }
      }
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error || Error('保存中断'))
    })
  } finally { db.close() }
}

export const read = key => transaction(key)

export async function save(key, revision, pair) {
  const result = await transaction(key, old => {
    if (old.revision !== revision) throw new RevisionConflict('其他窗口已更新。请刷新后再编辑。')
    if (!pair && !old.previous) throw Error('没有可撤销的更改。')
    return { revision: revision + 1, current: pair || workspaceDefaults(old.previous), previous: pair && old.current }
  })
  window.dispatchEvent(new CustomEvent(channel, { detail: key }))
  const bus = connect()
  try { bus?.postMessage(key) }
  catch { /* Same-window listeners already received the update. */ }
  finally { bus?.close() }
  return result
}

export function watch(root, key, onPair) {
  applyAppearance(root)
  let generation = 0
  let applied = false
  const rendered = artwork()
  async function refresh() {
    const turn = ++generation
    let pair
    try { pair = key ? (await read(key)).current : {} } catch {
      if (applied) return
      pair = {}
    }
    if (turn !== generation) return
    applyAppearance(root, pair.appearance)
    const styles = rendered.styles(pair)
    onPair(pair, styles)
    applied = true
    for (const role of ['user', 'assistant']) {
      const value = styles[role]
      root.style.setProperty('--av-' + role, value)
    }
  }
  const bus = connect()
  const update = event => { if ((event.detail ?? event.data) === key) refresh() }
  window.addEventListener(channel, update)
  bus?.addEventListener('message', update)
  refresh()
  return () => {
    generation++
    window.removeEventListener(channel, update)
    bus?.close()
    rendered.release()
    for (const name of Object.keys(appearance)) root.style.removeProperty('--av-' + name)
    root.style.removeProperty('--av-user')
    root.style.removeProperty('--av-assistant')
  }
}
