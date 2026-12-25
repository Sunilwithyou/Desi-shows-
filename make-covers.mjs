// Nuvio collection covers with fanned show posters (no API key needed).
// Posters come from images.metahub.space (public Stremio poster CDN) by IMDb id.
// Output: covers/<id>.jpg and collections.json (import this file into Nuvio).
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import fs from 'node:fs';
const MOCK = process.env.MOCK === '1';
const ROOT = new URL('./', import.meta.url).pathname;
const OUT = ROOT + 'covers/';
fs.mkdirSync(OUT, { recursive: true });
const F = n => fs.existsSync(ROOT + n) ? ROOT + n : ROOT + 'fonts/' + n;
GlobalFonts.registerFromPath(F('Poppins_800ExtraBold.ttf'), 'PopB');
GlobalFonts.registerFromPath(F('Poppins_500Medium.ttf'), 'PopM');
GlobalFonts.registerFromPath(F('NotoSansTelugu_700Bold.ttf'), 'Tel');
GlobalFonts.registerFromPath(F('NotoSansDevanagari_700Bold.ttf'), 'Dev');
GlobalFonts.registerFromPath(F('NotoSansTamil_700Bold.ttf'), 'Tam');
const JOBS = JSON.parse(fs.readFileSync(ROOT + 'covers.json', 'utf8'));
function mockPoster(i, hue) {
  const c = createCanvas(342, 513), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 342, 513);
  g.addColorStop(0, `hsl(${hue + i * 40},70%,45%)`); g.addColorStop(1, `hsl(${hue + i * 40 + 60},70%,15%)`);
  x.fillStyle = g; x.fillRect(0, 0, 342, 513);
  x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '800 40px PopB'; x.fillText('POSTER ' + (i + 1), 40, 460);
  return c;
}

function rr(x, X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }

async function findIds(names, type) {
  const out = [];
  for (const n of names || []) {
    const [q, y] = Array.isArray(n) ? n : [n, ''];
    try {
      const r = await fetch('https://v3-cinemeta.strem.io/catalog/' + (type || 'movie') + '/top/search=' + encodeURIComponent(q) + '.json');
      const d = await r.json(); const m = d.metas || [];
      const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const hit = m.find(v => norm(v.name) === norm(q) && (!y || String(v.releaseInfo || v.year || '').startsWith(String(y))))
        || m.find(v => norm(v.name) === norm(q))
        || m.find(v => norm(v.name).startsWith(norm(q)) && (!y || String(v.releaseInfo || v.year || '').startsWith(String(y))));
      if (hit && hit.id && hit.id.startsWith('tt')) out.push(hit.id);
    } catch { }
  }
  return out;
}

