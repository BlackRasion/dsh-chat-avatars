// Minimal DSH slot fixture. The client under test is the production bundle.
export async function installSlot(page) {
  await page.evaluate(() => {
    window.__ModuleLoader__ = { load: entry => { window.plugin = entry } }
  })
  await page.addScriptTag({ path: 'dist/client.js' })
  await page.evaluate(() => {
    window.mountSlot = (nodes, members = [{id:'a',name:'同名'}, {id:'b',name:'同名'}], statuses = new Map(), byId = {}) => {
      const effects = []
      const React = {
        Component: class {},
        useMemo: fn => fn(),
        useRef: current => ({ current }),
        useLayoutEffect: fn => effects.push(fn()),
        createElement: (fn, props) => typeof fn === 'function' ? fn(props) : null,
      }
      const ctx = {
        effect: fn => effects.push(fn()),
        slots: {
          inject: (slot, register) => slot === 'settings.section' ? undefined : register(),
          register(_, Component) {
            const instance = new Component()
            instance.props = {
              sessionId: 'one',
              useChat: select => select({ nodes }),
              useWorkspaces: select => select({ items: [{workspaceId:'local', sessionIds:['one']}] }),
              useSessions: select => select({ byId, projectionsBySession: {
                one: {values: {subagentCatalog: members}},
              } }),
              useSessionStatus: select => select(statuses),
            }
            instance.render()
          },
        },
      }
      const bundle = window.plugin.factory(() => React)
      bundle.apply(ctx)
      return () => {
        while (effects.length) effects.pop()?.()
      }
    }
  })
}
