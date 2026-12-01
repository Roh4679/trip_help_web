// 실행: node plan/src/share.test.js — 공유 링크 주소에서 공유 번호 읽기
import assert from 'node:assert/strict'
import { shareIdFromHash } from './share.js'

assert.equal(shareIdFromHash('#/plan/s/9B7Iz9w4T3M'), '9B7Iz9w4T3M')
assert.equal(shareIdFromHash('#/plan/s/a-b_c'), 'a-b_c')
assert.equal(shareIdFromHash('#/plan'), null)
assert.equal(shareIdFromHash('#/plan?country=392'), null)
assert.equal(shareIdFromHash(''), null)
console.log('ok')
