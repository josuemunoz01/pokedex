'use strict';

// ===== Utilidades y estado =====
const $  = (s) => document.querySelector(s);

const state = {
  cache: new Map(),     // key (id|name) -> pokemon normalizado
  favorites: new Set(), // ids
};

const API = 'https://pokeapi.co/api/v2/pokemon/';

// ===== Persistencia favoritos =====
function loadFavorites() {
  try {
    const raw = localStorage.getItem('favIds');
    if (raw) state.favorites = new Set(JSON.parse(raw));
  } catch {}
}
function saveFavorites() {
  localStorage.setItem('favIds', JSON.stringify([...state.favorites]));
}

// ===== Normalización de datos =====
function normalizePokemon(data) {
  return {
    id: data.id,
    name: data.name,
    img: data.sprites?.other?.['official-artwork']?.front_default ?? data.sprites?.front_default,
    types: data.types.map(t => t.type.name),
    height: data.height,
    weight: data.weight,
    stats: data.stats.map(s => ({ name: s.stat.name, value: s.base_stat })),
  };
}

// ===== Fetch helpers =====
async function fetchPokemon(query) {
  const key = String(query).toLowerCase().trim();
  if (state.cache.has(key)) return state.cache.get(key);

  const res = await fetch(`${API}${key}`);
  if (!res.ok) throw new Error('Pokémon no encontrado');

  const data = await res.json();
  const p = normalizePokemon(data);

  // cachear por id y nombre
  state.cache.set(String(p.id), p);
  state.cache.set(p.name.toLowerCase(), p);
  state.cache.set(key, p);

  return p;
}

async function loadInitial(n = 20) {
  setLoading('#list', true);
  try {
    const res = await fetch(`${API}?limit=${n}&offset=0`);
    const { results } = await res.json();
    const list = await Promise.all(results.map(r => fetch(r.url).then(x => x.json()).then(normalizePokemon)));
    renderList(list);
  } catch (e) {
    $('#list').innerHTML = `<p class="pokedex__error">❌ Error al cargar: ${e.message}</p>`;
  }
}

// ===== Render =====
function renderList(list) {
  const $list = $('#list');
  if (!list.length) { $list.innerHTML = `<p class="pokedex__empty">Sin resultados.</p>`; return; }
  $list.innerHTML = '';
  list.forEach(p => $list.appendChild(cardFromPokemon(p)));
}

function cardFromPokemon(p) {
  const tpl = $('#card-tpl');
  const node = tpl.content.firstElementChild.cloneNode(true);

  const img  = node.querySelector('.pokemon-card__image');
  img.src = p.img; img.alt = p.name;

  node.querySelector('.pokemon-card__name').textContent  = `#${p.id} ${capitalize(p.name)}`;

  const typesEl = node.querySelector('.pokemon-card__types');
  typesEl.innerHTML = p.types.map(t => `<span class="type-chip type--${t}">${t}</span>`).join(' ');

  // botón favorito
  const btn = node.querySelector('.pokemon-card__fav-btn');
  updateFavBtn(btn, p.id);
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation(); // evita abrir el modal
    toggleFavorite(p.id);
    updateFavBtn(btn, p.id);
    renderFavorites();
  });

  // abrir detalle al hacer click en la tarjeta
  node.addEventListener('click', () => openDetail(p));

  return node;
}

function renderFavorites() {
  const $fav = $('#fav-list');
  const items = [...state.favorites].map(id => state.cache.get(String(id))).filter(Boolean);
  $fav.innerHTML = '';
  items.forEach(p => $fav.appendChild(cardFromPokemon(p)));
}

function updateFavBtn(btn, id) {
  const fav = state.favorites.has(id);
  btn.classList.toggle('pokemon-card__fav-btn--active', fav);
  btn.setAttribute('aria-pressed', String(fav));
  btn.textContent = fav ? '★' : '☆';
}

// ===== Modal de detalle =====
function openDetail(p) {
  const dlg = $('#detail');
  dlg.querySelector('.detail__img').src = p.img;
  dlg.querySelector('.detail__img').alt = p.name;
  dlg.querySelector('.detail__title').textContent = `#${p.id} ${capitalize(p.name)}`;
  dlg.querySelector('.detail__meta').textContent = `Tipos: ${p.types.join(', ')} • Altura: ${p.height} • Peso: ${p.weight}`;

  const list = dlg.querySelector('.detail__stats');
  list.innerHTML = '';
  p.stats.forEach(s => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${s.name}</span><meter min="0" max="255" value="${s.value}" low="50" high="120" optimum="200"></meter>`;
    list.appendChild(li);
  });

  dlg.showModal();
  const closeBtn = dlg.querySelector('.detail__close');
  const closeDetail = () => dlg.close();
  closeBtn.onclick = closeDetail;
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDetail(); }, { once: true });
}

// ===== Favoritos =====
function toggleFavorite(id) {
  if (state.favorites.has(id)) state.favorites.delete(id);
  else state.favorites.add(id);
  saveFavorites();
}

// ===== UX helpers =====
function setLoading(targetSel, loading = true) {
  const el = $(targetSel);
  el.innerHTML = loading ? `<div class="spinner" aria-label="Cargando" role="status"></div>` : '';
}
function capitalize(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

// ===== Eventos e init =====
function wireEvents() {
  $('#search-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('#search-input').value.trim();
    if (!q) return;
    $('#list').innerHTML = '';
    setLoading('#list', true);
    try {
      const p = await fetchPokemon(q);
      setLoading('#list', false);
      renderList([p]);
    } catch (err) {
      setLoading('#list', false);
      $('#list').innerHTML = `<p class="pokedex__error">❌ ${err.message}</p>`;
    }
  });

  $('#load-initial').addEventListener('click', () => loadInitial(20));
}

function init() {
  loadFavorites();
  wireEvents();
  loadInitial(20);
  renderFavorites();
}
document.addEventListener('DOMContentLoaded', init);
