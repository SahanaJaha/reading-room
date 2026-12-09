// Book details from Open Library (always) and Google Books (synopsis fallback; best with an API key).
import { CONFIG } from './config.js';

const OL = 'https://openlibrary.org';
const get = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Lookup failed (' + r.status + ')');
  return r.json();
};

export const coverSrc = (b, size = 'L') =>
  /^https:\/\//.test(b.coverUrl || '') ? b.coverUrl
  : b.coverId ? `https://covers.openlibrary.org/b/id/${encodeURIComponent(b.coverId)}-${size}.jpg?default=false` : '';

// Search for candidate editions, for the add-a-book form.
export async function search(q, limit = 8) {
  const isbn = q.replace(/[-\s]/g, '');
  const param = /^\d{9}[\dXx]$|^\d{13}$/.test(isbn) ? 'isbn=' + isbn : 'q=' + encodeURIComponent(q);
  const j = await get(`${OL}/search.json?${param}&limit=${limit}&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i,isbn,subject`);
  return (j.docs || []).map((d) => ({
    olKey: d.key || '', title: d.title || '', author: (d.author_name || []).slice(0, 2).join(' & '),
    year: d.first_publish_year || 0, pages: d.number_of_pages_median || 0, coverId: d.cover_i || 0,
    isbn: (d.isbn || [])[0] || '', subjects: (d.subject || []).slice(0, 8),
  }));
}

// Strip Open Library's markdown links and source footers from a description.
function tidy(s) {
  return String(s || '')
    .replace(/\r/g, '')
    .split(/\n-{3,}|\n\(\[source\]|\nContains:/)[0]
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*{1,2}([^*\n]+)\*{1,2}/g, '$1')
    .replace(/(^|\s)_([^_\n]+)_(?=\s|[.,;:!?]|$)/g, '$1$2')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 2400);
}

async function olSynopsis(key) {
  if (!/^\/works\/OL\d+W$/.test(key || '')) return '';
  const j = await get(`${OL}${key}.json`);
  const d = j.description;
  return tidy(d && typeof d === 'object' ? d.value : d);
}

async function googleDetails(b) {
  const q = `intitle:"${b.title}"` + (b.author ? ` inauthor:"${b.author.split('&')[0].trim()}"` : '');
  const key = CONFIG.googleBooksKey ? '&key=' + encodeURIComponent(CONFIG.googleBooksKey) : '';
  const j = await get(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=3&printType=books&fields=items(volumeInfo(description,pageCount))${key}`);
  const v = (j.items || []).map((i) => i.volumeInfo || {}).find((v) => v.description) || {};
  return { synopsis: tidy(v.description), pages: v.pageCount || 0 };
}

// Fill in whatever is missing: Open Library match, cover, pages, year, synopsis.
export async function enrich(b) {
  const out = {};
  let key = b.olKey;
  if (!key) {
    const d = (await search(`${b.title} ${b.author || ''}`, 3)).find((x) => x.coverId) || null;
    if (d) {
      key = out.olKey = d.olKey;
      if (!b.coverId && !b.coverUrl && d.coverId) out.coverId = d.coverId;
      if (!b.pages && d.pages) out.pages = d.pages;
      if (!b.year && d.year) out.year = d.year;
    }
  }
  if (!b.synopsis) {
    let s = '';
    try { s = await olSynopsis(key); } catch {}
    if (!s) {
      try {
        const g = await googleDetails(b);
        s = g.synopsis;
        if (!b.pages && !out.pages && g.pages) out.pages = g.pages;
      } catch {}
    }
    if (s) out.synopsis = s;
  }
  out.enrichedAt = Date.now();
  return out;
}
