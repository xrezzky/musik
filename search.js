// Vercel Serverless Function — scrape YouTube Music via InnerTube (metode Metrolist: client WEB_REMIX)
// Taruh di: /api/search.js

const BASE = 'https://music.youtube.com/youtubei/v1';
const SONG_FILTER = 'EgWKAQIIAWoMEA4QChADEAQQCRAF'; // filter "Songs" (sama seperti SearchFilter.FILTER_SONG)

const CONTEXT = {
  client: {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20241127.01.00',
    hl: 'id',
    gl: 'ID',
  },
};

const HEADERS = {
  'Content-Type': 'application/json',
  Origin: 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0',
  'X-Goog-Api-Format-Version': '1',
};

const text = (col) =>
  (col?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []);

function parseItem(r) {
  const videoId =
    r.playlistItemData?.videoId ||
    r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
      ?.playNavigationEndpoint?.watchEndpoint?.videoId;
  if (!videoId) return null;

  const cols = r.flexColumns || [];
  const title = text(cols[0]).map((x) => x.text).join('') || 'Tanpa judul';

  // Kolom 2: "Artis • Album • 3:45" (kadang diawali tipe "Lagu"/"Video")
  const runs = text(cols[1]);
  const parts = [[]];
  runs.forEach((x) => (x.text === ' • ' ? parts.push([]) : parts[parts.length - 1].push(x.text)));
  const seg = parts.map((p) => p.join(''));
  const last = seg[seg.length - 1] || '';
  const duration = /^\d+(:\d+)+$/.test(last) ? last : '';
  const clean = seg.filter((s) => s && s !== duration && !['Lagu', 'Song', 'Video'].includes(s));
  const artist = clean[0] || 'Unknown';
  const album = clean[1] || '';

  const thumbs = r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  let thumb = thumbs[thumbs.length - 1]?.url || '';
  thumb = thumb.replace(/=w\d+-h\d+.*$/, '=w544-h544-l90-rj');

  return { videoId, title, artist, album, duration, thumb };
}

function collect(shelfContents) {
  return (shelfContents || [])
    .map((c) => c.musicResponsiveListItemRenderer)
    .filter(Boolean)
    .map(parseItem)
    .filter(Boolean);
}

async function innertube(path, body) {
  const res = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({ context: CONTEXT, ...body }),
  });
  if (!res.ok) throw new Error(`InnerTube ${res.status}`);
  return res.json();
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  const { q, c, all } = req.query || {};

  try {
    // Halaman berikutnya (continuation)
    if (c) {
      const j = await innertube(`search?continuation=${encodeURIComponent(c)}&type=next&prettyPrint=false`, {});
      const shelf = j.continuationContents?.musicShelfContinuation;
      return res.status(200).json({
        items: collect(shelf?.contents),
        continuation: shelf?.continuations?.[0]?.nextContinuationData?.continuation || null,
      });
    }

    if (!q) return res.status(400).json({ error: 'Parameter q wajib diisi' });

    const j = await innertube('search?prettyPrint=false', {
      query: q,
      ...(all ? {} : { params: SONG_FILTER }),
    });

    const sections =
      j.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content
        ?.sectionListRenderer?.contents || [];

    let items = [];
    let continuation = null;
    for (const s of sections) {
      const shelf = s.musicShelfRenderer;
      if (!shelf) continue;
      items = items.concat(collect(shelf.contents));
      continuation = continuation || shelf.continuations?.[0]?.nextContinuationData?.continuation || null;
    }

    res.status(200).json({ items, continuation });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
