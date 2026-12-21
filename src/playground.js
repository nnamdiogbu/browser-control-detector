const places = [
  ['Lake Louise', 'Canada', '#96cef5', '#668ab4', '#2c5366', '#39bcc5'],
  ['Kyoto', 'Japan', '#f9d7bc', '#db939f', '#884255', '#f49497'],
  ['Dolomites', 'Italy', '#bcdffc', '#7884bb', '#37566c', '#8dbc86'],
  ['Sahara', 'Morocco', '#ffd6a4', '#f5ac61', '#cc6842', '#fcb064'],
  ['Reynisfjara', 'Iceland', '#b5c5d1', '#70849d', '#324563', '#729cb2'],
  ['Ubud', 'Indonesia', '#e8dcb3', '#94b467', '#367056', '#83bc69'],
  ['Patagonia', 'Argentina', '#c7d9f9', '#948cbe', '#434674', '#77a1d0'],
  ['Santorini', 'Greece', '#ffb3ac', '#c28eb3', '#6376a7', '#8895ce'],
]

const $ = (id) => document.getElementById(id)
function scene([name, country, sky, mountain, near, ground], i) {
  const art = `<svg viewBox="0 0 84 60" aria-hidden="true">
    <defs><linearGradient id="sky${i}" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="#fff5ce"/></linearGradient></defs>
    <rect width="84" height="60" fill="url(#sky${i})"/>
    <circle cx="${i % 2 ? 53 : 28}" cy="17" r="8" fill="#fff9df"/>
    <path fill="${mountain}" d="M0 37 17 19 28 26 47 10 61 23 67 20 84 32V60H0Z"/>
    ${i % 2 === 0 ? '<path fill="#fff" d="M32 23 47 10 61 23 48 17 45 20 42 18Z"/>' : ''}
    <path fill="${near}" d="M0 21 16 28 39 43 65 31 84 22V60H0Z"/>
    <path fill="${ground}" d="M0 46Q22 39 47 42T84 40V60H0Z"/>
    <path fill="#fff" opacity=".5" d="M12 48h30l-18 1zm35 5 25-1-12 2z"/>
    ${i === 1 ? '<path fill="#7b3645" d="M25 12v7l-14 4h6v5l-9 4h8v5L4 42h13v11h17V42h10l-11-5v-5h8l-10-4v-5h7l-12-4v-7Z"/>' : ''}
    </svg>`
  return `<button class="place" aria-pressed="false">${art}<span>${name}<small>${country}</small></span><i></i></button>`
}
export function playground(onReset) {
  const arena = $('arena'),
    bot = $('bot'),
    placesList = $('places')
  let clicks = 0,
    drag
  placesList.innerHTML = places.map(scene).join('')
  placesList.onclick = (e) => {
    const item = e.target.closest('button')
    if (item) item.setAttribute('aria-pressed', item.getAttribute('aria-pressed') === 'false')
  }
  placesList.onscroll = () => {
    $('progress').textContent =
      Math.round(
        (100 * placesList.scrollTop) / (placesList.scrollHeight - placesList.clientHeight),
      ) + '%'
  }
  function move(done) {
    arena.classList.toggle('done', done)
    $('startLabel').textContent = done ? 'Drop here' : 'Drag me'
    $('endLabel').textContent = done ? 'Move back' : 'Drop here'
  }
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return
    const a = bot.getBoundingClientRect(),
      b = $('target').getBoundingClientRect()
    if (
      e.type === 'pointerup' &&
      Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) <
        52
    )
      move(!arena.classList.contains('done'))
    drag = null
    bot.classList.remove('dragging')
    bot.style.left = bot.style.top = ''
  }
  bot.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return
    const bounds = bot.getBoundingClientRect()
    drag = {
      id: e.pointerId,
      x: e.clientX - bounds.x - bounds.width / 2,
      y: e.clientY - bounds.y - bounds.height / 2,
    }
    bot.setPointerCapture(e.pointerId)
    bot.classList.add('dragging')
  }
  bot.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const box = arena.getBoundingClientRect()
    bot.style.left = Math.max(35, Math.min(box.width - 35, e.clientX - box.x - drag.x)) + 'px'
    bot.style.top = Math.max(35, Math.min(box.height - 35, e.clientY - box.y - drag.y)) + 'px'
  }
  bot.onpointerup = bot.onpointercancel = bot.onlostpointercapture = release
  bot.onclick = (e) => {
    if (e.detail === 0) move(!arena.classList.contains('done'))
  }
  $('click').onclick = () => {
    $('clickCount').textContent = ++clicks
    $('unit').textContent = clicks === 1 ? 'click' : 'clicks'
  }
  const update = () => {
    $('length').textContent = $('typing').value.length + ' / 120'
    $('color').style.color =
      { Blue: '#325de5', Green: '#14855a', Orange: '#b45004', Purple: '#8545d7', Red: '#ce3741' }[
        $('color').value
      ] || ''
  }
  $('typing').oninput = $('color').onchange = update
  function clear() {
    clicks = 0
    $('clickCount').textContent = '0'
    $('unit').textContent = 'clicks'
    $('typing').value = $('color').value = ''
    placesList.scrollTop = 0
    for (const place of placesList.children) place.setAttribute('aria-pressed', 'false')
    move(false)
    update()
    onReset()
  }
  $('clear').onclick = clear
  return { clear, update }
}