async function cover(file, badge, t1, t2, accent, ids, sub, nativeFont, names, type, art) {
  const W = 1280, H = 720, c = createCanvas(W, H), x = c.getContext('2d');
  const posters = [];
  if (names && names.length) ids = [...new Set([...ids, ...(await findIds(names, type))])];
  for (const tt of ids) {
    if (posters.length >= 3) break;
    try { const r = await fetch('https://images.metahub.space/poster/medium/' + tt + '/img'); if (!r.ok) throw 0; posters.push(await loadImage(Buffer.from(await r.arrayBuffer()))); } catch { }
  }
  const hasDesign = [ROOT + 'design-' + file + '.jpg', ROOT + 'design/' + file + '.jpg'].some(p => fs.existsSync(p));
  if (!posters.length && !MOCK && hasDesign) return false;
  if (MOCK) while (posters.length < 3) posters.push(mockPoster(posters.length, accent.length * 30));
  // background
  x.fillStyle = '#0e0b10'; x.fillRect(0, 0, W, H);
  const hero = posters[0];
  if (hero) { x.save(); x.filter = 'blur(38px)'; x.globalAlpha = .55; x.drawImage(hero, 380, -260, 1000, 1500); x.restore(); }
  const ov = x.createLinearGradient(0, 0, W, 0); ov.addColorStop(0, 'rgba(14,11,16,.97)'); ov.addColorStop(.42, 'rgba(14,11,16,.88)'); ov.addColorStop(1, 'rgba(14,11,16,.25)');
  x.fillStyle = ov; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(240, 360, 0, 240, 360, 520); glow.addColorStop(0, accent + '33'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  // posters: back left, back right, front
  const slot = [[760, 372, -11, .84], [1190, 372, 11, .84], [975, 360, 0, 1]];
  const order = [1, 2, 0];
  order.forEach((pi, k) => {
    const p = posters[pi]; if (!p) return;
    const [cx, cy, rot, sc] = slot[k], w = 300 * sc, h = 450 * sc;
    x.save(); x.translate(cx, cy); x.rotate(rot * Math.PI / 180);
    x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 50; x.shadowOffsetY = 24;
    rr(x, -w / 2, -h / 2, w, h, 18); x.fillStyle = '#000'; x.fill();
    x.shadowColor = 'transparent'; x.clip(); x.drawImage(p, -w / 2, -h / 2, w, h);
    if (k < 2) { x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(-w / 2, -h / 2, w, h); }
    x.restore();
    x.save(); x.translate(cx, cy); x.rotate(rot * Math.PI / 180); rr(x, -w / 2, -h / 2, w, h, 18); x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 2; x.stroke(); x.restore();
  });
  if (!posters.length && art) {
    // no posters: glowing TV frame with native-script word
    const g2 = x.createRadialGradient(975, 360, 0, 975, 360, 420); g2.addColorStop(0, accent + '55'); g2.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g2; x.fillRect(560, 0, 720, 720);
    x.save(); x.translate(975, 340); x.rotate(-4 * Math.PI / 180);
    rr(x, -250, -160, 500, 320, 36); x.fillStyle = 'rgba(255,255,255,.05)'; x.fill();
    x.lineWidth = 6; x.strokeStyle = accent + 'cc'; x.stroke();
    x.beginPath(); x.moveTo(-70, 200); x.lineTo(70, 200); x.lineWidth = 8; x.lineCap = 'round'; x.strokeStyle = accent + '99'; x.stroke();
    let fs2 = 120; x.font = `800 ${fs2}px Tel`; while (x.measureText(art).width > 420 && fs2 > 40) { fs2 -= 6; x.font = `800 ${fs2}px Tel`; }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = accent; x.shadowBlur = 30; x.fillStyle = '#fff'; x.fillText(art, 0, 0);
    x.restore(); x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  }
  // badge
  x.font = '800 24px PopB';
  const bw = x.measureText(badge).width + 40;
  rr(x, 80, 196, bw, 46, 23); x.fillStyle = accent + '2e'; x.fill(); x.strokeStyle = accent + '88'; x.lineWidth = 2; x.stroke();
  x.fillStyle = accent; x.fillText(badge, 100, 228);
  // titles
  const fit = (txt, font, max, size) => { let s = size; do { x.font = `800 ${s}px ${font}`; s -= 4; } while (x.measureText(txt).width > max && s > 40); return s + 4; };
  const s1 = fit(t1, 'PopB', 540, 104);
  x.font = `800 ${s1}px PopB`; x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 20;
  x.fillText(t1, 78, 340);
  if (t2) { const f2 = nativeFont || 'PopB'; const s2 = fit(t2, f2, 540, 104); x.font = `800 ${s2}px ${f2}`; x.fillStyle = accent; x.fillText(t2, 78, 340 + s2 * 1.02); }
  x.shadowBlur = 0;
  x.font = '500 30px PopM'; x.fillStyle = 'rgba(255,255,255,.78)';
  x.fillText(sub, 82, t2 ? 520 : 420);
  fs.writeFileSync(OUT + file + '.jpg', c.toBuffer('image/jpeg', 86));
  return true;
}


let made = 0, copied = 0;
for (const j of JOBS) {
  let ok = false;
  try { ok = await cover(j.id, j.badge, j.t1, j.t2, j.accent, j.ids || [], j.sub, j.font, j.names, j.type, j.art); } catch (e) { console.error(j.id, e.message); }
  if (ok) made++;
  else { const d = [ROOT + 'design-' + j.id + '.jpg', ROOT + 'design/' + j.id + '.jpg'].find(p => fs.existsSync(p)); if (d) { fs.copyFileSync(d, OUT + j.id + '.jpg'); copied++; } }
}
console.log('poster covers:', made, ' design covers:', copied);
const repo = process.env.GITHUB_REPOSITORY || 'USER/REPO';
const base = 'https://raw.githubusercontent.com/' + repo + '/main/covers/';
const tpl = fs.readFileSync(ROOT + 'collections.template.json', 'utf8').split('{{BASE}}').join(base);
fs.writeFileSync(ROOT + 'collections.json', tpl);
console.log('collections.json written for', repo);
