import {writeFile} from 'node:fs/promises'
import {page,tourPage} from './src/page.mjs'
await writeFile(new URL('./Parallax.html',import.meta.url), await page())
await writeFile(new URL('./index.html',import.meta.url),await tourPage())
console.log('Built Parallax.html and index.html · offline app and chapter player')
