// Vercel Serverless Function — ambil lirik tersinkron dari LRCLIB (lrclib.net, gratis tanpa API key)
// Taruh di: /api/lyrics.js

const UA = 'Sonara/1.0 (music web app)';

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) return null;
  return r.json();
}

const hasLyrics = (x) => x && (x.syncedLyrics || x.plainLyrics);

// pilih hasil terbaik: utamakan yang tersinkron, lalu durasi paling mendekati
function best(list, dur) {
  const ok = (list || []).filter(hasLyrics);
  if (!ok.length) return null;
  const score = (x) => (x.syncedLyrics ? 0 : 1000) + (dur ? Math.abs((x.duration || 0) - dur) : 0);
  ok.sort((a, b) => score(a) - score(b));
  if (dur && Math.abs((ok[0].duration || 0) - dur) > 12) return null; // terlalu beda → kemungkinan lagu lain
  return ok[0];
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { title, artist = '', duration } = req.query || {};
  if (!title) return res.status(400).json({ error: 'Parameter title wajib diisi' });
  const dur = parseInt(duration, 10) || 0;

  try {
    // 1) pencocokan tepat
    const q = new URLSearchParams({ track_name: title, artist_name: artist });
    if (dur) q.set('duration', String(dur));
    let hit = await get(`https://lrclib.net/api/get?${q}`);

    // 2) pencarian dengan judul + artis
    if (!hasLyrics(hit)) {
      const list = await get(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: title, artist_name: artist })}`);
      hit = best(list, dur);
    }
    // 3) pencarian bebas
    if (!hasLyrics(hit)) {
      const list = await get(`https://lrclib.net/api/search?${new URLSearchParams({ q: `${artist} ${title}`.trim() })}`);
      hit = best(list, dur);
    }

    res.setHeader('Cache-Control', hasLyrics(hit) ? 's-maxage=86400, stale-while-revalidate=604800' : 's-maxage=3600');
    res.status(200).json({
      synced: (hit && hit.syncedLyrics) || '',
      plain: (hit && hit.plainLyrics) || '',
      source: 'LRCLIB',
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
