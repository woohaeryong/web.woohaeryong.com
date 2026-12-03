const SOURCES = {
  youtube: { url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCfD9jmbRx0ODfJQlbQYLLLQ', type: 'atom' },
  naver: { url: 'https://rss.blog.naver.com/woohaeryong2000.xml', type: 'rss' },
};
const CACHE_SECONDS = 600;

export async function onRequestGet({ request }) {
  const u = new URL(request.url);
  const src = u.searchParams.get('src');
  const debug = u.searchParams.get('debug') === '1';
  const conf = SOURCES[src];
  if (!conf) return json({ items: [], error: 'unknown source' }, 400, 0);

  try {
    const res = await fetch(conf.url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; woohaeryong-site/1.0)' },
      cf: { cacheTtl: debug ? 0 : CACHE_SECONDS, cacheEverything: !debug },
    });
    const xml = await res.text();
    const items = res.ok ? (conf.type === 'atom' ? parseAtom(xml) : parseRss(xml)) : [];
    if (debug) {
      return json({ upstreamStatus: res.status, xmlLength: xml.length, count: items.length,
                    head: xml.slice(0, 300), items: items.slice(0, 3) }, 200, 0);
    }
    return json({ items: items.slice(0, 6) }, 200, res.ok ? CACHE_SECONDS : 60);
  } catch (e) {
    return json(debug ? { error: String(e) } : { items: [] }, 200, 0);
  }
}

function json(body, status, maxAge) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8',
               'Cache-Control': 'public, max-age=' + maxAge + ', s-maxage=' + maxAge },
  });
}

function parseAtom(xml) {
  const out = [];
  for (const e of (xml.match(/<entry>[\s\S]*?<\/entry>/g) || [])) {
    const id = pick(e, /<yt:videoId>([^<]+)<\/yt:videoId>/);
    if (!id) continue;
    out.push({
      title: clean(pick(e, /<title>([\s\S]*?)<\/title>/)),
      link: (e.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/) || [])[1] || 'https://www.youtube.com/watch?v=' + id,
      thumb: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
      date: pick(e, /<published>([^<]+)<\/published>/),
      summary: '',
    });
  }
  return out;
}

function parseRss(xml) {
  const out = [];
  for (const it of (xml.match(/<item>[\s\S]*?<\/item>/g) || [])) {
    const desc = unCdata(pick(it, /<description>([\s\S]*?)<\/description>/));
    const img = (desc.match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1] || '';
    out.push({
      title: clean(pick(it, /<title>([\s\S]*?)<\/title>/)),
      link: https(clean(pick(it, /<link>([\s\S]*?)<\/link>/))),
      thumb: https(img),
      date: pick(it, /<pubDate>([^<]+)<\/pubDate>/),
      summary: stripHtml(desc).slice(0, 90),
    });
  }
  return out;
}

function pick(s, re) { const m = s.match(re); return m ? m[1].trim() : ''; }
function unCdata(s) { return s.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1'); }
function decode(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'").replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function clean(s) { return decode(unCdata(s)).trim(); }
function stripHtml(s) { return decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim(); }
function https(u) { return u ? u.replace(/^http:\/\//i, 'https://') : ''; }
