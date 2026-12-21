// Each observation is signed: positive supports automation, negative supports human input.
export const families = {
  browser: ['Browser automation', 'Checks WebDriver and headless browser identifiers.'],
  runtime: [
    'JavaScript environment',
    'Checks for automation bindings and changes to the WebDriver property.',
  ],
  report: [
    'Bot self-report',
    'An optional, visually hidden checkbox lets bots identify themselves. A report is unverified and fades over time. Silence adds no evidence.',
  ],
  pointer: [
    'Pointer movement',
    'Compares path curvature, velocity and sudden jumps across the page.',
  ],
  clicks: ['Click timing', 'Measures press duration, spacing and repeated center targeting.'],
  typing: [
    'Typing patterns',
    'Checks key intervals and text insertion timing. Paste and composition are excluded.',
  ],
  scroll: [
    'Scroll behavior',
    'Looks at wheel increments and scrolls without recent navigation input.',
  ],
  dom: ['DOM events', 'Checks event trust and form changes without corresponding input.'],
}

export function inspectEnvironment(win) {
  const nav = win.navigator
  const browser = []
  const runtime = []
  if (nav.webdriver === true) browser.push('WebDriver is active')
  if (/HeadlessChrome|PhantomJS/i.test(nav.userAgent)) browser.push('Headless user agent')
  const bindings = Object.getOwnPropertyNames(win).filter((name) =>
    /^(?:__playwright__binding__|__pwInitScripts|callPhantom|_phantom|domAutomationController|cdc_\w+_(Array|Promise|Symbol|Object|Proxy|JSON|Window))$/.test(
      name,
    ),
  )
  if (bindings.length) runtime.push('Automation-related JavaScript bindings are present')
  if (Object.hasOwn(nav, 'webdriver'))
    runtime.push('An instance property overrides navigator.webdriver')
  return { browser: browser.join('. '), runtime: runtime.join('. ') }
}

export class Detector {
  constructor() {
    this.observations = []
    this.environment = {}
    this.previous = null
    this.switches = []
    this.totalSwitches = 0
    this.lastReport = null
  }

  record(time, family, weight, reason) {
    if (family === 'report') this.lastReport = time
    this.observations.push({ time, family, weight, reason })
    if (this.observations.length > 80) this.observations.shift()
  }

  read(time) {
    this.observations = this.observations.filter((o) => time - o.time < 24000)
    const active = {}
    const sums = {}
    let count = 0
    for (const o of this.observations.slice().reverse()) {
      // Fade older evidence by wall time and by intervening observations.
      const factor = Math.exp((o.time - time) / 13000 - count * 0.31)
      if (factor < 0.12) continue
      count++
      sums[o.family] = (sums[o.family] || 0) + o.weight * factor
      active[o.family] ??= o
    }
    const weights = Object.values(sums).map((v) => Math.max(-2, Math.min(2, v)))
    const behavior = weights.reduce((a, b) => a + b, 0)
    const strength = weights.reduce((a, b) => a + Math.abs(b), 0)
    // Environment is context, never enough by itself to identify the current operator.
    const context = (this.environment.browser ? 0.48 : 0) + (this.environment.runtime ? 0.22 : 0)
    // A voluntary declaration is one observation, even when it starts a score by itself.
    const sufficient = (count >= 2 || active.report) && strength >= 0.85
    const score = sufficient ? Math.round(100 / (1 + Math.exp(-behavior - context))) : null
    let state = 'Uncertain'
    if (score !== null && score >= 75 && behavior >= 1) state = 'Likely automated'
    if (score !== null && score <= 25) state = 'Likely human'
    const supporting = this.observations.findLast(
      (o) => Math.sign(o.weight) === Math.sign(behavior),
    )
    if (state !== 'Uncertain' && this.previous !== state) {
      if (this.previous) {
        this.switches.unshift({
          time,
          from: this.previous,
          to: state,
          score,
          reason: supporting?.reason,
        })
        this.switches.length = Math.min(100, this.switches.length)
        this.totalSwitches++
      }
      this.previous = state
    }
    return { state, score, active, count, reason: supporting?.reason }
  }
}

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length
const variation = (values) => {
  const avg = mean(values)
  return avg ? Math.sqrt(mean(values.map((n) => (n - avg) ** 2))) / avg : 0
}

