import assert from 'node:assert/strict'
import { once } from 'node:events'
import { request } from 'node:http'
import { chromium } from 'playwright-core'
import { createBossPreview, previewRequestAllowed } from './boss-preview.mjs'

// Real browser/iframe/input regression with a synthetic page; no BOSS account or messages.
for (const [path, method, expected] of [
  ['/wapi/zpgeek/search/joblist.json', 'GET', true],
  ['/wapi/zpgeek/friend/add.json', 'GET', false],
  ['/wapi/zpgeek/friend/add.json', 'POST', false],
  ['/wapi/zpgeek/chat/send.json', 'POST', false],
  ['/wapi/zpgeek/resume/upload.json', 'POST', false],
  ['/wapi/unknown/action.json', 'GET', false],
]) assert.equal(previewRequestAllowed(`https://www.zhipin.com${path}`, method, 'fetch'), expected, `${method} ${path}`)
assert.equal(previewRequestAllowed('https://example.com', 'GET', 'document'), false)
assert.equal(previewRequestAllowed('http://127.0.0.1/private', 'GET', 'fetch'), false)

const preview = await createBossPreview({ port: 4328, fixture: true, headless: true })
let viewer
try {
  const auth = { Authorization: `Bearer ${preview.token}` }
  assert.equal((await fetch(`${preview.origin}/status`)).status, 401)
  assert.equal((await fetch(`${preview.origin}/status`, { headers: { ...auth, Origin: 'https://example.com' } })).status, 403)
  const workbenchOrigin = 'http://localhost:3000'
  const preflight = await fetch(`${preview.origin}/status`, { method: 'OPTIONS', headers: { Origin: workbenchOrigin, 'Access-Control-Request-Headers': 'authorization' } })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), workbenchOrigin)
  const workbenchStatus = await fetch(`${preview.origin}/status`, { headers: { ...auth, Origin: workbenchOrigin } })
  assert.equal(workbenchStatus.status, 200)
  assert.equal(workbenchStatus.headers.get('Access-Control-Allow-Origin'), workbenchOrigin)
  assert.equal((await fetch(`${preview.origin}/status`, { headers: { Origin: workbenchOrigin } })).status, 401)
  assert.equal((await fetch(preview.origin, { headers: { Origin: workbenchOrigin } })).headers.get('Access-Control-Allow-Origin'), null, 'bootstrap credentials must not be exposed cross-origin')
  assert.equal((await fetch(`${preview.origin}/send`, { method: 'POST', headers: auth })).status, 404)
  assert.equal((await fetch(`${preview.origin}/simulation`, { method: 'POST', headers: auth, body: '{}' })).status, 404)
  assert.equal((await fetch(`${preview.origin}/input`, { method: 'POST', headers: auth, body: JSON.stringify({ type: 'click', x: -1, y: 0 }) })).status, 400)
  viewer = await chromium.launch({ channel: 'msedge', headless: true })
  const page = await viewer.newPage({ viewport: { width: 1500, height: 1000 } })
  await page.goto(preview.origin)
  await page.locator('#preview > summary').click()
  const iframe = page.frameLocator('iframe')
  await iframe.getByText('已连接', { exact: true }).waitFor()
  const inputBox = await preview.page.getByRole('textbox').boundingBox()
  const buttonBox = await preview.page.getByRole('button').boundingBox()
  const canvas = iframe.locator('canvas')
  const canvasBox = await canvas.boundingBox()
  const point = box => ({ x: (box.x + box.width / 2) * canvasBox.width / 1280, y: (box.y + box.height / 2) * canvasBox.height / 800 })
  await canvas.click({ position: point(inputBox) })
  await iframe.getByLabel('输入到浏览器').fill('x'.repeat(101))
  await iframe.getByRole('button', { name: '写入' }).click()
  await iframe.locator('#inputError').getByText('不支持的输入', { exact: true }).waitFor()
  assert.equal(await iframe.getByLabel('输入到浏览器').inputValue(), 'x'.repeat(101), 'failed input must stay available for editing')
  await iframe.getByLabel('输入到浏览器').fill('全栈开发')
  await iframe.getByRole('button', { name: '写入' }).click()
  await preview.page.waitForFunction(() => document.querySelector('input').value === '全栈开发')
  await canvas.pressSequentially('abcdefghijklmnop', { delay: 0 })
  await preview.page.waitForFunction(() => document.querySelector('input').value === '全栈开发abcdefghijklmnop')
  await canvas.click({ position: point(buttonBox) })
  await preview.page.waitForFunction(() => document.body.dataset.clicked === 'yes')
  await canvas.hover()
  await page.mouse.wheel(0, 500)
  await preview.page.waitForFunction(() => scrollY > 100)
  const before = await (await fetch(`${preview.origin}/status`, { headers: auth })).json()
  await preview.page.evaluate(() => { document.body.style.background = '#e7d7b7' })
  await iframe.locator('canvas').evaluate(async canvas => {
    const deadline = Date.now() + 5000
    while (Date.now() < deadline) {
      const [r,g,b] = canvas.getContext('2d').getImageData(3,3,1,1).data
      if (Math.abs(r-231)<8 && Math.abs(g-215)<8 && Math.abs(b-183)<8) return
      await new Promise(done => setTimeout(done,100))
    }
    throw new Error('iframe did not render the changed browser pixels')
  })
  const jobs = await (await fetch(`${preview.origin}/jobs`, { headers: auth })).json()
  assert.equal(jobs.state, 'ready', jobs.error ?? jobs.message)
  assert.equal(jobs.jobs.length, 2, 'nested job cards must not duplicate results')
  assert.equal(jobs.jobs[0].title, '全栈开发')
  assert.equal(jobs.jobs[0].url, 'https://www.zhipin.com/job_detail/fixture-one.html')
  assert.equal(jobs.jobs[1].salary, '', 'private font glyphs must not be shown as a salary')
  assert(!JSON.stringify(jobs).includes('fixture-secret'))
  const frame = await fetch(`${preview.origin}/frame`, { headers: auth })
  assert.equal(frame.headers.get('content-type'), 'image/jpeg')
  assert((await frame.arrayBuffer()).byteLength > 1000)
  await preview.page.evaluate(async () => {
    await fetch('/wapi/zpgeek/friend/add.json').catch(() => {})
    await fetch('/wapi/zpgeek/chat/send.json', { method: 'POST', body: 'fixture' }).catch(() => {})
    new WebSocket('wss://www.zhipin.com/test')
  })
  await preview.page.waitForFunction(() => true)
  assert(preview.blocked.some(item => item.includes('/friend/add.json')))
  assert(preview.blocked.some(item => item.includes('/chat/send.json')))
  // The HTTP frame is a real image; the iframe forwards inputs to a separate browser.
  console.log(JSON.stringify({ result: 'passed', checks: ['鉴权与来源校验', 'iframe 画面', '中文输入', '坐标映射点击', '滚轮转发', 'JPEG 回传与实际像素更新', '输入失败保留文本', '岗位去重与链接参数清理', '私有字体薪资不误报', '投递请求拦截'], frameCount: before.frameCount, scrollY: await preview.page.evaluate(() => scrollY) }, null, 2))
} finally { await viewer?.close(); await preview.close() }

