/**
 * typecheck 门禁 - 一键校验脚本（零依赖）
 *
 * 运行：npm run verify
 *
 * 为什么要有它：存量 53 条类型错误清零后（commit d32d850），`vue-tsc` 的原始输出
 * 很容易被当成噪音忽略。这个脚本给 git 钩子 / CI 一个稳定入口，并把「通过 / 失败」
 * 与耗时压成一行结论，避免类型错误悄悄红回去。
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const vueTscBin = fileURLToPath(new URL('../node_modules/vue-tsc/bin/vue-tsc.js', import.meta.url))

if (!existsSync(vueTscBin)) {
  console.error('✗ 未找到 vue-tsc，请先在 qz-web 目录执行 npm install')
  process.exit(1)
}

console.log('▶ 类型检查（vue-tsc --noEmit），通常需要 1 分钟左右...')

const startedAt = Date.now()
const result = spawnSync(process.execPath, [vueTscBin, '--noEmit', '-p', 'tsconfig.json'], {
  cwd: repoRoot,
  stdio: 'inherit',
})
const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)

if (result.error) {
  console.error(`✗ 无法启动 vue-tsc：${result.error.message}`)
  process.exit(1)
}

if (result.status !== 0) {
  console.error(`\n✗ 类型检查失败（${seconds}s）`)
  console.error('  请修掉上面的 TS 错误；不要用 @ts-ignore / @ts-expect-error / as any 或放宽 tsconfig 换绿。')
  process.exit(result.status ?? 1)
}

console.log(`\n✓ 类型检查通过（${seconds}s）`)