export function createMonitor(detector, root = document) {
  const controller = new AbortController()
  const report = root.querySelector('#bot-report')
  let reported = false
  function checkReport(time) {
    if (report.checked && !reported) {
      detector.record(time, 'report', 1.8, 'The optional bot self-report box was checked.')
    }
    reported = report.checked
  }
  const fields = [...root.querySelectorAll('[data-watch]')]
  const size = (field) => (field.tagName === 'SELECT' ? field.selectedIndex : field.value.length)
  const sizes = new Map(fields.map((field) => [field, size(field)]))
  let path = [],
    clicks = [],
    keys = [],
    wheels = []
  let down, lastMove, lastKey, lastScrollInput, lastScroll, lastUntrusted, lastPaste
  let movesSincePress = 0
  let lastJump = -Infinity,
    lastBulk = -Infinity,
    lastScrollFlag = -Infinity
  let events = 0
  const before = (t, last, interval) => last != null && t - last < interval
  const add = (...args) => detector.record(...args)
  function handle(event) {
    const t = performance.now()
    const { type, pointerType, clientX: x, clientY: y, target } = event
    events++
    // A single declaration can produce click, input and change events. Count it just once.
    if (target === report || target === report.parentElement) {
      if (type === 'input' || type === 'change') checkReport(t)
      return
    }
    if (!event.isTrusted) {
      if (!before(t, lastUntrusted, 160)) {
        add(t, 'dom', 1.35, `Script-dispatched ${type} event (isTrusted was false).`)
        lastUntrusted = t
      }
      if (sizes.has(target)) sizes.set(target, size(target))
      return
    }
    if (type === 'pointermove') {
      movesSincePress++
      if (pointerType !== 'mouse') {
        lastScrollInput = t
        return
      }
      const p = { x, y, t }
      const prev = lastMove
      lastMove = p
      if (!prev || t - prev.t > 1200) path = []
      if (
        prev &&
        t - prev.t < 1200 &&
        Math.hypot(x - prev.x, y - prev.y) > 180 &&
        t - prev.t < 55 &&
        t - lastJump > 300
      ) {
        lastJump = t
        add(t, 'pointer', 0.48, 'Pointer jumped over 180 px in under 55 ms.')
      }
      if (path.length && t - path.at(-1).t < 4) return
      path.push(p)
      if (path.length < 14) return
      const speeds = []
      let distance = 0
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i]
        const d = Math.hypot(b.x - a.x, b.y - a.y)
        speeds.push(d / (b.t - a.t))
        distance += d
      }
      const straight = Math.hypot(x - path[0].x, y - path[0].y) / distance
      const cv = variation(speeds)
      if (distance >= 45 && straight < 0.991 && cv > 0.24) {
        add(t, 'pointer', -0.78, `Curved ${Math.round(distance)} px path with variable speed.`)
      } else if (distance >= 90 && straight > 0.9998 && cv < 0.14) {
        add(t, 'pointer', 0.68, 'Nearly straight path with very uniform velocity.')
      }
      path = [p]
    }
    if (type === 'pointerdown') {
      down = {
        t: event.timeStamp,
        x,
        y,
        pointerType,
        approach: movesSincePress,
        moves: path.filter((p) => t - p.t < 600).length,
      }
      movesSincePress = 0
      lastScrollInput = t
    }
    if (type === 'pointercancel') down = null
    if (type === 'pointerup' && down) {
      const d = down
      down = null
      if (d.pointerType !== 'mouse' || Math.hypot(x - d.x, y - d.y) > 5 || event.button !== 0)
        return
      const hold = event.timeStamp - d.t
      const box = (
        target.closest?.('button,label,input,select,summary') || target
      ).getBoundingClientRect?.()
      const center =
        box && Math.abs(x - box.x - box.width / 2) < 2 && Math.abs(y - box.y - box.height / 2) < 2
      clicks = clicks.filter((c) => t - c.t < 16000).slice(-3)
      const prev = clicks.at(-1)
      if (prev && d.approach <= 1 && Math.hypot(x - prev.x, y - prev.y) > 90) {
        add(
          t,
          'pointer',
          0.65,
          'Mouse presses over 90 px apart with at most one movement event between them.',
        )
      }
      clicks.push({ t, center, x, y })
      const intervals = clicks.slice(1).map((c, i) => c.t - clicks[i].t)
      if (hold < 16) add(t, 'clicks', 1.04, `Mouse press lasted only ${Math.round(hold)} ms.`)
      else if (
        clicks.length >= 3 &&
        clicks.every((c) => c.center) &&
        clicks.some((c) => Math.hypot(x - c.x, y - c.y) > 12)
      )
        add(t, 'clicks', 0.88, 'Repeated clicks at the exact centers of different controls.')
      else if (intervals.length === 3 && variation(intervals) < 0.035)
        add(t, 'clicks', 0.65, 'Three very evenly spaced click intervals.')
      else if (hold > 38 && hold < 450 && d.moves >= 3 && !center)
        add(
          t,
          'clicks',
          -0.52,
          `Pointer approached before a ${Math.round(hold)} ms off-center press.`,
        )
    }
    if (type === 'paste' || type === 'drop' || type === 'compositionend') lastPaste = t
    if (type === 'keydown') {
      lastScrollInput = t
      if (
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.key.length !== 1
      )
        return
      lastKey = t
      if (!sizes.has(target)) return
      if (keys.length && t - keys.at(-1) > 1800) keys = []
      keys.push(t)
      if (keys.length >= 5) {
        const gaps = keys.slice(1).map((k, i) => k - keys[i])
        const avg = mean(gaps)
        const cv = variation(gaps)
        if (avg < 32 || cv < 0.055)
          add(t, 'typing', 1.08, `Fast or uniform keystrokes, mean gap ${Math.round(avg)} ms.`)
        else if (cv > 0.18)
          add(t, 'typing', -0.99, `Varied typing rhythm, mean gap ${Math.round(avg)} ms.`)
        keys = keys.slice(-2)
      }
    }
    if ((type === 'input' || type === 'change') && sizes.has(target)) {
      sizes.set(target, size(target))
      if (
        event.inputType === 'insertText' &&
        !event.isComposing &&
        event.data?.length > 3 &&
        !before(t, lastPaste, 500) &&
        !before(t, lastKey, 350) &&
        t - lastBulk > 300
      ) {
        lastBulk = t
        add(
          t,
          'typing',
          0.67,
          'Multiple characters inserted at once without nearby keys. Dictation can also do this.',
        )
      }
    }
    if (type === 'wheel') {
      lastScrollInput = t
      if (!event.deltaY || event.ctrlKey) return
      wheels = wheels.filter((w) => t - w.t < 2500)
      wheels.push({ t, delta: Math.abs(event.deltaY) })
      if (wheels.length >= 7) {
        const deltas = wheels.map((w) => w.delta)
        const gaps = wheels.slice(1).map((w, i) => w.t - wheels[i].t)
        if (variation(deltas) > 0.32)
          add(t, 'scroll', -0.49, 'Wheel increments varied across seven events.')
        else if (variation(deltas) < 0.02 && variation(gaps) < 0.09)
          add(t, 'scroll', 0.52, 'Uniform scroll increments at regular intervals.')
        wheels = []
      }
    }
    if (type === 'scroll') {
      if (
        !before(t, lastScrollInput, 1600) &&
        !before(t, lastScroll, 300) &&
        t - lastScrollFlag > 900 &&
        !down
      ) {
        add(
          t,
          'scroll',
          0.32,
          'Scroll without a recent wheel, touch, key or press. Layout changes can also cause this.',
        )
        lastScrollFlag = t
      }
      lastScroll = t
    }
  }

  for (const type of [
    'pointermove',
    'pointerdown',
    'pointerup',
    'pointercancel',
    'click',
    'keydown',
    'input',
    'change',
    'wheel',
    'scroll',
    'paste',
    'drop',
    'compositionend',
  ]) {
    root.addEventListener(type, handle, { capture: true, passive: true, signal: controller.signal })
  }
  const scan = () => {
    detector.environment = inspectEnvironment(window)
  }
  scan()
  const timer = setInterval(scan, 2000)
  return {
    get events() {
      return events
    },
    syncFields() {
      for (const f of fields) sizes.set(f, size(f))
    },
    checkFields(time) {
      checkReport(time)
      for (const f of fields) {
        if (sizes.get(f) === size(f)) continue
        sizes.set(f, size(f))
        add(
          time,
          'dom',
          0.85,
          'A form value changed without an input or change event. Autofill is also possible.',
        )
      }
    },
    stop() {
      controller.abort()
      clearInterval(timer)
    },
  }
}
