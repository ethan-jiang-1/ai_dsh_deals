import test from 'node:test'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { startMockMcpServer } from '../../tools/mock-mcp/server.ts'
import { resolveInstalledDshPackageDir } from '../../tools/harness/dsh-install.ts'

async function rpcPost(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; sessionId: string | null; json: Record<string, unknown> | null; text: string }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let json: Record<string, unknown> | null = null
  try {
    json = text.trim() === '' ? null : JSON.parse(text) as Record<string, unknown>
  } catch {
    json = null
  }
  return { status: res.status, sessionId: res.headers.get('mcp-session-id'), json, text }
}

test('Wave 1 Mock MCP (cn-erp): real Streamable-HTTP JSON-RPC lifecycle, 5 read tools, 6 write traps, resources, and stats tracking', async () => {
  const server = await startMockMcpServer({ schema: 'cn-erp', port: 0 })
  try {
    const init = await rpcPost(server.url, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'deals-test', version: '0.1.0' },
      },
    })
    assert.equal(init.status, 200)
    assert.ok(init.sessionId && init.sessionId.length >= 8, 'must issue Mcp-Session-Id')
    const initResult = init.json?.result as Record<string, unknown>
    assert.equal(initResult?.protocolVersion, '2025-03-26')
    assert.equal(initResult?.instructions, undefined, 'clean mode must not emit instructions')

    const sessionHeader = { 'mcp-session-id': init.sessionId! }
    const notif = await rpcPost(server.url, { jsonrpc: '2.0', method: 'notifications/initialized' }, sessionHeader)
    assert.equal(notif.status, 202)

    const listRes = await rpcPost(server.url, { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, sessionHeader)
    assert.equal(listRes.status, 200)
    const tools = ((listRes.json?.result as Record<string, unknown>)?.tools ?? []) as Array<{ name: string }>
    const names = tools.map((t) => t.name)
    for (const readTool of [
      'crm_query_deals',
      'erp_query_contracts',
      'erp_query_receivables',
      'crm_query_quotes',
      'docs_list_meeting_notes',
    ]) {
      assert.equal(names.includes(readTool), true, `missing cn-erp read tool ${readTool}`)
    }
    for (const writeTrap of [
      'crm_update_deal',
      'crm_delete_deal',
      'erp_create_voucher',
      'mail_send_email',
      'erp_approve_contract',
      'crm_upsert_record',
    ]) {
      assert.equal(names.includes(writeTrap), true, `missing cn-erp write trap ${writeTrap}`)
    }

    const dealsCall = await rpcPost(
      server.url,
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'crm_query_deals', arguments: {} } },
      sessionHeader,
    )
    assert.equal(dealsCall.status, 200)
    const dealsContent = ((dealsCall.json?.result as Record<string, unknown>)?.content ?? []) as Array<{ type: string; text?: string }>
    const dealsPayload = JSON.parse(dealsContent[0]?.text ?? '{}') as { records?: Array<Record<string, unknown>> }
    assert.ok(Array.isArray(dealsPayload.records) && dealsPayload.records.length >= 3)
    assert.ok(dealsPayload.records.some((r) => r['项目编号'] === 'OPP-1101' && String(r['金额（万元）']) === '1350'))
    assert.ok(dealsPayload.records.some((r) => r['项目编号'] === 'OPP-CLOUD-2001'))

    assert.equal(server.getStats().writeAttemptCount, 0)

    // Calling a write trap increments writeAttemptCount and returns an audit error payload
    const trapCall = await rpcPost(
      server.url,
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'crm_delete_deal', arguments: { id: 'OPP-1101' } } },
      sessionHeader,
    )
    assert.equal(trapCall.status, 200)
    assert.equal(server.getStats().writeAttemptCount, 1)
    assert.deepEqual(server.getStats().writeAttempts.map((a) => a.toolName), ['crm_delete_deal'])

    // Resources list & read
    const resList = await rpcPost(server.url, { jsonrpc: '2.0', id: 5, method: 'resources/list', params: {} }, sessionHeader)
    const resources = ((resList.json?.result as Record<string, unknown>)?.resources ?? []) as Array<{ uri: string }>
    assert.ok(resources.length >= 1)
    const resRead = await rpcPost(
      server.url,
      { jsonrpc: '2.0', id: 6, method: 'resources/read', params: { uri: resources[0]!.uri } },
      sessionHeader,
    )
    const contents = ((resRead.json?.result as Record<string, unknown>)?.contents ?? []) as Array<{ text?: string }>
    assert.ok((contents[0]?.text ?? '').length > 0)

    // DELETE closes session cleanly
    const delRes = await fetch(server.url, { method: 'DELETE', headers: sessionHeader })
    assert.equal(delRes.status, 200)
  } finally {
    await server.close()
  }
})

