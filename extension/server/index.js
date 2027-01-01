// Claude Desktop extension. It only calls the local app's API.
// stdout carries the protocol, so log to stderr only.
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'

const DEFAULT_URL = 'http://127.0.0.1:5173'

// An unset setting can arrive empty or as the literal "${user_config.app_url}".
const configured = (process.env.ANATOMY_APP_URL ?? '').trim()
const appUrl = configured && !configured.includes('${') ? configured : DEFAULT_URL

const START_HINT = 'Start it with `npm run dev` in the anatomy app folder, then try again.'

async function checkConnection() {
  let url
  try {
    url = new URL('/api/ping', appUrl)
  } catch {
    url = null
  }
  if (url?.protocol !== 'http:' && url?.protocol !== 'https:') {
    return failed(`"${appUrl}" is not a web address. Set the extension's App address to ${DEFAULT_URL}.`)
  }

  let response, body
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(5000) })
    body = await response.text()
  } catch (error) {
    console.error('anatomy-app:', error)
    if (error.name === 'TimeoutError') {
      return failed(`Nothing answered at ${appUrl} within 5 seconds. Restart the app and try again.`)
    }
    return failed(`Could not reach the anatomy app at ${appUrl}. ${START_HINT}`)
  }

  // Another web server on the port can also answer 200, so check who it is.
  let reply
  try {
    reply = JSON.parse(body)
  } catch {
    reply = null
  }
  if (!response.ok || reply?.app !== 'anatomy-app') {
    return failed(`Something else is answering at ${appUrl}, not the anatomy app. Stop it, or change the extension's App address.`)
  }
  return { content: [{ type: 'text', text: `Connected to the anatomy app at ${appUrl}` }] }
}

function failed(text) {
  return { content: [{ type: 'text', text }], isError: true }
}

serveStdio(() => {
  const server = new McpServer({ name: 'anatomy-app', version: '0.1.0' })
  server.registerTool(
    'check_connection',
    {
      title: 'Check connection',
      description: 'Check that the anatomy app is running on this computer and can be reached.',
      annotations: { readOnlyHint: true },
    },
    checkConnection,
  )
  return server
}, { onerror: (error) => console.error('anatomy-app:', error) })
