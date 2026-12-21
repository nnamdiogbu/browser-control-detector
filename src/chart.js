const $ = (id) => document.getElementById(id)
const dial = $('dial')
const ticks = 56
const palette = ['#29c7a0', '#31bfce', '#4a92fa', '#7266f2', '#ad60de', '#ed7284', '#fe9365']
for (let i = 0; i < ticks; i++) {
  const angle = (180 * i) / (ticks - 1)
  const step = ((palette.length - 1) * i) / (ticks - 1)
  const color = Math.min(palette.length - 2, Math.floor(step))
  dial.insertAdjacentHTML(
    'beforeend',
    `<path transform="rotate(${angle} 120 120)" d="M5 120H23" stroke="color-mix(in srgb,${palette[color]},${palette[color + 1]} ${(step - color) * 100}%)" stroke-width="4" stroke-linecap="round"/>`,
  )
}
dial.insertAdjacentHTML(
  'beforeend',
  '<circle id="marker" cx="14" cy="120" r="7.5" fill="#192849" stroke="white" stroke-width="3" visibility="hidden"/>',
)
export function gauge(score) {
  $('score').textContent = score ?? '—'
  $('marker').setAttribute('visibility', score === null ? 'hidden' : 'visible')
  $('marker').setAttribute('transform', `rotate(${score * 1.8} 120 120)`)
}
export const elapsed = (ms) =>
  [3600, 60, 1]
    .map((n, i) => String(Math.floor(ms / 1000 / n) % (i ? 60 : Infinity)).padStart(2, '0'))
    .join(':')

const plot = $('plot'),
  chart = $('chart')
$('ticks').innerHTML = [100, 75, 50, 25, 0]
  .map((v) => `<span style="top:${100 - v}%"><b>${v}%</b></span>`)
  .join('')
let range = 60,
  samples = [],
  lastTime = 0
function labels() {
  const n = range === 60 ? 6 : 5
  $('labels').innerHTML = Array.from({ length: n + 1 }, (_, i) => {
    const seconds = ((n - i) * range) / n
    return `<span style="left:${(i / n) * 100}%">${seconds ? (range === 60 ? '-' + seconds + 's' : '-' + seconds / 60 + 'm') : 'Now'}</span>`
  }).join('')
}
labels()
for (const button of document.querySelectorAll('[data-range]')) {
  button.onclick = () => {
    range = Number(button.dataset.range)
    for (const b of button.parentElement.children) b.setAttribute('aria-pressed', b === button)
    labels()
    draw()
  }
}
plot.onpointermove = (e) => {
  const rect = plot.getBoundingClientRect()
  const x = e.clientX - rect.left
  const time = lastTime - (1 - x / rect.width) * range * 1000
  const nearest = samples.reduce((a, b) =>
    Math.abs(b.time - time) < Math.abs(a.time - time) ? b : a,
  )
  const tip = $('tip')
  tip.hidden = Math.abs(time - nearest.time) > 1000
  tip.style.left = Math.max(58, Math.min(rect.width - 58, x)) + 'px'
  tip.textContent =
    elapsed(nearest.time) + ' · ' + (nearest.score === null ? 'Unknown' : nearest.score + '%')
}
plot.onpointerleave = () => {
  $('tip').hidden = true
}
export function resetChart() {
  samples = []
}
export function sample(time, score) {
  lastTime = time
  if (!samples.length || time - samples.at(-1).time >= 950 || samples.at(-1).score !== score)
    samples.push({ time, score })
  while (samples.length && time - samples[0].time > 901000) samples.shift()
  draw()
}
function draw() {
  const w = plot.clientWidth,
    h = plot.clientHeight
  const paths = []
  let segment, prev
  for (const s of samples) {
    const x = w * (1 - (lastTime - s.time) / (range * 1000))
    if (x < 0 || s.score === null) {
      segment = null
      continue
    }
    if (!segment || s.time - prev > 1800) {
      segment = []
      paths.push(segment)
    }
    segment.push([x.toFixed(2), (h - (h * s.score) / 100).toFixed(2)])
    prev = s.time
  }
  $('empty').hidden = paths.length > 0
  let svg =
    '<defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#557aff" stop-opacity=".2"/><stop offset="1" stop-color="#557aff" stop-opacity=".02"/></linearGradient></defs>'
  for (const path of paths) {
    const [x, y] = path.at(-1)
    const line = 'M' + path.join(' L')
    svg += `<path fill="url(#wash)" d="${line} L${x},${h} H${path[0][0]} Z"/><path d="${line}" fill="none" stroke="#4769ed" stroke-width="2.25" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="3.7" fill="#4769ed"/>`
  }
  chart.innerHTML = svg
}
new ResizeObserver(draw).observe(plot)
