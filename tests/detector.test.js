import test from 'node:test'
import assert from 'node:assert/strict'
import { Detector, inspectEnvironment } from '../src/detector.js'

test('environment flags and a lone observation cannot determine the operator', () => {
  const detector = new Detector()
  detector.environment = inspectEnvironment({
    navigator: { webdriver: true, userAgent: 'HeadlessChrome' },
    __pwInitScripts: [],
  })
  assert.match(detector.environment.browser, /WebDriver/)
  assert.match(detector.environment.runtime, /bindings/)
  assert.equal(detector.read(0).score, null)
  detector.record(100, 'dom', 1.35, 'Untrusted event')
  assert.equal(detector.read(100).score, null)
})

test('ordinary browser supports both transitions and expires stale evidence', () => {
  const detector = new Detector()
  let t = 0
  const batch = (name, weight, reason) => {
    for (let i = 0; i < 6; i++) detector.record((t += 350), name, weight, reason)
    return detector.read(t)
  }
  assert.equal(batch('pointer', -0.78, 'Path').state, 'Likely human')
  assert.equal(batch('clicks', 1.04, 'Short press').state, 'Likely automated')
  assert.equal(batch('typing', -0.99, 'Varied').state, 'Likely human')
  assert.equal(detector.read(t + 25000).score, null)
  assert.deepEqual(
    detector.switches.map((s) => s.reason),
    ['Varied', 'Short press'],
  )
  assert.equal(detector.totalSwitches, 2)
})

test('conflicting inputs can remain uncertain and weak single checks are insufficient', () => {
  const detector = new Detector()
  detector.record(0, 'scroll', 0.32, 'Scroll')
  detector.record(200, 'scroll', 0.32, 'Scroll')
  assert.equal(detector.read(200).score, null)
  detector.record(400, 'typing', -0.99, 'Typing')
  assert.equal(detector.read(400).state, 'Uncertain')
  assert.equal(detector.totalSwitches, 0)
})

test('switch rationale agrees with the verdict even after contradictory activity', () => {
  const d = new Detector()
  for (let i = 0; i < 5; i++) d.record(i, 'dom', 1.35, 'Script event')
  d.record(10, 'scroll', -0.49, 'Wheel')
  const result = d.read(10)
  assert.equal(result.state, 'Likely automated')
  assert.equal(result.reason, 'Script event')
})

test('a voluntary report can start a score but cannot lock the verdict', () => {
  const detector = new Detector()
  detector.record(0, 'report', 1.8, 'Declared automation')
  const initial = detector.read(0)
  assert.equal(initial.count, 1)
  assert.equal(initial.state, 'Likely automated')
  for (let i = 1; i <= 6; i++) detector.record(i * 500, 'pointer', -0.78, 'Curved path')
  assert.equal(detector.read(3000).state, 'Likely human')
  assert.equal(detector.read(25000).score, null)
  assert.equal(detector.totalSwitches, 1)
})
