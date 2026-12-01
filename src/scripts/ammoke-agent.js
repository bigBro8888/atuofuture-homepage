/** 安墨客智能体：引导式 mock（会议 / 访客 / 会议室状态） */

const ROOMS = [
  { id: 'a301', name: 'A301 大会议室', seats: 12 },
  { id: 'b206', name: 'B206 研讨间', seats: 6 },
  { id: 'c110', name: 'C110 董事会议室', seats: 16 },
  { id: 'd088', name: 'D088 开放洽谈区', seats: 4 },
]

const ROOM_STATUS = {
  a301: { status: 'busy', current: '产品周会 · 至 16:30', next: '17:00 客户演示' },
  b206: { status: 'free', current: '空闲', next: '今天 18:00 无排期' },
  c110: { status: 'busy', current: '董事会 · 至 15:45', next: '明天 09:30 战略会' },
  d088: { status: 'free', current: '空闲', next: '今天 14:00–15:00 面试' },
}

const TIME_SLOTS = [
  { id: 'today-pm', label: '今天下午 15:00–16:00' },
  { id: 'today-eve', label: '今天傍晚 17:00–18:00' },
  { id: 'tmr-am', label: '明天上午 10:00–11:00' },
  { id: 'tmr-pm', label: '明天下午 14:00–15:00' },
]

const VISIT_REASONS = [
  { id: 'meeting', label: '参加会议' },
  { id: 'demo', label: '产品演示' },
  { id: 'interview', label: '面试交流' },
  { id: 'other', label: '商务拜访' },
]

const INTENTS = [
  { id: 'meeting', label: '发起会议', hint: '几步建好一场会议' },
  { id: 'visitor', label: '邀请访客', hint: '快速发出访客邀约' },
  { id: 'room', label: '会议室状态', hint: '看看哪间可用' },
]

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function roomLabel(id) {
  return ROOMS.find((item) => item.id === id)?.name || id
}

function timeLabel(id) {
  return TIME_SLOTS.find((item) => item.id === id)?.label || id
}

function reasonLabel(id) {
  return VISIT_REASONS.find((item) => item.id === id)?.label || id
}

function mockMeetingCode() {
  return `MTG-${Date.now().toString(36).toUpperCase().slice(-6)}`
}

