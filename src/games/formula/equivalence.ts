/**
 * Formula zanjiri: o'quvchi tuzgan ketma-ketlik to'g'ri formulaga matematik jihatdan tengmi?
 *  - qo'shish va ko'paytirishda tartib ahamiyatsiz:  F = a · m  ≡  F = m · a,  c² = b² + a²
 *  - tenglama tomonlarini almashtirish mumkin:       m · a = F  ≡  F = m · a  (kimyoviy reaksiyalardan tashqari)
 *  - ayirish va bo'lish tartibi saqlanadi:            U / R  ≠  R / U
 * Tokenlarni tahlil qilib bo'lmasa — oddiy aniq solishtirishga qaytadi.
 */

type Node = { k: 'atom'; v: string } | { k: 'sum'; terms: { neg: boolean; n: Node }[] } | { k: 'prod'; fs: Node[] } | { k: 'div'; a: Node; b: Node };

const OPS = new Set(['+', '-', '·', '/', '(', ')', '=']);

function parse(tokens: string[]): Node {
  let i = 0;
  const peek = () => tokens[i];
  const expr = (): Node => {
    const terms: { neg: boolean; n: Node }[] = [{ neg: false, n: term() }];
    while (peek() === '+' || peek() === '-') {
      const neg = tokens[i++] === '-';
      terms.push({ neg, n: term() });
    }
    return terms.length === 1 && !terms[0].neg ? terms[0].n : { k: 'sum', terms };
  };
  const term = (): Node => {
    let left = factor();
    let fs: Node[] = [left];
    while (peek() === '·' || peek() === '/') {
      const op = tokens[i++];
      const right = factor();
      if (op === '·') fs.push(right);
      else {
        left = fs.length === 1 ? fs[0] : { k: 'prod', fs };
        left = { k: 'div', a: left, b: right };
        fs = [left];
      }
    }
    return fs.length === 1 ? fs[0] : { k: 'prod', fs };
  };
  const factor = (): Node => {
    const t = tokens[i++];
    if (t === '(') {
      const e = expr();
      if (tokens[i++] !== ')') throw new Error('qavs yopilmagan');
      return e;
    }
    if (t === undefined || OPS.has(t)) throw new Error('kutilmagan belgi');
    return { k: 'atom', v: t };
  };
  const root = expr();
  if (i !== tokens.length) throw new Error('ortiqcha belgi');
  return root;
}

function canon(n: Node): string {
  switch (n.k) {
    case 'atom': return n.v;
    case 'div': return `(${canon(n.a)})/(${canon(n.b)})`;
    case 'prod': {
      // ichki ko'paytmalarni yoyamiz va saralaymiz
      const flat: string[] = [];
      for (const f of n.fs) {
        if (f.k === 'prod') flat.push(...f.fs.map(canon));
        else flat.push(canon(f));
      }
      return `[${flat.sort().join('·')}]`;
    }
    case 'sum': {
      const flat: string[] = [];
      for (const t of n.terms) {
        if (t.n.k === 'sum' && !t.neg) flat.push(...t.n.terms.map(x => (x.neg ? '-' : '+') + canon(x.n)));
        else flat.push((t.neg ? '-' : '+') + canon(t.n));
      }
      return `{${flat.sort().join('')}}`;
    }
  }
}

function canonEquation(tokens: string[], allowSwap: boolean): string[] {
  const eq = tokens.indexOf('=');
  if (eq < 0 || tokens.indexOf('=', eq + 1) >= 0) throw new Error('bitta = bo\'lishi kerak');
  const l = canon(parse(tokens.slice(0, eq)));
  const r = canon(parse(tokens.slice(eq + 1)));
  return allowSwap ? [`${l}=${r}`, `${r}=${l}`] : [`${l}=${r}`];
}

export function isEquivalentFormula(user: string[], target: string[], opts: { allowSwap?: boolean } = {}): boolean {
  if (user.join('\u0000') === target.join('\u0000')) return true;
  if (user.length !== target.length) return false; // bloklarning hammasi ishlatilishi shart
  try {
    const t = canonEquation(target, false)[0];
    return canonEquation(user, opts.allowSwap ?? true).includes(t);
  } catch {
    return false;
  }
}
