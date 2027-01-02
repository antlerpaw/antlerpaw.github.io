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
