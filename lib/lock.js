/**
 * 跨进程任务锁。
 *
 * 为什么需要：调度器（宿主进程）、HTTP 路由（同一进程不同请求）、CLI（另一个进程）
 * 都可能同时触发抓取。之前只在路由里用了一个进程内 Set，CLI 完全不受约束，
 * 两个进程同时写同一个 jsonl 会互相覆盖/重复。
 *
 * 实现：数据目录下 `locks/<name>.lock`，用 `open(..., 'wx')` 的原子性抢占；
 * 记录 pid + 时间，超时或进程已死视为陈旧锁并强制回收（避免崩溃后永久卡死）。
 *
 * @module dsh-basis-watch/lib/lock
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

/** 默认锁有效期：30 分钟。抓取任务不会跑这么久，超时说明进程已异常。 */
export const DEFAULT_TTL_MS = 30 * 60 * 1000

/**
 * @param {string} root 数据根目录
 * @param {string} name 锁名（如 'job'）
 * @returns {string}
 */
function lockFile(root, name) {
  return path.join(root, 'locks', `${name}.lock`)
}

/**
 * 读锁内容（损坏返回 null）。
 * @param {string} file
 * @returns {{pid: number, at: number, host: string}|null}
 */
function readLock(file) {
  try {
    const raw = fs.readFileSync(file, 'utf8')
    const parsed = JSON.parse(raw)
    if (typeof parsed?.pid !== 'number' || typeof parsed?.at !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

/**
 * 判断锁是否已失效。
 * @param {{pid: number, at: number, host: string}|null} info
 * @param {number} ttlMs
 * @returns {boolean}
 */
function isStale(info, ttlMs) {
  if (info === null) return true
  // 超过 24h 的锁即使 pid 还活着也不可信：正常进程有 60s 心跳，
  // 否则 pid 被系统复用会永久拒绝新进程。
  if (Date.now() - info.at > 24 * 60 * 60 * 1000) return true
  // 同一台机器先看 pid：只要进程还活着，就不能仅凭 at 过期抢锁；
  // 否则合法的长任务（如 bootstrap/批量回填）会在 TTL 到期时被第二个进程偷锁。
  if (info.host !== undefined && info.host === os.hostname()) {
    try {
      process.kill(info.pid, 0)
      return false
    } catch (error) {
      if (error?.code !== 'ESRCH') return false
      return true
    }
  }
  // 跨机器/无 host 的旧锁只能靠 TTL。
  return Date.now() - info.at > ttlMs
}

/**
 * 尝试获取锁。
 *
 * @param {string} root 数据根目录
 * @param {string} name 锁名
 * @param {{ttlMs?: number}} [options]
 * @returns {{release: () => void, file: string}|null} 拿不到返回 null
 */
export function acquireLock(root, name = 'job', options = {}) {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS
  const file = lockFile(root, name)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const fd = fs.openSync(file, 'wx')
      const token = crypto.randomUUID()
      const write = () => {
        const tmp = `${file}.tmp-${process.pid}`
        fs.writeFileSync(tmp, JSON.stringify({ pid: process.pid, at: Date.now(), host: os.hostname(), token }))
        fs.renameSync(tmp, file)
      }
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, at: Date.now(), host: os.hostname(), token }))
      fs.closeSync(fd)
      // 长任务心跳：避免同一台机器上进程活着但锁时间过旧；release 时停止。
      const timer = setInterval(() => {
        try {
          const info = readLock(file)
          if (info?.token === token) write()
        } catch { /* 锁已被清理 */ }
      }, 60 * 1000)
      timer.unref?.()
      return {
        file,
        token,
        release: () => {
          clearInterval(timer)
          try {
            const info = readLock(file)
            // 只删自己持有的锁，避免误删别人刚抢到的
            if (info !== null && (info.pid !== process.pid || (info.token !== undefined && info.token !== token))) return
            fs.unlinkSync(file)
          } catch {
            /* 已被清理 */
          }
        },
      }
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error
      const info = readLock(file)
      if (!isStale(info, ttlMs)) return null
      try {
        fs.unlinkSync(file)
      } catch {
        /* 竞争中被别人删了 */
      }
    }
  }
  return null
}

/**
 * 查询锁的持有者（只读，用于状态展示）。
 * @param {string} root
 * @param {string} name
 * @returns {{held: boolean, stale: boolean, pid?: number, at?: number}}
 */
export function lockStatus(root, name = 'job', ttlMs = DEFAULT_TTL_MS) {
  const file = lockFile(root, name)
  const info = readLock(file)
  if (info === null) return { held: fs.existsSync(file), stale: fs.existsSync(file) }
  return { held: true, stale: isStale(info, ttlMs), pid: info.pid, at: info.at }
}
