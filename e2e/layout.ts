import type { Page } from '@playwright/test';

export interface LayoutIssue { type: 'page-overflow' | 'offscreen' | 'text-overflow' | 'overlap'; where: string; detail: string }

/**
 * Telefon ekranidagi joylashuv xatolarini topadi:
 *  - page-overflow: sahifa gorizontal aylanadi
 *  - offscreen: ko'rinadigan element ekranning o'ng chetidan chiqib ketgan
 *  - text-overflow: matn o'z qutisiga sig'magan (so'z qutidan toshgan yoki kesilgan)
 *  - overlap: matn tugma/havola/maydon ustiga chiqqan
 * Ataylab aylanadigan bloklar (overflow-x: auto/scroll), ellipsis bilan kesilgan matn va bezaklar (aria-hidden) hisobga olinmaydi.
 */
export async function findLayoutIssues(page: Page): Promise<LayoutIssue[]> {
  return page.evaluate(() => {
    const issues: { type: string; where: string; detail: string }[] = [];
    const vw = document.documentElement.clientWidth;
    const describe = (el: Element) => {
      const txt = (el as HTMLElement).innerText?.trim().replace(/\s+/g, ' ').slice(0, 40) || el.getAttribute('aria-label') || '';
      const cls = String((el as HTMLElement).className || '').split(' ').filter(Boolean).slice(0, 3).join('.');
      return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} «${txt}»`;
    };
    const isVisible = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      for (let e: Element | null = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
        if (e.getAttribute('aria-hidden') === 'true') return false;
      }
      return true;
    };
    const inScroller = (el: Element) => {
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const ox = getComputedStyle(e).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
      return false;
    };
    const clippedByAncestor = (el: Element) => {
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.overflowX === 'hidden' || cs.overflowX === 'clip') return e;
      }
      return null;
    };

    if (document.documentElement.scrollWidth > vw + 1) {
      issues.push({ type: 'page-overflow', where: 'html', detail: `scrollWidth ${document.documentElement.scrollWidth} > ${vw}` });
    }

    const all = [...document.body.querySelectorAll('*')].filter(el => !(el instanceof SVGElement && el.tagName !== 'svg'));
    const textEls = all.filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && isVisible(el));
    const controls = all.filter(el => el.matches('button, a[href], input, select, textarea, [role=button], [role=link]') && isVisible(el));

    for (const el of all) {
      if (!isVisible(el) || inScroller(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 && r.width < vw * 3) {
        const clip = clippedByAncestor(el);
        // Ataylab kesilgan bezak (masalan, fon dog'i) emas, kontent bo'lsa
        if (!clip && (el.matches('button, a, input, p, h1, h2, h3, h4, span, label, img') || textEls.includes(el))) {
          issues.push({ type: 'offscreen', where: describe(el), detail: `right ${Math.round(r.right)} > ${vw}` });
        }
      }
    }

    for (const el of textEls) {
      if (inScroller(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.textOverflow === 'ellipsis' || cs.display === 'inline') continue;
      // Ataylab tashqariga chiqadigan bezak (masalan, qizil qalam doirasi) — matn toshishi emas
      if ([...el.children].some(c => c.getAttribute('aria-hidden') === 'true' && getComputedStyle(c).position === 'absolute')) continue;
      const he = el as HTMLElement;
      if (he.clientWidth <= 1 && (cs.position === 'absolute' || cs.clip !== 'auto')) continue; // sr-only
      if (he.scrollWidth > he.clientWidth + 2 && he.clientWidth > 0) {
        issues.push({ type: 'text-overflow', where: describe(el), detail: `matn ${he.scrollWidth}px, quti ${he.clientWidth}px` });
      }
    }

    // Matnni kesib turgan ota elementlar (overflow: hidden/clip/auto, truncate) — ko'rinadigan qism shu bilan cheklanadi
    const clipBox = (el: Element) => {
      let box = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
          const r = e.getBoundingClientRect();
          box = { left: Math.max(box.left, r.left), top: Math.max(box.top, r.top), right: Math.min(box.right, r.right), bottom: Math.min(box.bottom, r.bottom) };
        }
      }
      return box;
    };

    const fixedBar = (el: Element) => {
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') return e;
      return null;
    };
    // Kontent pastki qotirilgan menyu ostidan aylanib o'tadi — bu xato emas. Sahifa oxirigacha aylantirilganda ham chiqmasa — xato
    const scrollsClear = (a: Element, b: Element) => {
      const fa = fixedBar(a), fb = fixedBar(b);
      if (Boolean(fa) === Boolean(fb)) return false;
      const bar = (fa || fb)!.getBoundingClientRect();
      if (bar.bottom < innerHeight - 1 || bar.top < innerHeight / 2) return false;
      const left = document.documentElement.scrollHeight - innerHeight - scrollY;
      return (fa ? b : a).getBoundingClientRect().bottom - left <= bar.top;
    };

    // Matn bo'laklari (glif to'rtburchaklari) tugmalar ustiga chiqqanmi
    for (const el of textEls) {
      const range = document.createRange();
      const cb = clipBox(el);
      for (const node of [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent!.trim())) {
        range.selectNodeContents(node);
        for (const raw of [...range.getClientRects()]) {
          const tr = { left: Math.max(raw.left, cb.left), top: Math.max(raw.top, cb.top), right: Math.min(raw.right, cb.right), bottom: Math.min(raw.bottom, cb.bottom), width: 0 };
          tr.width = tr.right - tr.left;
          if (tr.width < 2 || tr.bottom - tr.top < 2) continue;
          for (const c of controls) {
            if (c === el || c.contains(el) || el.contains(c)) continue;
            const cr = c.getBoundingClientRect();
            const ix = Math.min(tr.right, cr.right) - Math.max(tr.left, cr.left);
            const iy = Math.min(tr.bottom, cr.bottom) - Math.max(tr.top, cr.top);
            if (ix > 3 && iy > 3 && !scrollsClear(el, c)) issues.push({ type: 'overlap', where: describe(el), detail: `${describe(c)} bilan ${Math.round(ix)}x${Math.round(iy)}px` });
          }
        }
      }
    }
    // Takrorlarni olib tashlash
    const seen = new Set<string>();
    return issues.filter(i => { const k = i.type + i.where + i.detail; if (seen.has(k)) return false; seen.add(k); return true; }) as never;
  });
}
