export function normalizeCatalogText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pl-PL')
    .replace(/ł/g, 'l')
    .trim();
}

export function sortCatalogItems(items, sort = 'name-asc') {
  const collator = new Intl.Collator('pl-PL', { sensitivity: 'base', numeric: true });
  return [...items].sort((left, right) => {
    if (sort === 'category') {
      const categoryOrder = collator.compare(left.category ?? '', right.category ?? '');
      if (categoryOrder) return categoryOrder;
    }
    const byName = collator.compare(left.title ?? '', right.title ?? '');
    return sort === 'name-desc' ? -byName : byName;
  });
}

export function filterCatalogItems(items, { query = '', category = 'all', sort = 'name-asc' } = {}) {
  const terms = normalizeCatalogText(query).split(/\s+/).filter(Boolean);
  return sortCatalogItems(items.filter((item) => {
    const text = normalizeCatalogText(`${item.title ?? ''} ${item.description ?? ''} ${item.keywords ?? ''}`);
    const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const matchesText = terms.every((term) => words.some((word) => word.startsWith(term)));
    const matchesCategory = category === 'all' || item.category === category;
    return matchesText && matchesCategory;
  }), sort);
}

export function connectCatalogFilter(root = document) {
  const form = root.querySelector('[data-catalog-filter]');
  if (!form) return;
  const input = form.querySelector('#katalog-szukaj');
  const categoryButtons = [...form.querySelectorAll('[data-catalog-category]')];
  let category = 'all';
  const sortSelect = form.querySelector('#katalog-sortowanie');
  const view = root.defaultView;
  const sortValues = new Set(['name-asc', 'name-desc', 'category']);
  const categoryValues = new Set(categoryButtons.map((button) => button.dataset.catalogCategory));
  const readCategory = () => {
    const value = new URL(view.location.href).searchParams.get('category');
    category = categoryValues.has(value) ? value : 'all';
  };
  const saveFilters = () => {
    if (!view) return;
    const url = new URL(view.location.href);
    if (category === 'all') url.searchParams.delete('category');
    else url.searchParams.set('category', category);
    if (sortSelect) {
      if (sortSelect.value === 'name-asc') url.searchParams.delete('sort');
      else url.searchParams.set('sort', sortSelect.value);
    }
    if (url.href !== view.location.href) view.history.pushState(view.history.state, '', url.href);
  };
  const readSort = () => {
    const sort = new URL(view.location.href).searchParams.get('sort');
    sortSelect.value = sortValues.has(sort) ? sort : 'name-asc';
  };
  if (view && sortSelect) readSort();
  if (view) readCategory();
  const status = root.querySelector('#katalog-wyniki');
  const empty = root.querySelector('#katalog-pusto');
  const cards = [...root.querySelectorAll('[data-katalog-item]')];
  const items = cards.map((card) => ({
    card,
    title: card.querySelector('h3')?.textContent ?? '',
    description: [...card.querySelectorAll('p')].map((p) => p.textContent).join(' '),
    keywords: card.dataset.keywords ?? '',
    category: card.dataset.kategoria,
  }));

  const update = () => {
    const matches = filterCatalogItems(items, { query: input.value, category, sort: sortSelect?.value });
    const visible = new Set(matches);
    for (const item of items) item.card.hidden = !visible.has(item);
    for (const item of matches) item.card.parentElement.append(item.card);
    const count = matches.length;
    status.textContent = document.documentElement?.lang === 'en'
      ? `Showing ${count} of ${items.length} items.`
      : `Widoczne pozycje: ${count} z ${items.length}.`;
    empty.hidden = count !== 0;
    for (const button of categoryButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.catalogCategory === category));
    }
  };

  const updateLanguage = () => {
    const english = document.documentElement?.lang === 'en';
    form.setAttribute('aria-label', english ? 'Catalog search' : 'Wyszukiwarka katalogu');
    input.placeholder = english ? 'e.g. rhythm, language, Bedwars' : 'np. rytm, język, Bedwars';
    const labels = english ? ['Name A–Z', 'Name Z–A', 'Category, then name'] : ['Nazwa A–Z', 'Nazwa Z–A', 'Dział, potem nazwa'];
    if (sortSelect?.options) [...sortSelect.options].forEach((option, index) => { option.textContent = labels[index]; });
    update();
  };
  document.addEventListener('catalog-language-change', updateLanguage);
  input.addEventListener('input', update);
  for (const button of categoryButtons) {
    button.addEventListener('click', () => {
      category = button.dataset.catalogCategory;
      saveFilters();
      update();
    });
  }
  sortSelect?.addEventListener('change', () => { saveFilters(); update(); });
  view?.addEventListener('popstate', () => { if (sortSelect) readSort(); readCategory(); update(); });
  form.addEventListener('reset', () => {
    category = 'all';
    requestAnimationFrame(() => { saveFilters(); update(); });
  });
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && input.value) {
      input.value = '';
      update();
      event.preventDefault();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !event.altKey && !event.ctrlKey && !event.metaKey && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      event.preventDefault();
      input.focus();
    }
  });
  updateLanguage();
}