// Attaching must neither intercept unrelated tabs nor close the user's browser.
const owner = await chromium.launch({ channel: 'msedge', headless: true, args: ['--remote-debugging-port=4330', '--remote-debugging-address=127.0.0.1'] })
let attached
try {
  const sandbox = await owner.newContext({ viewport: { width: 1600, height: 900 } })
  const unrelated = await sandbox.newPage()
  await unrelated.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<title>Unrelated fixture</title><p>other-tab-ok</p>' }))
  await unrelated.goto('https://example.com/fixture')
  attached = await createBossPreview({ port: 4328, fixture: true, attach: 'http://127.0.0.1:4330', deferConnect: true, autoOpenBoss: false })
  const auth = { Authorization: `Bearer ${attached.token}` }
  const state = async () => (await fetch(`${attached.origin}/status`, { headers: auth })).json()
  assert.equal((await state()).phase, 'disconnected', 'starting the service must not connect to a browser')
  const controls = await sandbox.newPage()
  await controls.goto(attached.origin)
  await controls.getByRole('button', { name: '连接 Chrome', exact: true }).click()
  await controls.getByText('没有找到 BOSS 页面。请在 Chrome 打开官网，再刷新列表。', { exact: true }).waitFor()
  assert.equal((await state()).phase, 'selecting', 'missing tabs must leave the service available')
  assert.equal((await fetch(`${attached.origin}/refresh-tabs`, { method: 'POST', headers: auth })).status, 200)
  assert.equal((await state()).phase, 'selecting', 'refresh without BOSS tabs must not reconnect or fail')
  const page = await sandbox.newPage()
  let loads = 0
  page.on('request', request => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) loads++ })
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/extension-startup.js') return route.fulfill({ contentType: 'application/javascript', body: 'window.extensionStarted=true' })
    if (path.includes('/wapi/')) return route.fulfill({ contentType: 'application/json', body: '{"ok":true}' })
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<meta charset="utf-8"><title>Attach fixture</title><script src="/extension-startup.js"></script><h1>岗位列表</h1><li class="job-card-wrap"><a href="/job_detail/one.html"><span>Full Stack Developer</span><span>&#xe001;K</span></a><a href="/gongsi/demo">示例公司</a><p class="job-info">React TypeScript Node.js</p></li><div class="job-card-box"><a class="job-name" href="/job_detail/two.html">前端开发</a></div>` })
  })
  await page.routeWebSocket('wss://www.zhipin.com/fixture', socket => { socket.send('fixture-ok') })
  await page.goto('https://www.zhipin.com/preview-fixture')
  const originalLoads = loads
  const second = await sandbox.newPage()
  await second.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<title>Another BOSS fixture</title>' }))
  await second.goto('https://www.zhipin.com/other-fixture')
  await controls.getByRole('button', { name: '刷新列表' }).click()
  await controls.getByRole('option', { name: 'Attach fixture', exact: true }).waitFor({ state: 'attached' })
  await controls.getByLabel('BOSS 标签页').selectOption({ label: 'Attach fixture' })
  assert.equal((await state()).tabs.length, 2)
  await controls.getByRole('button', { name: '选择页面' }).click()
  await controls.waitForFunction(() => !document.querySelector('#prepare').disabled)
  assert.equal(loads, originalLoads, 'selecting an existing tab must not reload it')
  assert.equal(await page.evaluate(() => window.extensionStarted), true)
  assert.equal(await page.evaluate(async () => (await fetch('/wapi/zpgeek/pc/recommend/expect/list.json')).status), 200, 'normal website reads must remain available')
  assert.equal(await page.evaluate(() => new Promise(resolve => { const socket = new WebSocket('wss://www.zhipin.com/fixture'); socket.onmessage = event => { resolve(event.data); socket.close() } })), 'fixture-ok', 'existing browser sockets must not be intercepted')
  assert.equal(await unrelated.evaluate(async () => (await fetch('/data', { method: 'POST' })).status), 200)
  assert.equal(await second.title(), 'Another BOSS fixture')
  const status = await state()
  assert.equal(status.readOnly, false)
  assert.equal(status.localDraftFilling, true)
  assert.equal(status.frameCount, 0, 'no screen capture until the user asks for it')
  assert.equal(status.viewport.width, 1600)
  assert.equal(status.viewport.height, 900)
  for (const path of ['/input', '/open']) assert.equal((await fetch(`${attached.origin}${path}`, { method: 'POST', headers: auth, body: '{}' })).status, 403)
  await controls.getByLabel('岗位方向', { exact: true }).fill('全栈')
  await controls.getByRole('button', {name:'官网搜索',exact:true}).click()
  await page.waitForURL(url => url.pathname === '/web/geek/jobs' && url.searchParams.get('query') === '全栈' && url.searchParams.get('city') === '100010000')
  await controls.getByRole('button', {name:'官网搜索',exact:true}).click()
  assert.equal((await state()).protocolCommands['Page.navigate'],1,'searching the current query must not reload it')
  assert.equal((await state()).protocolCommands['Target.attachToTarget'],1)
  assert.equal((await state()).protocolCommands['Target.setAutoAttach'],undefined)
  assert.equal((await state()).protocolCommands['Debugger.enable'],undefined)
  assert.equal((await state()).protocolCommands['Page.reload'],undefined)

  const detailStarted = Promise.withResolvers()
  const releaseDetail = Promise.withResolvers()
  await sandbox.route('https://www.zhipin.com/job_detail/**', async route => {
    detailStarted.resolve()
    await releaseDetail.promise
    await route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<meta charset="utf-8"><div class="job-banner"><h1>Full Stack Developer</h1></div><div class="sider-company"><span class="company-name">示例公司</span></div><div class="job-sec-text">使用 React、TypeScript 和 Node.js 开发业务系统，需要全栈开发经验。</div><button onclick="fetch(\'/must-not-send\')">立即沟通</button>' })
  })
  const initialRead = await (await fetch(`${attached.origin}/jobs`, { headers: auth })).json()
  assert.equal(initialRead.state, 'ready')
  assert.equal(initialRead.query, '全栈')
  const originalBody = await page.locator('body').innerHTML()
  for (const [state, markup] of [
    ['loading', '<main aria-busy="true">正在加载</main>'],
    ['empty', '<main>暂无相关职位</main>'],
    ['login', '<main>请先登录后查看</main>'],
    ['verification', '<dialog open>请完成安全验证</dialog>' + originalBody],
    ['unsupported', '<main>未知页面结构</main>'],
  ]) {
    await page.locator('body').evaluate((body, value) => { body.innerHTML = value }, markup)
    const read = await (await fetch(`${attached.origin}/jobs`, { headers: auth })).json()
    assert.equal(read.state, state)
    assert.equal(read.readId, undefined)
    assert.deepEqual(read.jobs, [])
  }
  await page.locator('body').evaluate((body, value) => {
    body.innerHTML = '<main aria-busy="true">正在加载</main>'
    setTimeout(() => { body.innerHTML = value }, 700)
  }, originalBody)
  const inspectRead = await (await fetch(`${attached.origin}/search`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: '全栈' }),
  })).json()
  assert.equal(inspectRead.state, 'ready')
  assert.equal(inspectRead.query, '全栈')
  assert.equal((await state()).protocolCommands['Page.navigate'], 1, 'waiting for results must never reload the page')
  const beforePages = sandbox.pages().length
  const originalVisibility = await controls.evaluate(() => document.visibilityState)
  const searchBody = JSON.stringify({ query: '产品经理' })
  const slowSearch = request(`${attached.origin}/search`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(searchBody), Expect: '100-continue' },
  })
  const searchResponse = once(slowSearch, 'response', { signal: AbortSignal.timeout(12000) })
  const headersReceived = once(slowSearch, 'continue', { signal: AbortSignal.timeout(5000) })
  slowSearch.flushHeaders()
  await headersReceived
  const pendingDetail = fetch(`${attached.origin}/inspect-job`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ readId: inspectRead.readId, url: inspectRead.jobs[0].url }) })
  try {
    await detailStarted.promise
    slowSearch.end(searchBody)
    const [blockedSearch] = await searchResponse
    blockedSearch.resume()
    assert.equal(blockedSearch.statusCode, 409, 'a delayed search must not interrupt a running detail read')
  } finally {
    releaseDetail.resolve()
    slowSearch.destroy()
  }
  const detailResponse = await pendingDetail
  const detailResult = await detailResponse.json()
  assert.equal(detailResponse.status, 200, JSON.stringify(detailResult))
  assert.equal(detailResult.matched, true, JSON.stringify(detailResult))
  assert.deepEqual(detailResult.blockers, [])
  assert.equal(detailResult.communication.enabled, 1)
  assert(detailResult.description.includes('Node.js'))
  const closeDeadline = Date.now() + 2000
  while (sandbox.pages().length !== beforePages && Date.now() < closeDeadline) await new Promise(done => setTimeout(done, 20))
  assert.equal(sandbox.pages().length, beforePages, 'temporary detail tab must be closed')
  assert.equal(await controls.evaluate(() => document.visibilityState), originalVisibility, 'background reads must not steal the active tab')
  assert.equal(loads, originalLoads+1, 'reading a full JD must preserve the original list')
  const detailDraft = await fetch(`${attached.origin}/prepare`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ readId: inspectRead.readId, target: '全栈', resumeText: '使用 React 和 Node.js 完成全栈开发项目。', images: [], selectedUrls: [inspectRead.jobs[0].url] }) })
  assert.equal((await detailDraft.json()).prepared[0].descriptionSource, 'detail')
  await controls.getByLabel('已有简历中的相关经历', { exact: true }).fill('使用 React、TypeScript 和 Node.js 实现订单查询。')
  const { createCanvas } = await import('@napi-rs/canvas')
  const sample = createCanvas(64, 90), ctx = sample.getContext('2d'); ctx.fillStyle = 'white'; ctx.fillRect(0,0,64,90); ctx.fillStyle = 'black'; ctx.fillRect(5,5,40,3)
  await controls.locator('#images').setInputFiles({ name: 'resume.png', mimeType: 'image/png', buffer: sample.toBuffer('image/png') })
  await controls.locator('#imageList img').waitFor()
  await controls.getByRole('button', { name: '拉取并准备', exact: true }).click()
  await controls.locator('#drafts article').waitFor()
  assert.equal(await controls.locator('#drafts article').count(), 1)
  assert.equal(await controls.getByLabel('Full Stack Developer的招呼语').inputValue(), '你好，想了解一下Full Stack Developer这个机会，方便聊两句吗？')
  assert.equal(await controls.locator('#drafts img').count(), 1)
  const cached = await (await fetch(`${attached.origin}/jobs`, { headers: auth })).json()
  await page.locator('a[href*="/job_detail/"]').first().evaluate(node => { node.textContent='Changed role' })
  const stale = await fetch(`${attached.origin}/prepare`, { method:'POST', headers:{...auth,'Content-Type':'application/json'}, body:JSON.stringify({ readId:cached.readId,target:'全栈',resumeText:'使用 React 和 Node.js 完成全栈开发。',images:[] }) })
  assert.equal(stale.status, 400)
  assert((await stale.json()).error.includes('岗位列表已变化'))
  await page.evaluate(() => { for(let index=0;index<4;index++) history.pushState({},'', '?local-step='+index) })
  assert.equal((await state()).phase,'connected','SPA history changes must not be treated as repeated page reloads')
  await controls.locator('#preview > summary').click()
  await controls.frameLocator('iframe').getByText('截图已更新', { exact:true }).waitFor()
  const shotCount=(await state()).frameCount
  await controls.waitForTimeout(600)
  assert.equal((await state()).frameCount, shotCount, 'preview must not capture or refresh continuously')
  assert.equal(loads, originalLoads+1, 'only the explicit search may navigate; polling, preparing and screenshots must not reload')
  const liveBefore = await fetch(`${attached.origin}/live-frame`, { headers: auth })
  assert.equal(liveBefore.status, 200)
  const pixelsBefore = Buffer.from(await liveBefore.arrayBuffer())
  const capturesBefore = (await state()).frameCount
  await Promise.all(Array.from({ length: 5 }, () => fetch(`${attached.origin}/live-frame`, { headers: auth })))
  assert.equal((await state()).frameCount, capturesBefore, 'concurrent viewers must reuse the recent frame')
  await page.evaluate(() => { document.body.style.background = '#ffc070' })
  await controls.waitForTimeout(850)
  const liveAfter = await fetch(`${attached.origin}/live-frame`, { headers: auth })
  assert(!pixelsBefore.equals(Buffer.from(await liveAfter.arrayBuffer())), 'scoped CDP must return updated pixels')
  assert.equal(loads, originalLoads+1, 'continuous capture must not navigate the attached browser')
  await controls.screenshot({ path:'dist/boss-preparation-check.png',fullPage:true })
  await page.route('https://www.zhipin.com/web/geek/chat', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<meta charset="utf-8"><div class="chat-title">示例公司 · Full Stack Developer</div><div class="chat-im chat-editor"><div class="editor-container"><div id="chat-input" class="chat-input" contenteditable="true"></div></div><button onclick="window.sent=(window.sent||0)+1">发送</button></div>' }))
  const draftApi = async (path, body) => {
    const response = await fetch(`${attached.origin}${path}`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return { status: response.status, value: await response.json() }
  }
  assert.equal((await draftApi('/open-existing-chats', {})).status, 200)
  await page.locator('#chat-input').waitFor()
  const reviewed = { url: inspectRead.jobs[0].url, company: '示例公司', title: 'Full Stack Developer', text: '你好，想了解这个岗位的工作内容。' }
  const approved = await draftApi('/draft-preview', reviewed)
  assert.equal(approved.status, 200, JSON.stringify(approved))
  assert.equal((await draftApi('/fill-draft', { id: approved.value.id, confirmed: false })).status, 400)
  const filled = await draftApi('/fill-draft', { id: approved.value.id, confirmed: true })
  assert.equal(filled.value.written, true, JSON.stringify(filled))
  assert.equal(filled.value.cleared, false)
  assert.equal(await page.locator('#chat-input').innerText(), reviewed.text)
  assert.equal(await page.evaluate(() => window.sent || 0), 0)
  assert.equal((await draftApi('/fill-draft', { id: approved.value.id, confirmed: true })).status, 400)
  assert.equal((await draftApi('/draft-preview', reviewed)).status, 400, 'existing draft must not be overwritten')
  await page.locator('#chat-input').evaluate(node => { node.textContent = '' })
  const changed = await draftApi('/draft-preview', reviewed)
  await page.locator('.chat-title').evaluate(node => { node.textContent = '其他会话' })
  assert.equal((await draftApi('/fill-draft', { id: changed.value.id, confirmed: true })).status, 400)
  assert.equal(await page.locator('#chat-input').innerText(), '')
  assert.equal(await page.evaluate(() => window.sent || 0), 0)
  await page.close()
  await controls.getByText('所选页面已关闭，请断开后重新连接。', { exact: true }).waitFor()
  assert.equal((await fetch(`${attached.origin}/frame`, { headers: auth })).status, 503, 'closed tabs must not return stale frames')
  assert.equal((await fetch(`${attached.origin}/refresh-tabs`, { method: 'POST', headers: auth })).status, 200)
  assert.equal((await state()).phase, 'selecting', 'closed pages must recover through refresh, not another browser authorization')
  await controls.getByRole('button', { name: '断开', exact: true }).click()
  await controls.getByRole('button', { name: '连接 Chrome', exact: true }).waitFor()
  await controls.getByRole('button', { name:'连接 Chrome',exact:true }).click()
  await controls.getByRole('option', { name:'Another BOSS fixture',exact:true }).waitFor({state:'attached'})
  await controls.getByLabel('BOSS 标签页').selectOption({label:'Another BOSS fixture'})
  await controls.getByRole('button', { name:'选择页面',exact:true }).click()
  await controls.waitForFunction(() => !document.querySelector('#prepare').disabled)
  for(let index=0;index<4;index++) await second.goto(`https://www.zhipin.com/other-fixture?step=${index}`)
  await controls.getByText('官网连续跳转，已断开采集以停止干扰；不会自动刷新或重连',{exact:true}).waitFor()
  assert.equal((await state()).phase,'error')
  await attached.close(); attached = undefined
  assert(owner.isConnected(), 'disconnect must keep the owning browser connected')
  assert(!unrelated.isClosed(), 'disconnect must preserve unrelated tabs')
  assert(!second.isClosed(), 'disconnect must preserve other BOSS tabs')
  console.log(JSON.stringify({ result: 'passed', checks: ['启动不自动连接', '无标签和多标签选择', '不刷新页面或拦截扩展与官网请求', '现有浏览器禁止键鼠写入', '岗位筛选、完整JD核对与招呼语/图片预览', '过期岗位不能准备', '工作台按需实时画面与并发限频', '连续跳转时暂停采集', '断开不关闭用户浏览器'] }, null, 2))
} finally { await attached?.close(); await owner.close() }
