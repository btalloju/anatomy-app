// The local API. It runs only under `npm run dev`, so the built site has none.
import { createApiHandler } from './api.js'
import { createStore, dataPath } from './store.js'

export function workoutApi() {
  return {
    name: 'workout-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api', createApiHandler(createStore(dataPath(process.env))))
    },
  }
}
