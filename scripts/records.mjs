// Isolated DSH v4 replay. Never read the developer's session directory.
import { mkdirSync, writeFileSync } from 'node:fs'
import { zstdCompressSync } from 'node:zlib'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export function records(home) {
  const cwd = join(home, 'Demo')
  const storage = join(home, '.dsh', 'storages')
  mkdirSync(storage, {recursive:true})
  const workspaceId = randomUUID()
  const session = () => 'session-' + randomUUID()
  const parent = session()
  const fork = session()
  // Same name and same forest illustration and same MYJF short code. Only the full IDs separate overrides.
  const a = 'session-00000000-0000-4000-8000-000000001256'
  const b = 'session-00000000-0000-4000-8000-000000001831'
  const long = session()
  const time = Date.now()-60000
  const events = []
  function add(type, data, fields) {
    events.push({type,seq:events.length,time:time+events.length,data,...fields})
  }
  function catalog(childId) {
    add('subagent/catalog', {version:3,childId,childCreatedAt:time,mode:'continuable',label:'Research',name:'researcher'})
  }
  function turn(turn, source, text, count = 1) {
    const messages = Array.from({length:count}, () => ({role:'user',content:[{type:'text',text}],source,id:randomUUID()}))
    add('agent/inbox/spliced',{target:'next-turn',start:0,inserted:messages})
    add('turn/start',{turn})
    add('agent/inbox/spliced',{target:'next-turn',start:0,removedCount:count,inserted:[]})
    add('step/start',{turn,step:1})
    for (const message of messages) add('user/message',message,{surfaceOp:'append'})
    add('step/end',{turn,step:1})
    add('turn/end',{turn,reason:{kind:'completed'}})
  }
  function persist(id, isSeeded) {
    const dir = join(home,'.dsh','sessions','--'+cwd.slice(1).replaceAll('/','-')+'--',id)
    mkdirSync(dir,{recursive:true})
    const header = {type:'session',version:4,id,createdAt:time,cwd,isSeeded,delegationDepth:0,agentPreset:'standard'}
    const lines = events.map(x=>JSON.stringify(x)).join('\n')+'\n'
    writeFileSync(join(dir,'session.v4.jsonl.zstd'),Buffer.concat([zstdCompressSync(JSON.stringify(header)+'\n'),zstdCompressSync(lines)]),{flag:'wx'})
  }
  turn(1,{kind:'user'},'Review')
  catalog(a)
  turn(2,{kind:'agent-message',form:'relay',senderSessionId:a},'First report')
  turn(3,{kind:'subagent-settled',form:'notice',senderSessionId:a,summary:'Finished'},'Done')
  add('session/title',{title:'Original report',source:{kind:'fallback'},messageSeqs:[4]})
  persist(parent,false)
  add('session/end-seed',{inherited:true})
  catalog(b)
  turn(4,{kind:'agent-message',form:'relay',senderSessionId:b},'Second report')
  add('session/title',{title:'Fork report',source:{kind:'fallback'},messageSeqs:[4]})
  persist(fork,true)
  events.length = 0
  turn(1,{kind:'user'},'Long conversation')
  for (let i=0; i<200; i++) {
    turn(i+2,{kind:'agent-message',form:'relay',senderSessionId:i%2 ? a : b},'Report '+i,10)
  }
  add('session/title',{title:'Long report',source:{kind:'fallback'},messageSeqs:[4]})
  persist(long,false)
  const date = new Date(time).toISOString()
  const workspace = {path:cwd,title:'Demo',sessionIds:[parent,fork,long],createdAt:date,updatedAt:date}
  writeFileSync(join(storage,'workspace.json'),JSON.stringify({
    unit:{name:'workspace',version:2},global:{initialized:true,workspaceIds:[workspaceId],archivedSessionIds:[],pinnedSessionIds:[]},
    tables:{workspaces:{[workspaceId]:workspace}},
  }),{flag:'wx'})
  return {a,b,parent,fork,long}
}
