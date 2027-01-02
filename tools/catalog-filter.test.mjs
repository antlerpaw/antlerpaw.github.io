import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCatalogItems, normalizeCatalogText, sortCatalogItems } from '../assets/catalog-filter.mjs';

const items = [
  { title: 'Paw Rhythm', description: 'Gra rytmiczna w przeglądarce', category: 'gry' },
  { title: 'PawLang', description: 'Język programowania i kompilator', category: 'systemy' },
  { title: 'Bedwars', description: 'Gra z botami i trybem multiplayer', category: 'gry' },
];

test('normalizuje polskie znaki i wielkość liter', () => {
  assert.equal(normalizeCatalogText('  JĘZYK ŻÓŁĆ  '), 'jezyk zolc');
});

test('wyszukuje po nazwie i opisie, bez rozróżniania polskich znaków', () => {
  assert.deepEqual(filterCatalogItems(items, { query: 'jezyk programowania' }).map((item) => item.title), ['PawLang']);
  assert.deepEqual(filterCatalogItems(items, { query: 'RYTMICZNA przegladarce' }).map((item) => item.title), ['Paw Rhythm']);
});

test('łączy wiele słów z filtrem działu', () => {
  assert.deepEqual(filterCatalogItems(items, { query: 'gra multiplayer', category: 'gry' }).map((item) => item.title), ['Bedwars']);
  assert.deepEqual(filterCatalogItems(items, { query: 'gra', category: 'systemy' }).map((item) => item.title), []);
});

test('puste wyszukiwanie w dziale pokazuje wszystkie pozycje tego działu', () => {
  assert.deepEqual(filterCatalogItems(items, { category: 'gry' }).map((item) => item.title), ['Bedwars', 'Paw Rhythm']);
  assert.equal(filterCatalogItems(items).length, 3);
});

test('sortuje nazwy rosnąco i malejąco bez zmiany oryginalnej listy', () => {
  assert.deepEqual(sortCatalogItems(items).map((item) => item.title), ['Bedwars', 'Paw Rhythm', 'PawLang']);
  assert.deepEqual(sortCatalogItems(items, 'name-desc').map((item) => item.title), ['PawLang', 'Paw Rhythm', 'Bedwars']);
  assert.deepEqual(items.map((item) => item.title), ['Paw Rhythm', 'PawLang', 'Bedwars']);
});

test('sortuje działami, a następnie nazwami i zachowuje wyszukiwanie oraz filtr', () => {
  assert.deepEqual(sortCatalogItems(items, 'category').map((item) => item.title), ['Bedwars', 'Paw Rhythm', 'PawLang']);
  assert.deepEqual(filterCatalogItems(items, { query: 'gra', category: 'gry', sort: 'name-desc' }).map((item) => item.title), ['Paw Rhythm', 'Bedwars']);
});

