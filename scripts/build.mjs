import { build } from 'esbuild'
import { sets } from '../src/sets.js'
import { readFile, writeFile } from 'node:fs/promises'

const paintings = {}
for (const { paintings: paths = [] } of Object.values(sets)) {
  for (const path of paths) {
    paintings[path] = 'data:image/webp;base64,' + await readFile('src/' + path, 'base64')
  }
}
const config = {
  define: { __PAINTINGS__: JSON.stringify(paintings) },
  bundle: true, target: 'es2022', format: 'iife',
  loader: { '.svg': 'dataurl', '.css': 'text', '.html': 'text' },
}
await build({ ...config, entryPoints: ['src/client.js'], outfile: 'dist/client.js' })

// The standalone review loads the production editor without a DSH profile.
const demo = await build({
  ...config, write: false,
  stdin: {
    resolveDir: process.cwd(),
    contents: `import { mount } from './src/editor.js'
      import { sampleTeam } from './src/team-view.js'
      import { t } from './src/locale.js'
      if (new URLSearchParams(location.search).get('lang') === 'en') {
        document.documentElement.lang = 'en'
        document.title = 'Avatar Studio · Preview'
        document.getElementById('notice').textContent = 'Offline demo · Sample workspaces only. Your DSH settings stay unchanged.'
        const link = document.querySelector('a')
        link.href = '?lang=zh'
        link.textContent = '中文'
      }
      mount(document.querySelector('main'), [
        { title: t('个人工作区'), workspaceId: 'preview-personal', sample: true,
          members: sampleTeam() },
        { title: t('项目工作区'), workspaceId: 'preview-project' },
      ])
      const tab = { '#teams': 'teams', '#play': 'pages', '#library': 'library' }[location.hash]
      if (tab) {
        const root = document.querySelector('main').shadowRoot
        const ready = new MutationObserver(() => {
          if (root.getElementById(tab).disabled || !root.getElementById('status').textContent) return
          ready.disconnect()
          if (tab === 'library') root.getElementById(tab).open = true
          else root.getElementById(tab).click()
        })
        ready.observe(root.getElementById('personal'), {attributes:true, attributeFilter:['disabled']})
      }`,
  },
})
await writeFile('dist/avatar-studio.html', `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>头像工坊 · 体验版</title>
<style>
  body{margin:0;padding:clamp(8px, (100vh - 740px)/2, 5vh) 12px;color-scheme:light;min-height:90vh;background:#edf1fb;font:13px system-ui,sans-serif}
  body:has(main[style*="dark"]){background:#0e1320;color-scheme:dark}
  main{margin:auto;max-width:820px;box-shadow:0 16px 60px #10285515}
  a{color:light-dark(#3657e6,#a6baff)}
  p{color:light-dark(#586987,#abb9d4);text-align:center;margin:18px auto}
  @media(max-width:640px){body{padding:8px}}
</style>
<main></main><p><span id="notice">独立体验版 · 使用示例工作区，保存不会更改 DSH 设置</span>　<a href="?lang=en" target="_blank" rel="noopener">English</a></p>
<script>${demo.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script></html>`)

// Separate, unshipped sound comparison. Never import alternatives into the client.
const css = await readFile('src/motion.css', 'utf8')
for (const page of ['listen', 'hug', 'clap']) {
  const review = await build({ ...config, entryPoints: ['scripts/' + page + '.js'], write: false })
  const template = await readFile('scripts/' + page + '.html', 'utf8')
  await writeFile('dist/' + page + '.html', template.replace('</style>', css + '</style>') +
    '<script>' + review.outputFiles[0].text.replaceAll('</script', '<\\/script') + '</script></html>')
}

const live = await build({ ...config, write:false, entryPoints:['scripts/live-demo.js'] })
await writeFile('dist/live.html', await readFile('scripts/live-demo.html','utf8') +
  '<script>' + live.outputFiles[0].text + '</script></html>')
