// The local API. It runs only under `npm run dev`, so the built site has none.
export function workoutApi() {
  return {
    name: 'workout-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/ping', (req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ app: 'anatomy-app' }))
      })
    },
  }
}
