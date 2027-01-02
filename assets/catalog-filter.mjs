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
  const select = form.querySelector('#katalog-dzial');
  const sortSelect = form.querySelector('#katalog-sortowanie');
  const status = root.querySelector('#katalog-wyniki');
  const cards = [...root.querySelectorAll('[data-katalog-item]')];
  const items = cards.map((card) => ({
    card,
    title: card.querySelector('h3')?.textContent ?? '',
    description: [...card.querySelectorAll('p')].map((p) => p.textContent).join(' '),
    keywords: card.dataset.keywords ?? '',
    category: card.dataset.kategoria,
  }));

  const update = () => {
    const matches = filterCatalogItems(items, { query: input.value, category: select.value, sort: sortSelect?.value });
    const visible = new Set(matches);
    for (const item of items) item.card.hidden = !visible.has(item);
    for (const item of matches) item.card.parentElement.append(item.card);
    const count = matches.length;
    status.textContent = count === 0
      ? 'Brak pasujących pozycji. Zmień wyszukiwanie lub wybierz inny dział.'
      : `Widoczne pozycje: ${count} z ${items.length}.`;
  };

  input.addEventListener('input', update);
  select.addEventListener('change', update);
  sortSelect?.addEventListener('change', update);
  form.addEventListener('reset', () => requestAnimationFrame(update));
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
  update();
}
