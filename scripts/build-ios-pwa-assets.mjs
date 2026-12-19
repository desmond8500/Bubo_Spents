#!/usr/bin/env node
/**
 * Écrans de démarrage de la PWA sur iPhone et iPad.
 *
 * Safari ne fabrique pas d'écran de démarrage à partir du manifest : sans une image <link rel="apple-touch-startup-image">
 * à la taille exacte de l'appareil, l'application installée s'ouvre sur un écran blanc. Ce script :
 *  1. découpe le logo dans assets/splash.png et assets/splash-dark.png ;
 *  2. le pose au centre d'une image à la taille de chaque iPhone / iPad (clair et sombre, portrait et paysage pour iPad) ;
 *  3. écrit les images dans public/splash/ et les balises correspondantes dans index.html (entre les marqueurs).
 *
 * Usage : npm run assets:ios   (à relancer si le logo ou les couleurs changent)
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = resolve(root, 'public/splash')

/** Taille CSS (portrait) et densité de chaque écran. */
const PHONES = [
  [440, 956, 3], // iPhone 16 / 17 Pro Max
  [420, 912, 3], // iPhone Air
  [402, 874, 3], // iPhone 16 / 17 Pro, iPhone 17
  [430, 932, 3], // iPhone 14 Pro Max, 15 / 16 Plus, 15 Pro Max
  [393, 852, 3], // iPhone 14 Pro, 15, 15 Pro, 16, 16e
  [428, 926, 3], // iPhone 12 / 13 Pro Max, 14 Plus
  [390, 844, 3], // iPhone 12, 13, 14, 12 / 13 Pro
  [375, 812, 3], // iPhone X, XS, 11 Pro, 12 / 13 mini
  [414, 896, 3], // iPhone XS Max, 11 Pro Max
  [414, 896, 2], // iPhone XR, 11
  [414, 736, 3], // iPhone 6+ à 8 Plus
  [375, 667, 2], // iPhone 6 à 8, SE 2 et 3
  [320, 568, 2], // iPhone SE 1
]
const TABLETS = [
  [1032, 1376, 2], // iPad Pro 13" (M4)
  [1024, 1366, 2], // iPad Pro 12,9", iPad Air 13"
  [834, 1210, 2], // iPad Pro 11" (M4)
  [834, 1194, 2], // iPad Pro 11"
  [820, 1180, 2], // iPad Air 10,9", iPad 10e gén.
  [834, 1112, 2], // iPad Air 10,5"
  [810, 1080, 2], // iPad 10,2"
  [768, 1024, 2], // iPad 9,7", iPad mini 5
  [744, 1133, 2], // iPad mini 6 / 7
]

const THEMES = [
  { name: 'light', source: 'assets/splash.png', scheme: 'light' },
  { name: 'dark', source: 'assets/splash-dark.png', scheme: 'dark' },
]

/** Logo découpé (sans le fond) et couleur du fond, pris dans l'image source. */
async function loadTheme(source) {
  const file = resolve(root, source)
  const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
  const background = { r: data[0], g: data[1], b: data[2], alpha: 1 }
  const logo = await sharp(file).trim({ threshold: 12 }).png().toBuffer()
  return { background, logo }
}

const screens = []
for (const [w, h, dpr] of PHONES) screens.push({ w, h, dpr, orientation: 'portrait', tablet: false })
for (const [w, h, dpr] of TABLETS) {
  screens.push({ w, h, dpr, orientation: 'portrait', tablet: true })
  screens.push({ w, h, dpr, orientation: 'landscape', tablet: true })
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const links = []
for (const theme of THEMES) {
  const { background, logo } = await loadTheme(theme.source)
  for (const s of screens) {
    const pxW = (s.orientation === 'portrait' ? s.w : s.h) * s.dpr
    const pxH = (s.orientation === 'portrait' ? s.h : s.w) * s.dpr
    // Le logo occupe environ 128 points CSS, comme l'icône d'un écran de démarrage natif.
    const logoSize = Math.round((s.tablet ? 160 : 128) * s.dpr)
    const resized = await sharp(logo).resize(logoSize, logoSize, { fit: 'contain', background }).png().toBuffer()
    const name = `${theme.name}-${pxW}x${pxH}.png`
    await sharp({ create: { width: pxW, height: pxH, channels: 4, background } })
      .composite([{ input: resized, gravity: 'center' }])
      .flatten({ background })
      .png({ palette: true, quality: 90, compressionLevel: 9 })
      .toFile(resolve(outDir, name))
    const media =
      `(device-width: ${s.w}px) and (device-height: ${s.h}px) and (-webkit-device-pixel-ratio: ${s.dpr})` +
      ` and (orientation: ${s.orientation}) and (prefers-color-scheme: ${theme.scheme})`
    links.push(`    <link rel="apple-touch-startup-image" media="${media}" href="/splash/${name}" />`)
  }
}

const indexFile = resolve(root, 'index.html')
const html = readFileSync(indexFile, 'utf8')
const START = '<!-- ios-splash:start -->'
const END = '<!-- ios-splash:end -->'
const block = `${START}\n${links.join('\n')}\n    ${END}`
const pattern = new RegExp(`${START}[\\s\\S]*?${END}`)
if (!pattern.test(html)) throw new Error(`index.html : marqueurs ${START} / ${END} introuvables`)
writeFileSync(indexFile, html.replace(pattern, block))

console.log(`${links.length} écrans de démarrage écrits dans public/splash/ et index.html`)
