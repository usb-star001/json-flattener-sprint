'use strict';
const fs = require('fs');
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
const rows = JSON.parse(fs.readFileSync(inDir + '/' + name, 'utf8'));

const colNames = [];
const colByPath = new Map();
const allCols = [];
const allVals = [];
const rowStart = [];
const root = { c: Object.create(null), col: -1, path: '' };

function walk(obj, node) {
  const dict = node.c;
  for (const k in obj) {
    const v = obj[k];
    const e = dict[k];
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      let child;
      if (e === undefined) {
        child = { c: Object.create(null), col: -1, path: node.path === '' ? k : node.path + '.' + k };
        dict[k] = child;
      } else if (typeof e === 'number') {
        child = { c: Object.create(null), col: e, path: colNames[e] };
        dict[k] = child;
      } else {
        child = e;
      }
      walk(v, child);
    } else {
      let col;
      if (typeof e === 'number') {
        col = e;
      } else if (e === undefined) {
        const path = node.path === '' ? k : node.path + '.' + k;
        col = colByPath.get(path);
        if (col === undefined) { col = colNames.length; colNames.push(path); colByPath.set(path, col); }
        dict[k] = col;
      } else {
        col = e.col;
        if (col < 0) {
          col = colByPath.get(e.path);
          if (col === undefined) { col = colNames.length; colNames.push(e.path); colByPath.set(e.path, col); }
          e.col = col;
        }
      }
      allCols.push(col);
      if (typeof v === 'string') {
        allVals.push(v.indexOf(',') < 0 && v.indexOf('"') < 0 && v.indexOf('\n') < 0 && v.indexOf('\r') < 0 ? v : '"' + v.replaceAll('"', '""') + '"');
      } else if (v === null) {
        allVals.push('');
      } else if (typeof v === 'object') {
        const s = JSON.stringify(v);
        allVals.push(s.indexOf(',') < 0 && s.indexOf('"') < 0 ? s : '"' + s.replaceAll('"', '""') + '"');
      } else {
        allVals.push(v);
      }
    }
  }
}

for (let r = 0; r < rows.length; r++) {
  rowStart.push(allCols.length);
  walk(rows[r], root);
}
rowStart.push(allCols.length);

const ncols = colNames.length;
const sorted = colNames.slice().sort();
const posOf = new Int32Array(ncols);
for (let i = 0; i < ncols; i++) posOf[colByPath.get(sorted[i])] = i;

let out = '';
for (let i = 0; i < ncols; i++) {
  const s = sorted[i];
  if (i) out += ',';
  out += s.indexOf(',') < 0 && s.indexOf('"') < 0 && s.indexOf('\n') < 0 && s.indexOf('\r') < 0 ? s : '"' + s.replaceAll('"', '""') + '"';
}
out += '\n';

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
const fd = fs.openSync(outDir + '/' + outName, 'w');
const scratch = new Array(ncols).fill('');
const avgCells = rows.length ? allCols.length / rows.length : 0;
if (ncols >= 256 && avgCells * 4 < ncols) {
  const positions = [];
  for (let r = 0; r < rows.length; r++) {
    const s = rowStart[r];
    const e = rowStart[r + 1];
    positions.length = 0;
    for (let j = s; j < e; j++) {
      const p = posOf[allCols[j]];
      scratch[p] = allVals[j];
      positions.push(p);
    }
    positions.sort((a, b) => a - b);
    let prev = -1;
    for (let t = 0; t < positions.length; t++) {
      const p = positions[t];
      const gap = p - prev - 1;
      if (gap > 0) out += ','.repeat(gap);
      if (prev >= 0) out += ',';
      const v = scratch[p];
      out += typeof v === 'string' ? v : '' + v;
      prev = p;
    }
    const trail = prev < 0 ? ncols - 1 : ncols - 1 - prev;
    if (trail > 0) out += ','.repeat(trail);
    out += '\n';
    for (let t = 0; t < positions.length; t++) scratch[positions[t]] = '';
    if (out.length >= 16384) { fs.writeSync(fd, out); out = ''; }
  }
} else {
  for (let r = 0; r < rows.length; r++) {
    const s = rowStart[r];
    const e = rowStart[r + 1];
    for (let j = s; j < e; j++) scratch[posOf[allCols[j]]] = allVals[j];
    out += scratch.join(',') + '\n';
    for (let j = s; j < e; j++) scratch[posOf[allCols[j]]] = '';
    if (out.length >= 16384) { fs.writeSync(fd, out); out = ''; }
  }
}
if (out) fs.writeSync(fd, out);
fs.closeSync(fd);
