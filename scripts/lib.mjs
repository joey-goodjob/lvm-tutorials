// 公共工具：登录 claude02、导出页面上的可操作元素
import {writeFile} from 'node:fs/promises'

export const BASE = process.env.LVM_BASE || 'https://lyricvideomaker.app'

export async function signIn(page) {
  const {LVM_TEST_EMAIL: email, LVM_TEST_PASSWORD: password} = process.env
  if (!email || !password) throw new Error('缺少 LVM_TEST_EMAIL / LVM_TEST_PASSWORD')
  // page.request 和浏览器共用 cookie，登录后页面直接是已登录状态
  const res = await page.request.post(`${BASE}/api/auth/sign-in/email`, {
    data: {email, password},
    headers: {Origin: BASE},
  })
  if (!res.ok()) throw new Error(`登录失败 ${res.status()} ${(await res.text()).slice(0, 200)}`)
}

// 把页面上看得见的按钮、链接、输入框列出来，方便写录屏脚本时挑选择器
export async function dumpUi(page, file) {
  const items = await page.evaluate(() => {
    const out = []
    const sel = 'button, a, input, textarea, select, [role=button], [role=tab], [role=switch], [role=slider], [contenteditable=true], label'
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect()
      const hidden = r.width === 0 || r.height === 0
      if (hidden && !(el.tagName === 'INPUT' && el.type === 'file')) continue
      out.push({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') || undefined,
        role: el.getAttribute('role') || undefined,
        text: (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 80) || undefined,
        aria: el.getAttribute('aria-label') || undefined,
        placeholder: el.getAttribute('placeholder') || undefined,
        testid: el.getAttribute('data-testid') || undefined,
        name: el.getAttribute('name') || undefined,
        accept: el.getAttribute('accept') || undefined,
        href: el.getAttribute('href') || undefined,
        disabled: el.disabled || el.getAttribute('aria-disabled') === 'true' || undefined,
        box: hidden ? 'hidden' : [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      })
    }
    return out
  })
  const aria = await page.locator('body').ariaSnapshot().catch((e) => `ariaSnapshot 失败: ${e.message}`)
  await writeFile(file, JSON.stringify({url: page.url(), items}, null, 1) + '\n\n' + aria)
}
