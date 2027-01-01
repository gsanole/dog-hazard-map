/** true when two times fall on the same calendar day on this phone. */
export function sameLocalDay(a: number | null, b: number): boolean {
  if (a === null) return false;
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}
