// WebKit 能不能把用户选的文件存进 IndexedDB：直接存 File，和存原始字节，各试一次
import {mkdir} from 'node:fs/promises'
import {webkit} from 'playwright'
await mkdir('out/explore-probe', {recursive: true})
const browser = await webkit.launch()
const page = await browser.newPage()
await page.goto('https://example.com')
await page.setContent('<input type=file>')
await page.setInputFiles('input', process.env.SONG_FILE)
console.log('PROBE', JSON.stringify(await page.evaluate(async () => {
  const file = document.querySelector('input').files[0]
  const attempt = (value) => new Promise((done) => {
    const open = indexedDB.open('probe' + Math.random())
    open.onupgradeneeded = () => open.result.createObjectStore('s')
    open.onerror = () => done('open: ' + open.error)
    open.onsuccess = () => {
      try {
        const tx = open.result.transaction('s', 'readwrite')
        tx.objectStore('s').put(value, 'k')
        tx.onabort = tx.onerror = () => done('put: ' + tx.error)
        tx.oncomplete = () => { const g = open.result.transaction('s').objectStore('s').get('k'); g.onsuccess = () => done({ok: true, size: g.result.size ?? g.result.byteLength}) }
      } catch (e) { done('throw: ' + e) }
    }
  })
  return {size: file.size, file: await attempt(file), bytes: await attempt(await file.arrayBuffer())}
})))
await browser.close()
