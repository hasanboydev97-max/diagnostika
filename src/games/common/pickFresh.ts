/**
 * Tasodifiy element, lekin oxirgi `memory` ta tanlanganlardan qochadi (savollar ketma-ket takrorlanmasin).
 * `recent` — komponentdagi useRef massivi.
 */
export function pickFresh<T>(list: T[], recent: T[], memory = Math.min(4, Math.floor(list.length / 2))): T {
  const fresh = list.filter(x => !recent.includes(x));
  const pool = fresh.length ? fresh : list;
  const item = pool[Math.floor(Math.random() * pool.length)];
  recent.push(item);
  while (recent.length > memory) recent.shift();
  return item;
}