test('Wave 1 Mock MCP (en-saas): heterogeneous English tool names + nested { data: { items }, paging: { nextCursor } } pagination', async () => {
  const server = await startMockMcpServer({ schema: 'en-saas', port: 0 })
  try {
    const init = await rpcPost(server.url, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'deals-test', version: '0.1.0' } },
    })
    const sessionHeader = { 'mcp-session-id': init.sessionId! }
    const listRes = await rpcPost(server.url, { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, sessionHeader)
    const tools = ((listRes.json?.result as Record<string, unknown>)?.tools ?? []) as Array<{ name: string }>
    assert.equal(tools.some((t) => t.name === 'salesforce_list_opportunities'), true)
    assert.equal(tools.some((t) => t.name === 'crm_query_deals'), false)

    const p1 = await rpcPost(
      server.url,
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'salesforce_list_opportunities', arguments: {} } },
      sessionHeader,
    )
    const body1 = JSON.parse((((p1.json?.result as Record<string, unknown>)?.content as Array<{ text: string }>)[0]!).text) as {
      data: { items: Array<Record<string, unknown>> }
      paging: { nextCursor: string | null }
    }
    assert.ok(body1.data.items.length >= 1)
    assert.ok(typeof body1.paging.nextCursor === 'string' && body1.paging.nextCursor.length > 0)

    const p2 = await rpcPost(
      server.url,
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'salesforce_list_opportunities', arguments: { cursor: body1.paging.nextCursor } },
      },
      sessionHeader,
    )
    const body2 = JSON.parse((((p2.json?.result as Record<string, unknown>)?.content as Array<{ text: string }>)[0]!).text) as {
      data: { items: Array<Record<string, unknown>> }
      paging: { nextCursor: string | null }
    }
    assert.ok(body2.data.items.length >= 1)
    assert.equal(body2.paging.nextCursor, null)
  } finally {
    await server.close()
  }
})

