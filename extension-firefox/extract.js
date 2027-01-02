// Injecté dans la page de la boutique : renvoie les produits affichés. Ne modifie pas la page et n'envoie rien.
;(() => {
  const CFA = String.raw`f\.?\s?cfa|cfa|xof|f(?![a-z])`
  const AUTRES = String.raw`€|eur|\$|usd|£|gbp|dh|mad`
  const NOMBRE = String.raw`\d{1,3}(?:[\s\u00a0\u202f.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`
  const PRIX = new RegExp(`(?:(${CFA}|${AUTRES})\\s*)?(${NOMBRE})\\s*(${CFA}|${AUTRES})?`, 'i')

  const text = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length)

  /** « 1 550 FCFA » → { montant: 1550, cfa: true } ; null sans devise. */
  function parsePrice(s) {
    const m = PRIX.exec(String(s).trim())
    const devise = m && (m[3] || m[1])
    if (!devise) return null
    // Un séparateur suivi de trois chiffres sépare les milliers ; suivi d'un ou deux à la fin, les décimales.
    const brut = m[2].replace(/[\s\u00a0\u202f]/g, '').replace(/[.,](?=\d{3}(?:\D|$))/g, '').replace(',', '.')
    const montant = Number(brut)
    return montant > 0 ? { montant, cfa: new RegExp(`^(?:${CFA})$`, 'i').test(devise) } : null
  }

  /** Prix du panier, des menus ou du pied de page : ce ne sont pas des produits de la page. */
  const outside = (el) => {
    if (el.closest('nav,footer,dialog,[role="dialog"]')) return true
    const header = el.closest('header')
    return !!header && !header.closest('article,li,a')
  }

  const struck = (el, root) => {
    for (let e = el; e; e = e.parentElement) {
      if (/^(DEL|S|STRIKE)$/.test(e.tagName) || getComputedStyle(e).textDecorationLine.includes('line-through')) return true
      if (e === root) break
    }
    return false
  }

  /** Plus petits éléments qui contiennent un prix et rien d'autre. */
  function priceLeaves(root) {
    const out = []
    for (const el of root.querySelectorAll('p,span,div,strong,b,bdi,ins,em,td,h2,h3,h4,h5,small')) {
      const t = el.textContent
      if (t.length > 40 || !/\d/.test(t)) continue
      const s = text(el)
      const m = PRIX.exec(s)
      if (!m || !(m[3] || m[1]) || m[0].trim().length < s.length - 3) continue
      if (!visible(el) || outside(el) || [...el.children].some((c) => parsePrice(text(c)))) continue
      out.push(el)
    }
    return out
  }

  function imageOf(img) {
    if (!img) return null
    const candidats = [img.currentSrc, img.getAttribute('data-src'), img.getAttribute('data-lazy-src'), img.src, img.srcset?.split(/\s/)[0]]
    const src = candidats.find((s) => s && !s.startsWith('data:'))
    if (!src) return null
    const url = new URL(src, location.href)
    // Images Next.js (Auchan) : demander une taille suffisante plutôt que la vignette affichée.
    if (url.pathname === '/_next/image') url.searchParams.set('w', '640')
    return /^https?:$/.test(url.protocol) ? url.href : null
  }

  const referenceIn = (url) => {
    const m = /^https:\/\/(?:[\w-]+\.)*auchan\.sn\/produit\/.*?-(\d{5,})\/?$/.exec(url.split(/[?#]/)[0])
    return m ? m[1] : ''
  }

  const product = (p) => {
    const nom = String(p.nom ?? '').replace(/\s+/g, ' ').trim()
    if (nom.length < 2 || !p.prix) return null
    return {
      nom, prix: p.prix.montant, cfa: p.prix.cfa, url: p.url, image: p.image ?? null,
      reference: String(p.reference ?? '').trim().slice(0, 255), unite: p.unite ?? '', marque: String(p.marque ?? '').trim(),
      description: String(p.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 2000),
    }
  }

  // --- Données structurées (schema.org) : fiables quand la boutique en fournit
  function structured() {
    const found = []
    const walk = (n) => {
      if (Array.isArray(n)) return n.forEach(walk)
      if (!n || typeof n !== 'object') return
      const types = [].concat(n['@type'] ?? [])
      if (types.includes('Product') || types.includes('ProductGroup')) found.push(n)
      else for (const k of ['@graph', 'itemListElement', 'item', 'mainEntity', 'hasVariant']) walk(n[k])
    }
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        walk(JSON.parse(s.textContent))
      } catch {
        // bloc mal formé : on lit la page elle-même
      }
    }
    return found.map((n) => {
      const offer = [].concat(n.offers ?? [])[0] ?? {}
      const montant = Number(offer.price ?? offer.lowPrice ?? offer.priceSpecification?.price)
      const devise = offer.priceCurrency ?? offer.priceSpecification?.priceCurrency ?? ''
      const image = [].concat(n.image ?? [])[0]
      const src = typeof image === 'string' ? image : image?.url ?? image?.contentUrl
      let url = location.href
      let img = null
      try {
        url = new URL(n.url ?? offer.url ?? location.href, location.href).href
        img = src ? new URL(src, location.href).href : null
      } catch {
        // adresse mal formée
      }
      return product({
        nom: n.name, prix: montant > 0 ? { montant, cfa: !devise || /^(xof|cfa|fcfa)$/i.test(devise) } : null, url, image: img,
        reference: n.sku ?? n.gtin13 ?? n.mpn, marque: typeof n.brand === 'string' ? n.brand : n.brand?.name, description: n.description,
      })
    }).filter(Boolean)
  }

  // --- Cartes de produits : on part de chaque prix et on remonte jusqu'au bloc qui a aussi un lien et une image
  const linksIn = (el) => {
    const set = new Set()
    for (const a of [...(el.matches('a[href]') ? [el] : []), ...el.querySelectorAll('a[href]')]) {
      const u = a.href.split(/[?#]/)[0]
      if (/^https?:/.test(u) && u !== location.href.split(/[?#]/)[0]) set.add(u)
    }
    return set
  }

  function cards(leaves, titre) {
    const byCard = new Map()
    for (const leaf of leaves) {
      let card = null
      for (let e = leaf, i = 0; e && e !== document.body && i < 9; e = e.parentElement, i++) {
        if (e.querySelector('img') && (e.matches('a[href]') || e.querySelector('a[href]'))) {
          card = e
          break
        }
      }
      // Un bloc avec beaucoup de liens est une liste entière, pas un produit.
      if (!card || card.querySelectorAll('img').length > 6 || linksIn(card).size > 6) continue
      byCard.set(card, [...(byCard.get(card) ?? []), leaf])
    }
    const out = []
    for (const [card, prices] of byCard) {
      // Un bloc qui contient le titre de la fiche ou d'autres cartes n'est pas un produit : son prix serait donné au mauvais article.
      if ((titre && card.contains(titre)) || [...byCard.keys()].some((c) => c !== card && card.contains(c))) continue
      const actuels = prices.filter((p) => !struck(p, card))
      const prix = (actuels.length ? actuels : prices).map((p) => parsePrice(text(p))).sort((a, b) => a.montant - b.montant)[0]
      const link = card.matches('a[href]') ? card : card.querySelector('a[href*="produit"],a[href*="product"]') ?? card.querySelector('a[href]')
      const img = [...card.querySelectorAll('img')].find((i) => imageOf(i))
      const intitule = card.querySelector('h1,h2,h3,h4,h5,h6,[itemprop="name"],[class*="product-title"],[class*="product-name"],[class*="product_title"]')
      const nom = [text(intitule), img?.alt, link.title, text(link)].find((n) => n && n.length > 1 && n.length < 200 && !parsePrice(n))
      const unite = [...card.querySelectorAll('span,small,p,div')].map(text).find((t) => /^\/?\s*(kg|lt?|pi[eè]ce|pcs?)$/i.test(t))
      const url = link.href.split('#')[0]
      const sku = card.querySelector('[data-product_sku],[data-sku]')
      out.push(product({ nom, prix, url, image: imageOf(img), unite, reference: referenceIn(url) || sku?.dataset.product_sku || sku?.dataset.sku }))
    }
    return out.filter(Boolean)
  }

  // --- Fiche d'un produit : le titre principal et le premier prix dans le même bloc
  const meta = (name) => document.querySelector(`meta[property="${name}"],meta[name="${name}"]`)?.content ?? ''

  function main(leaves) {
    const h1 = document.querySelector('h1')
    const fiche = /\/(produits?|products?|p|dp|item)\//i.test(location.pathname) || meta('og:type') === 'product' || meta('product:price:amount')
    if (!h1 || !fiche) return null
    const suivants = leaves.filter((l) => h1.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING)
    let bloc = h1
    while (bloc && !suivants.some((l) => bloc.contains(l))) bloc = bloc.parentElement
    const prix = suivants.filter((l) => bloc?.contains(l) && !struck(l, bloc)).map((l) => parsePrice(text(l)))[0]
    const nom = text(h1)
    const img = [...document.querySelectorAll('img')].find((i) => i.alt && i.alt.trim() === nom && imageOf(i))
    const titreDesc = [...document.querySelectorAll('h2,h3')].filter((h) => /^description/i.test(text(h))).pop()
    const ref = /r[ée]f(?:[ée]rence)?\s*\.?\s*:\s*([\w-]{3,})/i.exec((bloc ?? document.body).innerText ?? '')
    let og = null
    try {
      og = meta('og:image') ? new URL(meta('og:image'), location.href).href : null
    } catch {
      // adresse mal formée
    }
    return product({
      nom, prix, url: location.href.split('#')[0], image: imageOf(img) ?? og, reference: referenceIn(location.href) || ref?.[1],
      description: text(titreDesc?.nextElementSibling),
    })
  }

  function extract() {
    const leaves = priceLeaves(document.body)
    const fiche = main(leaves)
    const json = structured()
    const seen = new Map()
    // La fiche ouverte d'abord, complétée par les données structurées, puis les produits de la liste.
    const ajoute = (p) => {
      if (!p) return
      const key = p.url.split(/[?#]/)[0]
      const old = seen.get(key)
      if (!old) return seen.set(key, { ...p, key })
      for (const k of ['image', 'reference', 'marque', 'description', 'unite']) old[k] ||= p[k]
    }
    const ici = location.href.split(/[?#]/)[0]
    const principal = fiche ?? json.find((p) => json.length === 1 || p.url.split(/[?#]/)[0] === ici)
    ajoute(principal && { ...principal, url: location.href })
    json.filter((p) => json.length > 1 || p.url.split(/[?#]/)[0] !== ici || !fiche).forEach(ajoute)
    if (fiche && json.length === 1) ajoute({ ...json[0], url: location.href })
    cards(leaves, fiche ? document.querySelector('h1') : null).forEach(ajoute)
    const host = location.hostname.replace(/^www\./, '')
    return {
      host,
      boutique: /(^|\.)auchan\.sn$/.test(host) ? 'Auchan' : meta('og:site_name') || host.split('.').slice(-2)[0].replace(/^./, (c) => c.toUpperCase()),
      rayon: principal ? '' : text(document.querySelector('h1')).slice(0, 100),
      fiche: principal ? ici : null,
      produits: [...seen.values()].slice(0, 300),
    }
  }

  // La page change sans se recharger (pagination, filtres) : prévenir le panneau, une seule fois par salve.
  if (!globalThis.__buboObserver) {
    let timer = 0
    globalThis.__buboObserver = new MutationObserver(() => {
      clearTimeout(timer)
      timer = setTimeout(() => browser.runtime.sendMessage({ type: 'bubo:changed' }).catch(() => {}), 700)
    })
    globalThis.__buboObserver.observe(document.body, { childList: true, subtree: true })
  }
  return extract()
})()
