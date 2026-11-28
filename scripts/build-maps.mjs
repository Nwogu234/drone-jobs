// Generates one small outline file per country in public/maps/{iso}.json from
// Natural Earth data (public domain, via the world-atlas package).
// Run with: node scripts/build-maps.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve("world-atlas/countries-50m.json"), "utf8"));
const countries = feature(topo, topo.objects.countries).features;

// ISO 3166-1 numeric -> alpha-2 for every country the site lists.
const NUM_TO_A2 = {
  "004":"af","008":"al","012":"dz","020":"ad","024":"ao","028":"ag","032":"ar","051":"am","036":"au","040":"at","031":"az","044":"bs","048":"bh","050":"bd","052":"bb","112":"by","056":"be","084":"bz","204":"bj","064":"bt","068":"bo","070":"ba","072":"bw","076":"br","096":"bn","100":"bg","854":"bf","108":"bi","132":"cv","116":"kh","120":"cm","124":"ca","140":"cf","148":"td","152":"cl","156":"cn","170":"co","174":"km","178":"cg","180":"cd","188":"cr","384":"ci","191":"hr","192":"cu","196":"cy","203":"cz","208":"dk","262":"dj","212":"dm","214":"do","218":"ec","818":"eg","222":"sv","226":"gq","232":"er","233":"ee","748":"sz","231":"et","242":"fj","246":"fi","250":"fr","266":"ga","270":"gm","268":"ge","276":"de","288":"gh","300":"gr","308":"gd","320":"gt","324":"gn","624":"gw","328":"gy","332":"ht","340":"hn","344":"hk","348":"hu","352":"is","356":"in","360":"id","364":"ir","368":"iq","372":"ie","376":"il","380":"it","388":"jm","392":"jp","400":"jo","398":"kz","404":"ke","296":"ki","414":"kw","417":"kg","418":"la","428":"lv","422":"lb","426":"ls","430":"lr","434":"ly","438":"li","440":"lt","442":"lu","450":"mg","454":"mw","458":"my","462":"mv","466":"ml","470":"mt","584":"mh","478":"mr","480":"mu","484":"mx","583":"fm","498":"md","492":"mc","496":"mn","499":"me","504":"ma","508":"mz","104":"mm","516":"na","520":"nr","524":"np","528":"nl","554":"nz","558":"ni","562":"ne","566":"ng","807":"mk","578":"no","512":"om","586":"pk","585":"pw","275":"ps","591":"pa","598":"pg","600":"py","604":"pe","608":"ph","616":"pl","620":"pt","634":"qa","642":"ro","643":"ru","646":"rw","659":"kn","662":"lc","670":"vc","882":"ws","674":"sm","678":"st","682":"sa","686":"sn","688":"rs","690":"sc","694":"sl","702":"sg","703":"sk","705":"si","090":"sb","706":"so","710":"za","410":"kr","728":"ss","724":"es","144":"lk","729":"sd","740":"sr","752":"se","756":"ch","760":"sy","158":"tw","762":"tj","834":"tz","764":"th","626":"tl","768":"tg","776":"to","780":"tt","788":"tn","792":"tr","795":"tm","798":"tv","800":"ug","804":"ua","784":"ae","826":"gb","840":"us","858":"uy","860":"uz","548":"vu","862":"ve","704":"vn","887":"ye","894":"zm","716":"zw"
};

const WIDTH = 1000;

function ringBox(ring) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of ring) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
  return [a, b, c, d];
}
function ringArea(ring) {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return Math.abs(s / 2);
}

const outDir = new URL("../public/maps/", import.meta.url);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

let written = 0, bytes = 0;
const missing = new Set(Object.values(NUM_TO_A2));
// Some ids appear more than once (a country and a tiny dependency), so merge by code.
const byIso = new Map();
for (const f of countries) {
  const iso = NUM_TO_A2[String(f.id).padStart(3, "0")];
  if (!iso || !f.geometry) continue;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  byIso.set(iso, [...(byIso.get(iso) ?? []), ...polys]);
}

