import { build } from 'esbuild'

// Generate independent 192px loops through the production encoder and store.
// A synthetic seekable canvas makes the input independent of local codecs.
export async function seedAnimations(page, team) {
  const { outputFiles } = await build({
    bundle:true,write:false,format:'iife',stdin:{
      resolveDir:process.cwd(),
      contents:`import { initial, memberKey } from './src/art.js'
import { loop } from './src/media.js'
import { save } from './src/store.js'
window.seedAnimations = async team => {
  if (team) return save('local',0,{team})
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 192
  canvas.pause = () => {}
  const ctx = canvas.getContext('2d')
  const pair = {}
  const roles = ['user','assistant', ...Array.from({length:24}, (_,i)=>memberKey('agent-'+i))]
  for (const [i,role] of roles.entries()) {
    Object.defineProperty(canvas,'currentTime',{ configurable:true, set(t) {
      ctx.fillStyle = 'hsl(' + i*37 + ' 65% 40%)'
      ctx.fillRect(0,0,192,192)
      ctx.fillStyle = '#fff'
      ctx.fillRect(12+120*t,42,48,108)
      canvas.dispatchEvent(new Event('seeked'))
    }})
    pair[role] = await loop(canvas,initial(),0,1,new AbortController().signal,()=>{})
  }
  await save('local',0,pair)
}`,
    },
  })
  await page.addScriptTag({content:outputFiles[0].text})
  await page.evaluate(team => window.seedAnimations(team), team)
}
