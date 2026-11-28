/** Run after `pnpm --filter kice-chart build`. No web server or external assets. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderKiceChart } from '../../packages/kice-chart/dist/index.js';

const examples = dirname(fileURLToPath(import.meta.url));
const root = resolve(examples, '../..');
const output = resolve(process.argv[2] ?? join(root, 'test-results/kice-bar'));
mkdirSync(output, { recursive: true });
function walk(dir, ext) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory()
    ? walk(join(dir, e.name), ext) : extname(e.name) === ext ? [join(dir, e.name)] : []);
}
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const url = p => relative(output, p).split(sep).map(encodeURIComponent).join('/');
const cards = [];
const allSources = walk(join(root, 'references'), '.png');
for (const [group, folders] of Object.entries({
  comparison: ['범주 비교 막대'], composition: ['누적 막대·구성비 띠'],
  related: ['막대·선 복합 그래프', '막대·점 복합 그래프', '좌우 대칭 막대·인구 피라미드'],
})) {
  const refs = allSources.filter(p => folders.includes(basename(dirname(p)).normalize('NFC')));
  const files = walk(join(examples, group), '.json');
  const crops = Object.assign({}, ...files.filter(p => basename(p).startsWith('crops')).map(p => JSON.parse(readFileSync(p, 'utf8'))));
  for (const file of files.sort()) {
    const spec = JSON.parse(readFileSync(file, 'utf8'));
    if (!spec.type?.startsWith('kice-')) continue;
    const id = basename(file, '.json');
    const sourceId = id.match(/\d{4}-(?:JUN|SEP|CSAT)-[a-z0-9]+-Q\d+-[FT]\d+/i)?.[0];
    const source = sourceId && refs.find(p => p.endsWith(sourceId + '.png'));
    const { svg, width, height } = renderKiceChart(spec);
    const target = join(output, group, id + '.svg');
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, svg);
    let reference = '';
    if (source) {
      const png = readFileSync(source);
      const sourceW = png.readUInt32BE(16), sourceH = png.readUInt32BE(20);
      const [x, y, w, h] = crops[id] ?? [0, 0, sourceW, sourceH];
      reference = `<svg class="source" viewBox="${x} ${y} ${w} ${h}" aria-label="원본 도판"><image width="${sourceW}" height="${sourceH}" href="${esc(url(source))}"/></svg>`;
    }
    cards.push(`<article><header>${esc(group)} · <a href="${esc(url(file))}">${esc(id)}</a></header><div class="pair"><figure><div>${reference || '<small>로컬 원본 없음</small>'}</div><figcaption>원본 PNG</figcaption></figure><figure><div><img loading="lazy" src="${esc(url(target))}" alt="재현한 막대 도표"></div><figcaption><a href="${esc(url(target))}">SVG</a> · ${width} × ${height}</figcaption></figure></div></article>`);
  }
}
writeFileSync(join(output, 'index.html'), `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>KICE 막대 도표 대조</title><style>
body{font:16px/1.5 system-ui;margin:2em auto;max-width:1080px;padding:0 1em;color:#222} article{border-top:1px solid #bbb;padding:1em 0}header{font-weight:600}a{color:inherit}.pair{display:flex;gap:1em;align-items:start}figure{flex:1;min-width:0;margin:.5em 0}figure div{background:white}.source,img{display:block;max-width:100%;width:100%;height:auto}figcaption{font-size:.8em;color:#555;margin-top:.4em}input{font:inherit;padding:.35em .5em}.overlay .pair{display:grid;grid-template-columns:1fr}.overlay figure{grid-area:1/1;margin:0}.overlay figure+figure{opacity:.5}.overlay figcaption{display:none}small{color:#666}</style>
<h1>막대 도표 원본 대조</h1><p>${cards.length}개 SVG · 원본은 로컬 references 폴더에서 읽습니다. 크롭 정보가 있는 경우 해당 영역만 표시합니다.</p><label>도판 검색 <input type="search" id="filter" placeholder="예: chem1-Q16"></label> <label><input type="checkbox" id="overlay"> 원본 위에 SVG 겹치기 (50%)</label>${cards.join('\n')}<script>document.querySelector('#overlay').onchange=e=>document.body.classList.toggle('overlay',e.target.checked);document.querySelector('#filter').oninput=e=>{for(const card of document.querySelectorAll('article'))card.hidden=!card.querySelector('header').textContent.toLowerCase().includes(e.target.value.toLowerCase())}</script></html>`);
console.log(`${cards.length} charts → ${join(output, 'index.html')}`);