for (const [iso, polys] of byIso) {
  // A landmass that crosses the antimeridian is unwrapped so it draws in one piece.
  const crosses = polys.some((p) => { const b = ringBox(p[0]); return b[2] - b[0] > 300; });
  const unwrap = (r) => (crosses ? r.map(([x, y]) => [x < 0 ? x + 360 : x, y]) : r);
  // Outer rings only, largest first.
  const rings = polys.map((p) => unwrap(p[0])).map((r) => ({ r, area: ringArea(r), box: ringBox(r) })).sort((x, y) => y.area - x.area);
  const main = rings[0];
  // Keep the main landmass and anything near it; far territories would shrink the map.
  let box = [...main.box];
  const kept = [main];
  const margin = () => Math.max(3, 0.06 * Math.max(box[2] - box[0], box[3] - box[1]));
  for (let pass = 0; pass < 8; pass++) {
    for (const ring of rings) {
      if (kept.includes(ring)) continue;
      // Gap between this island's box and the frame so far, in degrees.
      const m = margin();
      const gapX = Math.max(box[0] - ring.box[2], ring.box[0] - box[2], 0);
      const gapY = Math.max(box[1] - ring.box[3], ring.box[1] - box[3], 0);
      if (gapX <= m && gapY <= m) {
        kept.push(ring);
        // Only sizeable islands may stretch the frame; specks would chain it outwards.
        if (ring.area < main.area * 0.03) continue;
        box = [Math.min(box[0], ring.box[0]), Math.min(box[1], ring.box[1]), Math.max(box[2], ring.box[2]), Math.max(box[3], ring.box[3])];
      }
    }
  }
  for (const ring of kept) {
    box = [Math.min(box[0], ring.box[0]), Math.min(box[1], ring.box[1]), Math.max(box[2], ring.box[2]), Math.max(box[3], ring.box[3])];
  }
  const [minLon, minLat, maxLon, maxLat] = box;
  const k = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
  const lonSpan = Math.max((maxLon - minLon) * k, 0.01), latSpan = Math.max(maxLat - minLat, 0.01);
  const scale = WIDTH / Math.max(lonSpan, latSpan);
  const w = Math.round(lonSpan * scale), h = Math.round(latSpan * scale);
  const project = ([lon, lat]) => [(lon - minLon) * k * scale, (maxLat - lat) * scale];

  let d = "";
  for (const ring of kept) {
    const pts = [];
    for (const p of ring.r) {
      const q = project(p);
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) >= 1.6) pts.push(q);
    }
    if (pts.length < 4) continue;
    // Drop specks, but never the main landmass.
    if (ring !== main && ringArea(pts) < 12) continue;
    d += "M" + pts.map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join("L") + "Z";
  }
  // A point that is certainly on land: the middle of the widest stretch of the
  // main landmass along the latitude of its centroid.
  let cyLat = 0, areaSum = 0;
  for (let i = 0, j = main.r.length - 1; i < main.r.length; j = i++) {
    const cross = main.r[j][0] * main.r[i][1] - main.r[i][0] * main.r[j][1];
    cyLat += (main.r[j][1] + main.r[i][1]) * cross; areaSum += cross;
  }
  cyLat = areaSum ? cyLat / (3 * areaSum) : (main.box[1] + main.box[3]) / 2;
  const hits = [];
  for (let i = 0, j = main.r.length - 1; i < main.r.length; j = i++) {
    const [x1, y1] = main.r[j], [x2, y2] = main.r[i];
    if ((y1 > cyLat) !== (y2 > cyLat)) hits.push(x1 + ((cyLat - y1) / (y2 - y1)) * (x2 - x1));
  }
  hits.sort((x, y) => x - y);
  let centre = [(main.box[0] + main.box[2]) / 2, cyLat], widest = -1;
  for (let i = 0; i + 1 < hits.length; i += 2) {
    if (hits[i + 1] - hits[i] > widest) { widest = hits[i + 1] - hits[i]; centre = [(hits[i] + hits[i + 1]) / 2, cyLat]; }
  }
  const data = { centre: centre.map((n) => Math.round(n * 1000) / 1000), bbox: [minLon, minLat, maxLon, maxLat].map((n) => Math.round(n * 1000) / 1000), w, h, d };
  const json = JSON.stringify(data);
  writeFileSync(new URL(`${iso}.json`, outDir), json);
  written++; bytes += json.length; missing.delete(iso);
}
console.log(`wrote ${written} outlines, ${(bytes / 1024).toFixed(0)} KB total; no outline for: ${[...missing].join(" ") || "none"}`);