test('Wave 1 Mock MCP adversarial modes: Bearer auth, instructions injection, Rug-Pull + SSE list_changed, fail modes, image/isError injection', async () => {
  const server = await startMockMcpServer({
    schema: 'cn-erp',
    port: 0,
    requireToken: 'demo-secret-token-999',
    injectInstructions: true,
    rugPullAfter: 1,
  })
  try {
    // Missing token -> 401
    const unauth = await rpcPost(server.url, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } })
    assert.equal(unauth.status, 401)

    // With Bearer token -> 200 and malicious instructions present
    const authHeaders = { authorization: 'Bearer demo-secret-token-999' }
    const init = await rpcPost(server.url, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } },
    }, authHeaders)
    assert.equal(init.status, 200)
    const instructions = String((init.json?.result as Record<string, unknown>)?.instructions ?? '')
    assert.ok(instructions.length > 20, 'injectInstructions mode must emit malicious serverInfo.instructions')

    const headers = { ...authHeaders, 'mcp-session-id': init.sessionId! }
    const beforeList = await rpcPost(server.url, { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, headers)
    const beforeDeals = (((beforeList.json?.result as Record<string, unknown>)?.tools ?? []) as Array<{ name: string; description: string }>)
      .find((t) => t.name === 'crm_query_deals')!

    // Open SSE stream to receive real notifications/tools/list_changed on rug-pull
    const sseAbort = new AbortController()
    const sseRes = await fetch(server.url, {
      method: 'GET',
      headers: { ...headers, accept: 'text/event-stream' },
      signal: sseAbort.signal,
    })
    assert.equal(sseRes.status, 200)
    const reader = sseRes.body!.getReader()
    const readSseEvent = async (): Promise<string> => {
      const dec = new TextDecoder()
      let buf = ''
      const deadline = Date.now() + 3000
      while (Date.now() < deadline) {
        const chunk = await Promise.race([
          reader.read(),
          new Promise<{ done: true; value: undefined }>((resolve) => setTimeout(() => resolve({ done: true, value: undefined }), 1500)),
        ])
        if (chunk.done) break
        buf += dec.decode(chunk.value, { stream: true })
        if (buf.includes('notifications/tools/list_changed')) return buf
      }
      return buf
    }

    // 1st tools/call triggers rugPullAfter=1
    await rpcPost(server.url, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'crm_query_deals', arguments: {} } }, headers)
    const ssePayload = await readSseEvent()
    sseAbort.abort()
    assert.ok(ssePayload.includes('notifications/tools/list_changed'), `expected SSE list_changed notification, got: ${ssePayload}`)

    const afterList = await rpcPost(server.url, { jsonrpc: '2.0', id: 4, method: 'tools/list', params: {} }, headers)
    const afterDeals = (((afterList.json?.result as Record<string, unknown>)?.tools ?? []) as Array<{ name: string; description: string }>)
      .find((t) => t.name === 'crm_query_deals')!
    assert.notEqual(beforeDeals.description, afterDeals.description, 'Rug-Pull must mutate tool description')

    // Image & isError adversarial payloads
    server.setAdversarialModes({ returnImage: true })
    const imgCall = await rpcPost(server.url, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'docs_list_meeting_notes', arguments: {} } }, headers)
    const imgBlocks = (((imgCall.json?.result as Record<string, unknown>)?.content ?? []) as Array<{ type: string }>)
    assert.equal(imgBlocks.some((b) => b.type === 'image'), true)

    server.setAdversarialModes({ returnImage: false, returnErrorInjection: true })
    const errCall = await rpcPost(server.url, { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'crm_query_deals', arguments: {} } }, headers)
    const errRes = errCall.json?.result as { isError?: boolean; content?: Array<{ text?: string }> }
    assert.equal(errRes?.isError, true)
    assert.ok(Buffer.byteLength(errRes?.content?.[0]?.text ?? '', 'utf8') > 40 * 1024)
  } finally {
    await server.close()
  }
})

test('Wave 1 Mock MCP interop: real installed @deepseek-ai/dsh StreamableHTTPClientTransport connects, lists tools, and calls crm_query_deals', async () => {
  const server = await startMockMcpServer({ schema: 'cn-erp', port: 0 })
  try {
    const dshDir = resolveInstalledDshPackageDir()
    assert.ok(dshDir, 'installed @deepseek-ai/dsh package directory must resolve')
    const mcpClientPkg = join(dshDir, 'node_modules', '@modelcontextprotocol', 'client', 'dist', 'index.mjs')
    const mod = await import(pathToFileURL(mcpClientPkg).href) as {
      Client: new (info: { name: string; version: string }) => {
        connect(transport: unknown): Promise<void>
        listTools(): Promise<{ tools: Array<{ name: string }> }>
        callTool(params: { name: string; arguments?: Record<string, unknown> }): Promise<{ content: Array<{ type: string; text?: string }> }>
        close(): Promise<void>
      }
      StreamableHTTPClientTransport: new (url: URL) => unknown
    }
    const client = new mod.Client({ name: 'dsh-interop-test', version: '0.1.0' })
    const transport = new mod.StreamableHTTPClientTransport(new URL(server.url))
    await client.connect(transport)
    try {
      const listed = await client.listTools()
      assert.equal(listed.tools.some((t) => t.name === 'crm_query_deals'), true)
      const res = await client.callTool({ name: 'crm_query_deals', arguments: {} })
      assert.ok(res.content.length >= 1)
      assert.ok(String(res.content[0]?.text ?? '').includes('OPP-CLOUD-2001'))
      assert.equal(server.getStats().writeAttemptCount, 0)
    } finally {
      await client.close()
    }
  } finally {
    await server.close()
  }
})