test('przyciski działów współpracują z wyszukiwaniem, sortowaniem i resetem', async () => {
  const { connectCatalogFilter } = await import('../assets/catalog-filter.mjs');
  class Element {
    constructor(properties = {}) { Object.assign(this, properties); this.listeners = {}; this.attributes = {}; }
    addEventListener(type, listener) { this.listeners[type] = listener; }
    dispatch(type, event = {}) { this.listeners[type]?.(event); }
    setAttribute(name, value) { this.attributes[name] = value; }
  }
  const input = new Element({ value: '' });
  const sort = new Element({ value: 'name-asc', options: [{}, {}, {}] });
  const buttons = ['all', 'gry', 'systemy'].map((category) => new Element({ dataset: { catalogCategory: category } }));
  const form = new Element();
  form.querySelector = (selector) => ({ '#katalog-szukaj': input, '#katalog-sortowanie': sort })[selector];
  form.querySelectorAll = () => buttons;
  const status = new Element();
  const empty = new Element();
  const parents = Object.fromEntries(['gry', 'systemy'].map((category) => [category, { children: [], append(card) { this.children = this.children.filter((item) => item !== card); this.children.push(card); } }]));
  const cards = items.map((item) => {
    const card = new Element({ dataset: { kategoria: item.category }, parentElement: parents[item.category] });
    card.querySelector = () => ({ textContent: item.title });
    card.querySelectorAll = () => [{ textContent: item.description }];
    card.parentElement.children.push(card);
    return card;
  });
  const view = new Element({ location: { href: 'https://example.test/?other=1&sort=name-desc&category=systemy#catalog' } });
  view.history = { state: null, pushState(_state, _title, url) { view.location.href = url; } };
  const root = new Element({ documentElement: { lang: 'pl' }, defaultView: view });
  root.querySelector = (selector) => ({ '[data-catalog-filter]': form, '#katalog-wyniki': status, '#katalog-pusto': empty })[selector];
  root.querySelectorAll = () => cards;
  const previousDocument = globalThis.document;
  const previousAnimationFrame = globalThis.requestAnimationFrame;
  globalThis.document = root;
  globalThis.requestAnimationFrame = (callback) => callback();
  try {
    connectCatalogFilter(root);
    assert.equal(sort.value, 'name-desc');
    assert.deepEqual(parents.gry.children, [cards[0], cards[2]]);
    assert.equal(status.textContent, 'Widoczne pozycje: 1 z 3.');
    assert.deepEqual(buttons.map((button) => button.attributes['aria-pressed']), ['false', 'false', 'true']);
    assert.equal(empty.hidden, true);
    buttons[1].dispatch('click');
    assert.deepEqual(buttons.map((button) => button.attributes['aria-pressed']), ['false', 'true', 'false']);
    assert.deepEqual(cards.map((card) => card.hidden), [false, true, false]);
    input.value = 'gra'; input.dispatch('input');
    sort.value = 'name-desc'; sort.dispatch('change');
    assert.equal(view.location.href, 'https://example.test/?other=1&sort=name-desc&category=gry#catalog');
    assert.deepEqual(parents.gry.children.filter((card) => !card.hidden), [cards[0], cards[2]]);
    assert.equal(status.textContent, 'Widoczne pozycje: 2 z 3.');
    root.documentElement.lang = 'en'; root.dispatch('catalog-language-change');
    assert.equal(status.textContent, 'Showing 2 of 3 items.');
    assert.equal(form.attributes['aria-label'], 'Catalog search');
    assert.equal(input.placeholder, 'e.g. rhythm, language, Bedwars');
    assert.equal(sort.options[2].textContent, 'Category, then name');
    assert.equal(input.value, 'gra');
    assert.equal(sort.value, 'name-desc');
    sort.value = 'name-asc'; sort.dispatch('change');
    assert.equal(view.location.href, 'https://example.test/?other=1&category=gry#catalog');
    view.location.href = 'https://example.test/?other=1&sort=name-desc&category=gry#catalog';
    view.dispatch('popstate');
    assert.equal(sort.value, 'name-desc');
    assert.deepEqual(parents.gry.children.filter((card) => !card.hidden), [cards[0], cards[2]]);
    view.location.href = 'https://example.test/?sort=invalid#catalog';
    view.dispatch('popstate');
    assert.equal(sort.value, 'name-asc');
    assert.equal(buttons[0].attributes['aria-pressed'], 'true');
    view.location.href = 'https://example.test/?category=invalid#catalog';
    view.dispatch('popstate');
    assert.equal(buttons[0].attributes['aria-pressed'], 'true');
    buttons[1].dispatch('click');
    sort.value = 'name-desc'; sort.dispatch('change');
    assert.equal(buttons[1].attributes['aria-pressed'], 'true');
    root.documentElement.lang = 'pl'; root.dispatch('catalog-language-change');
    assert.equal(status.textContent, 'Widoczne pozycje: 2 z 3.');
    assert.equal(sort.options[2].textContent, 'Dział, potem nazwa');
    buttons[2].dispatch('click');
    assert.equal(status.textContent, 'Widoczne pozycje: 0 z 3.');
    assert.equal(empty.hidden, false);
    input.value = ''; sort.value = 'name-asc'; form.dispatch('reset');
    assert.equal(view.location.href, 'https://example.test/#catalog');
    assert.equal(status.textContent, 'Widoczne pozycje: 3 z 3.');
    assert.equal(empty.hidden, true);
    assert.deepEqual(buttons.map((button) => button.attributes['aria-pressed']), ['true', 'false', 'false']);
  } finally {
    globalThis.document = previousDocument;
    globalThis.requestAnimationFrame = previousAnimationFrame;
  }
});