function mockInviteCode() {
  return `INV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
}

function createState() {
  return {
    intent: '',
    step: 'intent',
    draft: {},
    awaitingText: '',
    messages: [],
  }
}

export function initAmmokeAgent() {
  const root = document.getElementById('ammoke-agent-root')
  if (!root) return

  let state = createState()

  root.innerHTML = `
    <section class="ammoke-agent__shell">
      <header class="ammoke-agent__head">
        <div class="ammoke-agent__brand">
          <p>ANMOKE AGENT</p>
          <h1>安墨客智能体</h1>
        </div>
        <button type="button" class="ammoke-agent__reset" data-ammoke-reset>重新开始</button>
      </header>
      <div class="ammoke-agent__stream" data-ammoke-stream aria-live="polite"></div>
      <div class="ammoke-agent__composer">
        <p class="ammoke-agent__hint" data-ammoke-hint>选择一个能力开始，或直接输入你想做的事。</p>
        <form class="ammoke-agent__composer-row" data-ammoke-form>
          <input type="text" name="message" data-ammoke-input placeholder="例如：帮我约明天下午的会" autocomplete="off" />
          <button type="submit" data-ammoke-send>发送</button>
        </form>
      </div>
    </section>
  `

  const stream = root.querySelector('[data-ammoke-stream]')
  const hint = root.querySelector('[data-ammoke-hint]')
  const form = root.querySelector('[data-ammoke-form]')
  const input = root.querySelector('[data-ammoke-input]')
  const sendBtn = root.querySelector('[data-ammoke-send]')

  function setComposerEnabled(enabled, placeholder = '') {
    input.disabled = !enabled
    sendBtn.disabled = !enabled
    if (placeholder) input.placeholder = placeholder
  }

  function pushMessage(role, content, extras = null) {
    state.messages.push({ role, content, extras })
    render()
  }

  function startWelcome() {
    state = createState()
    pushMessage(
      'assistant',
      '你好，我是安墨客智能体。\n可以带你快速发起会议、邀请访客，或查看会议室状态。先选一件事开始吧。',
      { chips: INTENTS.map((item) => ({ value: `intent:${item.id}`, label: item.label })) },
    )
    hint.textContent = '选择一个能力开始，或直接输入你想做的事。'
    setComposerEnabled(true, '例如：帮我约明天下午的会')
  }

  function renderExtras(extras) {
    if (!extras) return ''
    const parts = []
    if (Array.isArray(extras.chips) && extras.chips.length) {
      parts.push(`
        <div class="ammoke-agent__chips">
          ${extras.chips
            .map(
              (chip) => `
            <button type="button" class="ammoke-agent__chip" data-ammoke-action="${esc(chip.value)}">${esc(chip.label)}</button>`
            )
            .join('')}
        </div>`)
    }
    if (extras.form) {
      const field = extras.form
      parts.push(`
        <form class="ammoke-agent__form" data-ammoke-inline-form data-field="${esc(field.name)}">
          <label>
            ${esc(field.label)}
            <input type="${esc(field.type || 'text')}" name="${esc(field.name)}" placeholder="${esc(field.placeholder || '')}" ${field.optional ? '' : 'required'} />
          </label>
          <div class="ammoke-agent__form-actions">
            <button type="submit" class="ammoke-agent__primary">${esc(field.submit || '继续')}</button>
            ${
              field.optional
                ? `<button type="button" class="ammoke-agent__ghost" data-ammoke-action="${esc(field.skipAction || '')}">跳过</button>`
                : ''
            }
          </div>
        </form>`)
    }
    if (extras.card) {
      const card = extras.card
      parts.push(`
        <article class="ammoke-agent__card">
          <h3>${esc(card.title)}</h3>
          ${card.body ? `<p>${esc(card.body)}</p>` : ''}
          ${
            Array.isArray(card.lines) && card.lines.length
              ? `<ul>${card.lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>`
              : ''
          }
          ${
            Array.isArray(card.actions) && card.actions.length
              ? `<div class="ammoke-agent__chips">${card.actions
                  .map(
                    (action) => `
                <button type="button" class="ammoke-agent__chip" data-ammoke-action="${esc(action.value)}">${esc(action.label)}</button>`
                  )
                  .join('')}</div>`
              : ''
          }
        </article>`)
    }
    return parts.join('')
  }

  function render() {
    stream.innerHTML = state.messages
      .map((msg) => {
        const text = msg.content ? `<div class="ammoke-agent__bubble">${esc(msg.content)}</div>` : ''
        return `
          <div class="ammoke-agent__msg ammoke-agent__msg--${esc(msg.role)}">
            ${text}
            ${renderExtras(msg.extras)}
          </div>`
      })
      .join('')
    stream.scrollTop = stream.scrollHeight
  }

  function askMeetingTopic() {
    state.step = 'meeting-topic'
    state.awaitingText = 'topic'
    setComposerEnabled(true, '输入会议主题，例如：产品评审会')
    hint.textContent = '告诉我会议主题，或点下方示例。'
    pushMessage('assistant', '这场会议叫什么名字？', {
      chips: [
        { value: 'text:产品评审会', label: '产品评审会' },
        { value: 'text:客户演示', label: '客户演示' },
        { value: 'text:周例会', label: '周例会' },
      ],
      form: {
        name: 'topic',
        label: '会议主题',
        placeholder: '例如：季度业务复盘',
        submit: '下一步',
      },
    })
  }

  function askMeetingTime() {
    state.step = 'meeting-time'
    state.awaitingText = ''
    setComposerEnabled(false, '请选择时间段')
    hint.textContent = '点选一个时间段继续。'
    pushMessage('assistant', '想约在什么时候？', {
      chips: TIME_SLOTS.map((slot) => ({ value: `time:${slot.id}`, label: slot.label })),
    })
  }

  function askMeetingRoom(prefillRoom = '') {
    state.step = 'meeting-room'
    state.awaitingText = ''
    if (prefillRoom) state.draft.room = prefillRoom
    setComposerEnabled(false, '请选择会议室')
    hint.textContent = '选择一间会议室。'
    const chips = ROOMS.map((room) => ({
      value: `room:${room.id}`,
      label: `${room.name} · ${room.seats}人`,
    }))
    pushMessage(
      'assistant',
      prefillRoom ? `已为你预选 ${roomLabel(prefillRoom)}，也可换一间。` : '选一间会议室：',
      { chips },
    )
  }

  function askMeetingAttendees() {
    state.step = 'meeting-attendees'
    state.awaitingText = 'attendees'
    setComposerEnabled(true, '可选：填写参会人，多人用顿号分隔')
    hint.textContent = '参会人可跳过。'
    pushMessage('assistant', '需要加参会人吗？（可选）', {
      form: {
        name: 'attendees',
        label: '参会人',
        placeholder: '例如：张三、李四',
        optional: true,
        skipAction: 'skip:attendees',
        submit: '下一步',
      },
      chips: [{ value: 'skip:attendees', label: '跳过' }],
    })
  }

  function confirmMeeting() {
    state.step = 'meeting-confirm'
    state.awaitingText = ''
    setComposerEnabled(false, '请确认会议信息')
    hint.textContent = '确认后将生成 mock 会议号。'
    const { topic, time, room, attendees } = state.draft
    pushMessage('assistant', '请确认会议信息：', {
      card: {
        title: topic || '未命名会议',
        lines: [
          `时间：${timeLabel(time)}`,
          `会议室：${roomLabel(room)}`,
          `参会人：${attendees || '未填写'}`,
        ],
        actions: [
          { value: 'confirm:meeting', label: '确认创建' },
          { value: 'intent:meeting', label: '重来' },
        ],
      },
    })
  }

  function finishMeeting() {
    state.step = 'done'
    const code = mockMeetingCode()
    state.draft.code = code
    setComposerEnabled(false, '会话已完成')
    hint.textContent = '会议已创建（演示数据）。可重新开始或继续其他能力。'
    pushMessage('assistant', '会议已创建（演示）。', {
      card: {
        title: '创建成功',
        body: `会议号 ${code}`,
        lines: [
          `主题：${state.draft.topic}`,
          `时间：${timeLabel(state.draft.time)}`,
          `地点：${roomLabel(state.draft.room)}`,
          '真实下单接口稍后接入，当前为 mock。',
        ],
        actions: [
          { value: 'intent:visitor', label: '接着邀访客' },
          { value: 'intent:room', label: '看会议室' },
          { value: 'reset', label: '回到首页能力' },
        ],
      },
    })
  }

  function askVisitorName() {
    state.step = 'visitor-name'
    state.awaitingText = 'visitorName'
    setComposerEnabled(true, '输入访客姓名')
    hint.textContent = '填写访客姓名。'
    pushMessage('assistant', '访客怎么称呼？', {
      form: {
        name: 'visitorName',
        label: '访客姓名',
        placeholder: '例如：王女士',
        submit: '下一步',
      },
    })
  }

  function askVisitorPhone() {
    state.step = 'visitor-phone'
    state.awaitingText = 'visitorPhone'
    setComposerEnabled(true, '输入手机号')
    hint.textContent = '用于发送邀约（演示不会真发短信）。'
    pushMessage('assistant', '访客手机号是？', {
      form: {
        name: 'visitorPhone',
        label: '手机号',
        type: 'tel',
        placeholder: '例如：13800001111',
        submit: '下一步',
      },
    })
  }

  function askVisitorTime() {
    state.step = 'visitor-time'
    state.awaitingText = ''
    setComposerEnabled(false, '请选择到访时间')
    hint.textContent = '选择到访时段。'
    pushMessage('assistant', '预计什么时候到访？', {
      chips: TIME_SLOTS.map((slot) => ({ value: `visitTime:${slot.id}`, label: slot.label })),
    })
  }

  function askVisitorReason() {
    state.step = 'visitor-reason'
    state.awaitingText = ''
    setComposerEnabled(false, '请选择拜访事由')
    hint.textContent = '选择拜访事由。'
    pushMessage('assistant', '拜访事由是？', {
      chips: VISIT_REASONS.map((item) => ({ value: `reason:${item.id}`, label: item.label })),
    })
  }

  function confirmVisitor() {
    state.step = 'visitor-confirm'
    state.awaitingText = ''
    setComposerEnabled(false, '请确认邀约信息')
    hint.textContent = '确认后生成 mock 邀约码。'
    const { visitorName, visitorPhone, visitTime, reason } = state.draft
    pushMessage('assistant', '请确认访客邀约：', {
      card: {
        title: visitorName,
        lines: [
          `手机：${visitorPhone}`,
          `到访：${timeLabel(visitTime)}`,
          `事由：${reasonLabel(reason)}`,
        ],
        actions: [
          { value: 'confirm:visitor', label: '确认邀约' },
          { value: 'intent:visitor', label: '重来' },
        ],
      },
    })
  }

  function finishVisitor() {
    state.step = 'done'
    const code = mockInviteCode()
    state.draft.inviteCode = code
    setComposerEnabled(false, '会话已完成')
    hint.textContent = '邀约已生成（演示数据）。'
    pushMessage('assistant', '访客邀约已生成（演示）。', {
      card: {
        title: '邀约成功',
        body: `邀约码 ${code}`,
        lines: [
          `访客：${state.draft.visitorName}`,
          `链接：https://visitor.atuofuture.com/i/${code.toLowerCase()}`,
          '真实短信/通行授权稍后接入。',
        ],
        actions: [
          { value: 'intent:meeting', label: '发起会议' },
          { value: 'reset', label: '回到首页能力' },
        ],
      },
    })
  }

  function askRoomPick() {
    state.step = 'room-pick'
    state.awaitingText = ''
    setComposerEnabled(false, '请选择会议室')
    hint.textContent = '查看某一间会议室的当前状态。'
    pushMessage('assistant', '想看哪间会议室？', {
      chips: ROOMS.map((room) => ({ value: `status:${room.id}`, label: room.name })),
    })
  }

  function showRoomStatus(roomId) {
    state.step = 'done'
    state.draft.room = roomId
    const meta = ROOM_STATUS[roomId] || { status: 'free', current: '空闲', next: '暂无排期' }
    const busy = meta.status === 'busy'
    setComposerEnabled(false, '会话已完成')
    hint.textContent = '可在此房间发起会议，或查看其他房间。'
    pushMessage('assistant', `${roomLabel(roomId)} 当前状态：`, {
      card: {
        title: busy ? '使用中' : '空闲可用',
        body: meta.current,
        lines: [`下一场：${meta.next}`, `容量：${ROOMS.find((r) => r.id === roomId)?.seats || '-'} 人`],
        actions: [
          { value: `book:${roomId}`, label: '在此发起会议' },
          { value: 'intent:room', label: '看其他房间' },
          { value: 'reset', label: '回到首页能力' },
        ],
      },
    })
  }

  function beginIntent(intentId) {
    state.intent = intentId
    state.draft = {}
    state.awaitingText = ''
    const intent = INTENTS.find((item) => item.id === intentId)
    pushMessage('user', intent?.label || intentId)
    if (intentId === 'meeting') {
      askMeetingTopic()
      return
    }
    if (intentId === 'visitor') {
      askVisitorName()
      return
    }
    if (intentId === 'room') {
      askRoomPick()
    }
  }

  function detectIntentFromText(text) {
    const raw = text.trim()
    if (/访客|邀约|来访|接待/.test(raw)) return 'visitor'
    if (/会议室|空闲|占用|状态|哪间/.test(raw)) return 'room'
    if (/会议|开会|预约|约个|建会/.test(raw)) return 'meeting'
    return ''
  }

  function applyText(value) {
    const text = String(value || '').trim()
    if (!text) return
    pushMessage('user', text)

    if (state.step === 'intent' || !state.intent) {
      const guessed = detectIntentFromText(text)
      if (guessed) {
        state.intent = guessed
        state.draft = {}
        if (guessed === 'meeting') {
          if (!/^(发起会议|邀请访客|会议室状态)$/.test(text)) {
            state.draft.topic = text.replace(/^(帮我|请|麻烦)?(约|开|创建|发起)?/, '').trim() || text
            askMeetingTime()
            return
          }
          askMeetingTopic()
          return
        }
        if (guessed === 'visitor') {
          askVisitorName()
          return
        }
        askRoomPick()
        return
      }
      pushMessage('assistant', '我可以帮你：发起会议、邀请访客、查看会议室状态。先点一个能力吧。', {
        chips: INTENTS.map((item) => ({ value: `intent:${item.id}`, label: item.label })),
      })
      return
    }

    if (state.awaitingText === 'topic') {
      state.draft.topic = text
      askMeetingTime()
      return
    }
    if (state.awaitingText === 'attendees') {
      state.draft.attendees = text
      confirmMeeting()
      return
    }
    if (state.awaitingText === 'visitorName') {
      state.draft.visitorName = text
      askVisitorPhone()
      return
    }
    if (state.awaitingText === 'visitorPhone') {
      state.draft.visitorPhone = text
      askVisitorTime()
      return
    }

    pushMessage('assistant', '当前步骤请使用下方选项继续，或点「重新开始」。')
  }

  function handleAction(action) {
    if (!action) return
    if (action === 'reset') {
      startWelcome()
      return
    }
    if (action.startsWith('intent:')) {
      beginIntent(action.slice(7))
      return
    }
    if (action.startsWith('text:')) {
      applyText(action.slice(5))
      return
    }
    if (action.startsWith('time:')) {
      const id = action.slice(5)
      pushMessage('user', timeLabel(id))
      state.draft.time = id
      askMeetingRoom(state.draft.room || '')
      return
    }
    if (action.startsWith('room:')) {
      const id = action.slice(5)
      pushMessage('user', roomLabel(id))
      state.draft.room = id
      askMeetingAttendees()
      return
    }
    if (action === 'skip:attendees') {
      pushMessage('user', '跳过参会人')
      state.draft.attendees = ''
      confirmMeeting()
      return
    }
    if (action === 'confirm:meeting') {
      pushMessage('user', '确认创建')
      finishMeeting()
      return
    }
    if (action.startsWith('visitTime:')) {
      const id = action.slice(10)
      pushMessage('user', timeLabel(id))
      state.draft.visitTime = id
      askVisitorReason()
      return
    }
    if (action.startsWith('reason:')) {
      const id = action.slice(7)
      pushMessage('user', reasonLabel(id))
      state.draft.reason = id
      confirmVisitor()
      return
    }
    if (action === 'confirm:visitor') {
      pushMessage('user', '确认邀约')
      finishVisitor()
      return
    }
    if (action.startsWith('status:')) {
      const id = action.slice(7)
      pushMessage('user', roomLabel(id))
      showRoomStatus(id)
      return
    }
    if (action.startsWith('book:')) {
      const id = action.slice(5)
      state.intent = 'meeting'
      state.draft = { room: id }
      pushMessage('user', `在 ${roomLabel(id)} 发起会议`)
      askMeetingTopic()
    }
  }

  root.addEventListener('click', (event) => {
    const reset = event.target.closest('[data-ammoke-reset]')
    if (reset) {
      startWelcome()
      return
    }
    const actionBtn = event.target.closest('[data-ammoke-action]')
    if (actionBtn) {
      handleAction(actionBtn.dataset.ammokeAction)
    }
  })

  root.addEventListener('submit', (event) => {
    const inline = event.target.closest('[data-ammoke-inline-form]')
    if (inline) {
      event.preventDefault()
      const field = inline.dataset.field
      const value = new FormData(inline).get(field)
      applyText(String(value || ''))
      return
    }
    if (event.target === form) {
      event.preventDefault()
      const value = input.value
      input.value = ''
      applyText(value)
    }
  })

  startWelcome()
}
