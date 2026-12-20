// Only DSH facts belong here. Never derive identity from displayed text.
export function sender(node, kind, part) {
  if (!node || node.kind !== kind || node.visibility === 'hidden') return null
  const source = node.data?.source
  switch (kind) {
    case 'user':
    case 'steering':
      return source?.kind === 'user' ? { role: 'user' } : null
    case 'assistant-step':
      if (part && part !== 'response') return null
      return node.data?.blocks?.some(b => b.kind === 'text' && b.text?.trim())
        ? { role: 'assistant' } : null
    case 'context':
    case 'turn-trigger': {
      if (source?.kind !== 'agent-message') return null
      const id = source.senderSessionId
      return typeof id === 'string' && id.trim() ? { role: 'agent', id } : { role: 'agent' }
    }
    default:
      return null
  }
}

// A stopped session may be cancelled. Never turn "not running" into success.
export function activity(status, chat) {
  if (status?.pendingInteraction) return 'waiting'
  if (status?.running !== true) return status?.running === false ? 'idle' : 'unknown'
  const active = chat?.runningCalls?.filter(call => call.phase === 'start')
  if (active?.length) return active.every(call => call.name === 'web_search') ? 'search' : 'execute'
  const tail = chat?.partial?.blocks?.at(-1)
  if (tail?.kind === 'reasoning') return 'thinking'
  if (tail?.kind === 'text') return 'writing'
  return 'unknown'
}
