import './style.css'
import {
  createIcons,
  Activity,
  Clock3,
  RotateCcw,
  CircleHelp,
  Radio,
  Gamepad2,
  Plus,
  MousePointerClick,
  ChevronDown,
  ScanLine,
  ArrowLeftRight,
  LockKeyhole,
  Info,
  X,
  Globe,
  CodeXml,
  MousePointer2,
  Mouse,
  Keyboard,
  ArrowDownUp,
  Braces,
  Bot,
} from 'lucide'
import { Detector, createMonitor, families } from './detector.js'
import { playground } from './playground.js'
import { elapsed, gauge, sample, resetChart } from './chart.js'

const $ = (id) => document.getElementById(id)
const icons = [
  'globe',
  'code-xml',
  'bot',
  'mouse-pointer-2',
  'mouse',
  'keyboard',
  'arrow-down-up',
  'braces',
]
$('checks').innerHTML = Object.entries(families)
  .map(
    ([key, [label, info]], i) =>
      `<details id="${key}Check"><summary><i data-lucide="${icons[i]}"></i>${label}<span class="badge"></span><i data-lucide="chevron-down"></i></summary><p>${info}</p><p></p></details>`,
  )
  .join('')
createIcons({
  icons: {
    Activity,
    Clock3,
    RotateCcw,
    CircleHelp,
    Radio,
    Gamepad2,
    Plus,
    MousePointerClick,
    ChevronDown,
    ScanLine,
    ArrowLeftRight,
    LockKeyhole,
    Info,
    X,
    Globe,
    CodeXml,
    MousePointer2,
    Mouse,
    Keyboard,
    ArrowDownUp,
    Braces,
    Bot,
  },
})
let detector, monitor, started, seen, previousScore
const play = playground(() => monitor?.syncFields())

function checks(active) {
  let flags = 0
  for (const key in families) {
    const check = $(key + 'Check')
    const badge = check.querySelector('.badge')
    const env = key in detector.environment
    const hit = env ? detector.environment[key] : active[key]
    const flag = hit && (env || hit.weight > 0)
    const kind = flag ? 'auto' : hit || env ? 'human' : ''
    const pastReport = key === 'report' && !hit && detector.lastReport !== null
    const status = pastReport
      ? 'Expired'
      : flag
        ? 'Flagged'
        : env
          ? 'Clear'
          : hit
            ? 'Human-like'
            : 'Waiting'
    let reason = env
      ? hit || 'No matching indicators found.'
      : hit?.reason || 'No recent qualifying activity.'
    if (key === 'report') {
      reason =
        detector.lastReport === null
          ? 'No self-report received this session.'
          : `Last self-report at ${elapsed(detector.lastReport - started)}. ${pastReport ? 'It no longer contributes to the score.' : hit.reason}`
    }
    if (flag) flags++
    if (badge.textContent !== status) {
      badge.textContent = status
      badge.dataset.kind = kind
    }
    if (check.lastChild.textContent !== reason) check.lastChild.textContent = reason
  }
  $('flags').textContent = flags + ' flagged'
  $('flags').dataset.kind = flags ? 'auto' : ''
}

function history() {
  if (seen === detector.totalSwitches) return
  seen = detector.totalSwitches
  $('changes').textContent = seen
  $('history').innerHTML =
    detector.switches
      .map(
        (s) =>
          `<article><div class="row"><b>${s.from} → ${s.to}</b><time>${elapsed(s.time - started)}</time></div><p>${s.score}% automation · ${s.reason}</p></article>`,
      )
      .join('') || '<p>No control changes detected yet.</p>'
}

function tick() {
  const now = performance.now()
  monitor.checkFields(now)
  const { score, state, active, count, reason: supporting } = detector.read(now)
  $('duration').textContent = elapsed(now - started)
  $('events').textContent =
    monitor.events.toLocaleString() + ' event' + (monitor.events === 1 ? '' : 's')
  play.update()
  if (previousScore !== score) {
    gauge(score)
    $('mobileScore').textContent = score === null ? 'Gathering evidence' : score + '% automation'
    previousScore = score
  }
  if ($('state').textContent !== state) {
    $('mobileState').textContent = $('state').textContent = state
    $('state').dataset.kind =
      state === 'Likely human' ? 'human' : state === 'Likely automated' ? 'auto' : ''
  }
  const reason =
    score === null
      ? count
        ? 'More recent evidence is needed to estimate who is in control.'
        : 'Waiting for more interaction data. Try the playground to generate signals.'
      : state === 'Uncertain'
        ? 'Recent signals are mixed. Keep interacting to refine the estimate.'
        : supporting
  if ($('reason').textContent !== reason) $('reason').textContent = reason
  checks(active)
  history()
  sample(now - started, score)
}

function reset() {
  if (monitor) $('bot-report').checked = false
  monitor?.stop()
  play.clear()
  detector = new Detector()
  monitor = createMonitor(detector)
  started = performance.now()
  seen = previousScore = undefined
  resetChart()
  tick()
}
$('help').onclick = $('about').onclick = () => $('guide').showModal()
$('close').onclick = () => $('guide').close()
$('reset').onclick = reset
$('mobileState').textContent = 'Uncertain'
new IntersectionObserver(([entry]) => {
  document
    .querySelector('.mobileStatus')
    .classList.toggle('show', entry.boundingClientRect.bottom < 0)
}).observe(document.querySelector('.hero'))
reset()
setInterval(tick, 250)
