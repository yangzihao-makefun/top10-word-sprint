// Fastest Top-10 Word Frequency Sprint in Node.
// Reads /input/<id>.in (lowercase a-z words separated by
// whitespace), writes the top 10 words to /output/<id>.out
// as "<word> <count>", count descending then word ascending.
//
// Speed: one pass over the raw bytes, no string splitting
// and no per-word allocation. Words are counted in a custom
// open-addressing hash table keyed by (hash, start, length)
// into the input buffer; collisions compare the actual
// bytes. Only the distinct words are sorted at the end.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "fs";

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

function top10(buf: Buffer): string {
  let cap = 1 << 15;
  let mask = cap - 1;
  let hashes = new Uint32Array(cap);
  let starts = new Int32Array(cap);
  let lens = new Int32Array(cap);
  let counts = new Int32Array(cap);
  let used = 0;

  function grow() {
    const oh = hashes, os = starts, ol = lens, oc = counts;
    cap <<= 1;
    mask = cap - 1;
    hashes = new Uint32Array(cap);
    starts = new Int32Array(cap);
    lens = new Int32Array(cap);
    counts = new Int32Array(cap);
    for (let i = 0; i < oh.length; i++) {
      if (oc[i] === 0) continue;
      let j = oh[i] & mask;
      while (counts[j] !== 0) j = (j + 1) & mask;
      hashes[j] = oh[i];
      starts[j] = os[i];
      lens[j] = ol[i];
      counts[j] = oc[i];
    }
  }

  const n = buf.length;
  let i = 0;
  while (i < n) {
    // skip separators (anything that is not a-z)
    let c = buf[i];
    if (c < 97 || c > 122) {
      i++;
      continue;
    }
    const start = i;
    let h = 2166136261;
    while (i < n) {
      c = buf[i];
      if (c < 97 || c > 122) break;
      h = Math.imul(h ^ c, 16777619);
      i++;
    }
    const len = i - start;
    const hash = h >>> 0;
    let j = hash & mask;
    for (;;) {
      if (counts[j] === 0) {
        hashes[j] = hash;
        starts[j] = start;
        lens[j] = len;
        counts[j] = 1;
        used++;
        if (used * 10 > cap * 7) grow();
        break;
      }
      if (hashes[j] === hash && lens[j] === len) {
        const s = starts[j];
        let same = true;
        for (let k = 0; k < len; k++) {
          if (buf[s + k] !== buf[start + k]) {
            same = false;
            break;
          }
        }
        if (same) {
          counts[j]++;
          break;
        }
      }
      j = (j + 1) & mask;
    }
  }

  // collect distinct words; if there are more than 10, first
  // find the 10th-highest count and keep only words at or
  // above it, so the lexicographic sort stays tiny
  let idx: number[] = [];
  for (let j = 0; j < cap; j++) if (counts[j] > 0) idx.push(j);
  if (idx.length > 10) {
    const cs = new Int32Array(idx.length);
    for (let t = 0; t < idx.length; t++) cs[t] = counts[idx[t]];
    cs.sort();
    const threshold = cs[cs.length - 10];
    idx = idx.filter((j) => counts[j] >= threshold);
  }
  idx.sort((a, b) => {
    if (counts[a] !== counts[b]) return counts[b] - counts[a];
    const sa = starts[a], sb = starts[b];
    const la = lens[a], lb = lens[b];
    const m = la < lb ? la : lb;
    for (let k = 0; k < m; k++) {
      const d = buf[sa + k] - buf[sb + k];
      if (d !== 0) return d;
    }
    return la - lb;
  });

  let out = "";
  const lim = idx.length < 10 ? idx.length : 10;
  for (let t = 0; t < lim; t++) {
    const j = idx[t];
    out += buf.toString("ascii", starts[j], starts[j] + lens[j]);
    out += " " + counts[j] + "\n";
  }
  return out;
}

mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(inDir)) {
  if (!f.endsWith(".in")) continue;
  const buf = readFileSync(inDir + "/" + f);
  writeFileSync(outDir + "/" + f.slice(0, -3) + ".out", top10(buf));
}
