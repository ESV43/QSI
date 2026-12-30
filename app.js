const $ = id => document.getElementById(id);
const config = window.QUIZCHELLA_CONFIG || {};
const emptyData = { events: [], leaderboard: [], gallery: [], settings: {} };
let currentData = emptyData;
let lastContent = '';
let requestInFlight = false;
let lastTrigger = null;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function safeUrl(value) {
  try {
    if (!value) return "";
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch (_) {
    return '';
  }
}

// Sheet date-only strings represent calendar dates, not UTC instants.
function eventDate(value) {
  if (!value) return null;
  const text = String(value);
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const date = dateOnly ? new Date(Date.UTC(+dateOnly[1], +dateOnly[2] - 1, +dateOnly[3], 12)) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    day: new Intl.DateTimeFormat('en-IN', { day: '2-digit', timeZone: 'Asia/Kolkata' }).format(date),
    month: new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' }).format(date).toUpperCase(),
    iso: dateOnly ? text : new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata' }).format(date)
  };
}

function renderEvents(events) {
  $('event-count').textContent = `${events.length} ${events.length === 1 ? 'quiz' : 'quizzes'}`;
  $('events').innerHTML = events.length ? events.map(event => {
    const date = eventDate(event.date);
    const dateMarkup = date
      ? `<time class="event-date" datetime="${escapeHtml(date.iso)}">${date.day}<small>${date.month}</small></time>`
      : '<div class="event-date">—<small>DATE TBA</small></div>';
    return `<article class="event">${dateMarkup}<div><h3>${escapeHtml(event.name)}</h3><p>${escapeHtml(event.description || '')}</p></div><div class="event-details"><p>${escapeHtml(event.time || 'TIME TBA')}<br>${escapeHtml(event.venue || 'VENUE TBA')}</p></div><span class="event-tag">${escapeHtml(event.status || 'UPCOMING')}</span></article>`;
  }).join('') : '<article class="event"><div class="event-date">—</div><div><h3>The lineup is on its way.</h3><p>Check back for the schedule.</p></div></article>';
}

function renderStandings() {
  const entries = currentData.leaderboard || [];
  const query = $('leaderboard-search').value.trim().toLocaleLowerCase();
  const filtered = entries.filter(person => `${person.name} ${person.batch}`.toLocaleLowerCase().includes(query));
  $('standings').innerHTML = filtered.length ? filtered.map(person =>
    `<tr>
      <td>${escapeHtml(person.rank)}</td>
      <td>${escapeHtml(person.name)}<span class="batch-inline">Batch ${escapeHtml(person.batch)}</span></td>
      <td class="batch-column">${escapeHtml(person.batch)}</td>
      <td>${escapeHtml(person.quizzes)}</td>
      <td>${escapeHtml(person.points)}</td>
    </tr>`
  ).join('') : `<tr><td colspan="5" class="empty">${entries.length ? 'No participants match your search.' : 'The standings will appear once participants join.'}</td></tr>`;
}

function renderPodium(entries) {
  // Include everyone tied within the top three ranks; never silently drop a tied participant.
  const top = entries.filter(person => Number(person.rank) <= 3);
  $('podium').innerHTML = top.map(person => `<div class="podium-card ${Number(person.rank) === 1 ? "winner" : ""}"><small>RANK ${escapeHtml(person.rank)}</small><strong>${escapeHtml(person.name)}</strong><span><b class="score">${escapeHtml(person.points)}</b>PTS</span></div>`).join('');
}

function renderGallery(gallery) {
  const grid = $('gallery-grid');
  grid.innerHTML = gallery.length ? gallery.map(item => {
    const url = safeUrl(item.url);
    const caption = escapeHtml(item.caption || 'Quizchella event photo');
    if (!url) return `<div class="gallery-card"><div class="gallery-placeholder">Photo unavailable</div><span>${caption}</span></div>`;
    return `<div class="gallery-card"><button type="button" class="photo-button" aria-label="View photo: ${caption}"><img src="${escapeHtml(url)}" alt="${caption}" loading="lazy"><span>${caption}</span></button></div>`;
  }).join('') : '<div class="gallery-card"><div class="gallery-placeholder">Photos from the fest will appear here.</div></div>';
  grid.querySelectorAll('img').forEach(img => img.addEventListener('error', () => {
    const card = img.closest('.gallery-card');
    const caption = img.alt;
    card.innerHTML = `<div class="gallery-placeholder">Photo unavailable</div><span>${escapeHtml(caption)}</span>`;
  }, { once: true }));
}

