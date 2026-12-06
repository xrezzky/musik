// Vercel Serverless Function — saran ketikan pencarian YouTube Music (InnerTube, client WEB_REMIX)
// Taruh di: /api/suggest.js

const CONTEXT = { client: { clientName: 'WEB_REMIX', clientVersion: '1.20241127.01.00', hl: 'id', gl: 'ID' } };

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const q = ((req.query && req.query.q) || '').toString().trim().slice(0, 100);
  if (!q) return res.status(200).json({ items: [] });

  try {
    const r = await fetch('https://music.youtube.com/youtubei/v1/music/get_search_suggestions?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0',
      },
      body: JSON.stringify({ context: CONTEXT, input: q }),
    });
    if (!r.ok) throw new Error('InnerTube ' + r.status);
    const j = await r.json();

    const sections = (j.contents && j.contents[0] && j.contents[0].searchSuggestionsSectionRenderer && j.contents[0].searchSuggestionsSectionRenderer.contents) || [];
    const items = sections
      .map((c) => c.searchSuggestionRenderer)
      .filter(Boolean)
      .map((s) => ((s.suggestion && s.suggestion.runs) || []).map((x) => x.text).join(''))
      .filter(Boolean)
      .slice(0, 8);

    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600');
    res.status(200).json({ items });
  } catch (e) {
    res.status(200).json({ items: [] }); // saran bersifat opsional: gagal = tidak tampil
  }
};
