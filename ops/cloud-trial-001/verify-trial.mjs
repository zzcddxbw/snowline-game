import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, appendFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const base = '9e7b03a6bc361b13f98edf371620f39f9931e922'
const dir = 'ops/cloud-trial-001'
const file = dir + '/SIM-001.json'
const added = ['.github/workflows/cloud-trial.yml', file, dir + '/verify-trial.mjs']
const ready = { id: 'SIM-001', state: 'READY', owner: null, round: 1 }
const env = process.env
const read = p => JSON.parse(readFileSync(p, 'utf8'))
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
function report(line) {
  console.log(line)
  appendFileSync(env.GITHUB_STEP_SUMMARY, '    ' + line + '\n')
}

export function check(task, run = git) {
  assert.equal(env.GITHUB_EVENT_NAME, 'push')
  assert.equal(env.GITHUB_REPOSITORY, 'zzcddxbw/snowline-game')
  assert.equal(env.GITHUB_REF, 'refs/heads/' + dir)
  assert.equal(run('rev-parse', 'HEAD'), env.GITHUB_SHA)
  const parents = rev => run('show', '-s', '--format=%P', rev)
  const diff = rev => run('diff', '--no-renames', '--name-status', rev + '^', rev)
  assert.equal(parents('HEAD'), env.BEFORE)
  let boot = 'HEAD'
  if (task.state === 'CLAIMED') {
    assert.ok(['A', 'B'].includes(task.owner))
    assert.deepEqual(task, { ...ready, state: 'CLAIMED', owner: task.owner })
    assert.equal(diff('HEAD'), 'M\t' + file)
    boot = 'HEAD^'
  } else {
    assert.deepEqual(task, ready)
  }
  assert.equal(parents(boot), base)
  assert.equal(diff(boot), added.map(p => 'A\t' + p).join('\n'))
  assert.deepEqual(JSON.parse(run('show', boot + ':' + file)), ready)
  return task.state
}

export function media(info, bytes = readFileSync) {
  assert.equal(info.commit, env.GITHUB_SHA)
  assert.equal(info.run, env.GITHUB_RUN_ID)
  assert.equal(info.branch, dir)
  assert.equal(info.tests, '# pass 65')
  const files = new Set(info.files)
  assert.equal(files.size, 54)
  assert.equal(info.files.length, 54)
  const lines = []
  for (const w of [390, 1366]) {
    assert.ok(files.has('f004-' + w + '.webm'))
    assert.equal([...files].filter(p => new RegExp('-' + w + '(-[01])?[.]png$').test(p)).length, 26)
  }
  for (const p of files) {
    assert.match(p, /^(t00|f004)-[a-z0-9-]+\.(png|webm)$/)
    const data = bytes(p)
    const magic = p.endsWith('.png') ? '89504e470d0a1a0a' : '1a45dfa3'
    assert.ok(data.subarray(0, 8).toString('hex').startsWith(magic))
    lines.push(createHash('sha256').update(data).digest('hex') + '  ' + p)
  }
  return lines
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const task = read(file)
  const phase = check(task)
  if (process.argv[2] === 'check') {
    report(phase + ' owner=' + task.owner + ' parent=' + env.BEFORE)
    appendFileSync(env.GITHUB_OUTPUT, 'phase=' + phase + '\n')
  } else {
    assert.equal(process.argv[2], 'media')
    assert.equal(phase, 'CLAIMED')
    const lines = media(read('round.json'))
    report('Node 65 passed | Chrome 1366x768 + 390x844 | PNG 52 | WebM 2 | SHA-256')
    lines.forEach(report)
  }
}