function setExternalLink(id, url, label) {
  const link = $(id);
  const safe = url && safeUrl(url);
  link.hidden = !safe;
  if (!safe) {
    link.href = id === 'register-link' ? '#leaderboard' : '#archive-note';
    link.textContent = id === 'register-link' ? 'Join the leaderboard' : 'Leaderboard coming soon';
    link.removeAttribute('target');
    link.removeAttribute('rel');
    if (id === 'archive-link') link.setAttribute('aria-disabled', 'true');
    return;
  }
  link.href = safe;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.removeAttribute('aria-disabled');
  link.textContent = `${label} ↗`;
}

function renderPosts(posts) {
  const grid = $('posts');
  grid.replaceChildren();
  for (const post of posts) {
    if (!/^https:\/\/www[.]instagram[.]com\/(p|reel)\//.test(post.link)) continue;
    const src = safeUrl(post.image);
    if (!src.startsWith('https://')) continue;

    const link = document.createElement('a');
    link.href = post.link;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const image = document.createElement('img');
    image.alt = post.caption || 'View QSI post on Instagram';
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.onerror = () => {
      link.remove();
      $('feed-note').hidden = grid.childElementCount > 0;
    };
    image.src = src;
    link.append(image);
    grid.append(link);
  }
  $('feed-note').hidden = grid.childElementCount > 0;
}

let renderedScores;
function render(data) {
  currentData = data;
  const settings = data.settings || {};
  const events = data.events || [];
  const entries = data.leaderboard || [];
  renderEvents(events);
  const scores = JSON.stringify(entries);
  if (scores !== renderedScores) {
    renderStandings();
    renderPodium(entries);
    renderedScores = scores;
  }
  const gallery = data.gallery || [];
  $('gallery').hidden = !gallery.length && !safeUrl(settings.archiveUrl);
  if (gallery.length) renderGallery(gallery);
  else $('gallery-grid').replaceChildren();
  $('verification').textContent = data.verified ? 'VERIFIED' : 'TO BE VERIFIED';
  $('verification').classList.toggle('approved', Boolean(data.verified));
  renderPosts(data.instagram || []);
  $('updated').textContent = data.updatedAt ? `CHECKED ${new Date(data.updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}` : 'WAITING FOR RESULTS';
  setExternalLink('register-link', settings.formUrl, 'Join the leaderboard');
  setExternalLink('archive-link', settings.archiveUrl, 'View the 1.0 leaderboard');
}

async function refresh() {
  if (!config.apiUrl || document.hidden || requestInFlight) return;
  requestInFlight = true;
  try {
    const response = await fetch(config.apiUrl, { redirect: 'follow' });
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    const data = await response.json();
    // The backend generates updatedAt on every request, even when the content is unchanged.
    const { updatedAt, ...content } = data;
    const fingerprint = JSON.stringify(content);
    if (fingerprint !== lastContent) {
      lastContent = fingerprint;
      render(data);
    } else if (updatedAt) {
      $('updated').textContent = `CHECKED ${new Date(updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`;
    }
  } catch (error) {
    console.error('Unable to load Quizchella data', error);
    $('updated').textContent = 'UPDATES TEMPORARILY UNAVAILABLE';
  } finally {
    requestInFlight = false;
  }
}

$('leaderboard-search').addEventListener('input', renderStandings);
$('gallery-grid').addEventListener('click', event => {
  const button = event.target.closest('.photo-button');
  if (!button) return;
  const img = button.querySelector('img');
  lastTrigger = button;
  $('lightbox-image').src = img.src;
  $('lightbox-image').alt = img.alt;
  $('lightbox-caption').textContent = img.alt;
  $('lightbox').showModal();
});
$('lightbox-close').addEventListener('click', () => $('lightbox').close());
$('lightbox').addEventListener('close', () => { if (lastTrigger && lastTrigger.isConnected) lastTrigger.focus(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

render(emptyData);
refresh();
if (config.apiUrl) setInterval(refresh, Math.max(15, Number(config.refreshSeconds) || 60) * 1000);
