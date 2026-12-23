export type Algorithm = 'Stage6L' | 'Stage6I' | 'Stage5' | 'BPG1' | 'SG1' | 'SPK1' | 'Old';
export type Schedule = 'first' | 'last' | 'power' | 'round-robin' | 'random:713';
export function schedules(algorithm: Algorithm): Schedule[] {
  if (algorithm === 'Old') return ['first', 'last'];
  return ['first', 'last', algorithm === 'SPK1' ? 'round-robin' : 'power', 'random:713'];
}

// Match the development implementation's seeded Python Random.choice and
// shuffle, including bit-length rejection when the list length is a power of 2.
export function seededChoice(seed = 713) {
  const x = new Uint32Array(624);
  x[0] = 19650218;
  const mix = (v: number, m: number) => Math.imul(v ^ (v >>> 30), m);
  for (let i = 1; i < 624; i++) x[i] = mix(x[i - 1], 1812433253) + i;
  let i = 1;
  for (let j = 0; j < 1247; j++) {
    x[i] = j < 624 ? (x[i] ^ mix(x[i - 1], 1664525)) + seed
      : (x[i] ^ mix(x[i - 1], 1566083941)) - i;
    if (++i === 624) { x[0] = x[623]; i = 1; }
  }
  x[0] = 0x80000000;
  i = 624;
  return (length: number) => {
    for (;;) {
      if (i === 624) {
        for (let k = 0; k < 624; k++) {
          const y = (x[k] & 0x80000000) | (x[(k + 1) % 624] & 0x7fffffff);
          x[k] = x[(k + 397) % 624] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
        }
        i = 0;
      }
      let y = x[i++];
      y ^= y >>> 11;
      y ^= (y << 7) & 0x9d2c5680;
      y ^= (y << 15) & 0xefc60000;
      y ^= y >>> 18;
      const j = y >>> Math.clz32(length);
      if (j < length) return j;
    }
  };
}
