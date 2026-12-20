import { art, appearance, isMember } from './art.js'
import { sets } from './sets.js'
import { photo, validate } from './media.js'

// A length-prefixed UTF-8 manifest followed by original local image bytes.
// No HTML, CSS, network references, file paths or executable data.
export const capacity = 12
const format = 'avatar-studio/1'
const total = 96 * 1024 ** 2
const headerLimit = 1024 ** 2
const mediaLimit = 512
const flags = ['status','interact','pat','patSound','actionSound','handoffSound','pairPat','sound','autoRelay','liveBar','teamLead']
function check(ok) {
  if (!ok) throw Error('无法导入，请检查文件格式和版本。')
}
function limit(size) {
  if (size > total) throw Error('备份超过 96 MB，请减少收藏或历史后重试。')
}
function preferences(source) {
  const out = { appearance:{} }
  if (source.team != null) {
    check(typeof source.team === 'string' && Object.hasOwn(sets,source.team))
    out.team = source.team
  }
  for (const key of flags) if (Object.hasOwn(source,key)) {
    check(typeof source[key] === 'boolean')
    out[key] = source[key]
  }
  for (const [key,{min,max}] of Object.entries(appearance)) {
    const n = source.appearance?.[key]
    if (n == null) continue
    check(Number.isInteger(n) && n >= min && n <= max)
    out.appearance[key] = n
  }
  return out
}

export function archive(pair, includeMembers) {
  const files = new Map()
  function pack({ x, y, zoom, preset, design, blob }) {
    if (blob && !files.has(blob)) files.set(blob, files.size)
    return {x, y, zoom, preset, design, file: files.get(blob)}
  }
  const data = { format, settings:preferences(pair), user:pack(pair.user), assistant:pack(pair.assistant),
    favorites:(pair.favorites || []).map(pack), history:(pair.history || []).map(pack) }
  if (includeMembers) data.members = Object.keys(pair).filter(isMember).map(key => [key,pack(pair[key])])
  const media = [...files.keys()]
  data.media = media.map(({type,size}) => ({type,size}))
  const header = new TextEncoder().encode(JSON.stringify(data))
  check(header.length <= headerLimit && media.length <= mediaLimit)
  const prefix = new DataView(new ArrayBuffer(4))
  prefix.setUint32(0,header.length)
  const file = new Blob([prefix,header,...media], {type:'application/octet-stream'})
  limit(file.size)
  return file
}

export async function unpack(file, signal) {
  limit(file.size)
  check(file.size >= 5)
  const length = new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0)
  check(length <= headerLimit && length <= file.size - 4)
  let pos = 4 + length
  const data = JSON.parse(await file.slice(4,pos).text())
  check(data.format === format && Array.isArray(data.media) && data.media.length <= mediaLimit)
  const result = preferences(data.settings)
  const media = []
  for (const entry of data.media) {
    signal.throwIfAborted()
    const {type, size} = entry
    check(['image/webp','image/png','image/gif','image/jpeg'].includes(type))
    check(Number.isSafeInteger(size) && size > 0 && size <= file.size - pos)
    const blob = file.slice(pos, pos + size, type)
    validate(blob)
    media.push(await photo(blob, signal, true))
    pos += size
  }
  check(pos === file.size)
  function read({x, y, zoom, file, design, preset}) {
    check([x,y,zoom].every(Number.isFinite) && x>=0 && x<=100 && y>=0 && y<=100 && zoom>=1 && zoom<=4)
    const base = {x,y,zoom,ratio:1}
    if (file != null) {
      check(Number.isInteger(file) && file >= 0 && file < media.length)
      return {...media[file],x,y,zoom}
    }
    if (design) {
      const {theme,seed} = design
      check((theme == null || (typeof theme === 'string' && Object.hasOwn(sets,theme))) &&
        Number.isInteger(seed) && seed>=0 && seed<=0xffffffff)
      return {...base,design:{theme,seed}}
    }
    check(typeof preset === 'string' && Object.hasOwn(art,preset))
    return {...base,preset}
  }
  for (const key of ['user','assistant']) result[key] = read(data[key])
  for (const key of ['favorites','history']) {
    check(Array.isArray(data[key]) && data[key].length <= capacity)
    result[key] = data[key].map(read)
  }
  if (data.members != null) {
    check(Array.isArray(data.members))
    for (const [key,value] of data.members) {
      check(typeof key === 'string' && isMember(key) && key.length > 7 && key.length <= 512 && !Object.hasOwn(result,key))
      result[key] = read(value)
    }
  }
  return result
}
