// Local debounce utility per i requisiti
const debounce = (func, delay) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => func(...args), delay);
  };
};

const getIconForType = (type) => {
  switch (type) {
    case "box": return "bi-folder-fill";
    case "movie": return "bi-film";
    case "note": return "bi-file-earmark-text";
    case "todo_list": return "bi-check2-square";
    case "recipe": return "bi-egg-fried";
    default: return "bi-file-earmark";
  }
};

const findDeepMatch = (item, lowerCaseQuery) => {
  const payload = item.payload;
  if (typeof payload !== 'object' || payload === null) {
    return { isMatch: false, context: null };
  }

  switch (item.type) {
    case 'note':
      if (payload.content?.toLowerCase().includes(lowerCaseQuery)) {
        return { isMatch: true, context: "Trovato nel testo della nota" };
      }
      break;

    case 'todo_list':
      if (Array.isArray(payload.items)) {
        const foundTask = payload.items.find(task => task.text?.toLowerCase().includes(lowerCaseQuery));
        if (foundTask) {
          return { isMatch: true, context: `Include il task: "${foundTask.text}"` };
        }
      }
      break;

    case 'recipe':
      if (typeof payload.ingredients === 'string' && payload.ingredients.toLowerCase().includes(lowerCaseQuery)) {
        return { isMatch: true, context: "Trovato negli ingredienti" };
      }
      if (Array.isArray(payload.ingredients) && payload.ingredients.some(ing => typeof ing === 'string' && ing.toLowerCase().includes(lowerCaseQuery))) {
        return { isMatch: true, context: "Trovato negli ingredienti" };
      }
      const steps = payload.instructions || payload.steps;
      if (typeof steps === 'string' && steps.toLowerCase().includes(lowerCaseQuery)) {
        return { isMatch: true, context: "Trovato nella preparazione" };
      }
      if (Array.isArray(steps) && steps.some(step => typeof step === 'string' && step.toLowerCase().includes(lowerCaseQuery))) {
        return { isMatch: true, context: "Trovato nella preparazione" };
      }
      break;

    case 'movie':
      const description = payload.overview || payload.description;
      if (description?.toLowerCase().includes(lowerCaseQuery)) {
        return { isMatch: true, context: "Trovato nella trama del film" };
      }
      break;
  }

  return { isMatch: false, context: null };
};


const showResults = (dom) => {
  if (!dom.searchResults || !dom.searchModal) return;
  dom.searchResults.classList.remove("hidden");
  dom.searchModal.classList.add("is-focused");
};

const hideResults = (dom) => {
  if (!dom.searchResults || !dom.searchModal) return;
  dom.searchResults.classList.add("hidden");
  dom.searchModal.classList.remove("is-focused");
};

const getPriority = (type) => {
  if (type === 'movie' || type === 'music') return 1;
  if (type === 'note' || type === 'recipe' || type === 'todo_list') return 2;
  return 3;
};

const renderResults = (results, { dom, onResultClick }) => {
  if (!dom.searchResults) return;
  dom.searchResults.innerHTML = "";

  if (!results || !results.length) {
    dom.searchResults.innerHTML = '<p class="text-center text-secondary small p-3">Nessun risultato</p>';
    return;
  }

  let processedResults = results.filter(({ item }) => item.type !== 'box');
  processedResults.sort((a, b) => getPriority(a.item.type) - getPriority(b.item.type));

  if (!processedResults.length) {
    dom.searchResults.innerHTML = '<p class="text-center text-secondary small p-3">Nessun risultato</p>';
    return;
  }

  let currentCategory = null;

  processedResults.forEach(({ item }) => {
    const itemCategory = getPriority(item.type) === 1 ? 'Media' : 'Contenuti Personali';
    if (currentCategory !== itemCategory) {
      currentCategory = itemCategory;
      const dividerEl = document.createElement("div");
      dividerEl.className = "search-category-divider px-2 py-1 mt-2 mb-1 text-uppercase fw-bold";
      dividerEl.style.fontSize = "0.65rem";
      dividerEl.style.color = "var(--text-icons)";
      dividerEl.style.letterSpacing = "0.5px";
      dividerEl.textContent = itemCategory;
      dom.searchResults.appendChild(dividerEl);
    }

    const resultEl = document.createElement("div");
    resultEl.className = "result-item";
    resultEl.dataset.id = item.id;

    const coverUrl = item.payload?.poster_path || item.payload?.cover || item.payload?.album_cover || item.payload?.artworkUrl || '';
    const imageSrc = coverUrl.startsWith('http') ? coverUrl : (coverUrl.startsWith('/') ? 'https://image.tmdb.org/t/p/w92' + coverUrl : '');

    let badgeText = item.type === 'music' ? "Album" : (item.type === 'movie' ? "Film" : (item.type === 'note' ? "Nota" : (item.type === 'recipe' ? "Ricetta" : "Elemento")));

    let titleHTML = `<span class="result-item-label">${item.title || '(senza titolo)'}</span>`;
    if (item.type === 'music' && item.payload?.artist) {
        titleHTML = `
          <div class="search-result-text-block">
            <span class="result-item-label">${item.title || '(senza titolo)'}</span>
            <span class="result-item-subtitle" style="font-size: 0.75em; color: var(--text-secondary);">${item.payload.artist}</span>
          </div>
        `;
    }

    let thumbClass = item.type === 'music' ? 'search-result-thumb square' : 'search-result-thumb';

    let leftSideHTML = `
      <div class="search-result-left">
        ${imageSrc ? `<img src="${imageSrc}" alt="cover" class="${thumbClass}">` : `<i class="bi ${getIconForType(item.type)} result-item-icon"></i>`}
        ${titleHTML}
      </div>`;

    let rightSideHTML = `
      <div class="search-result-right">
        <span class="search-result-badge badge-type">${badgeText}</span>
      </div>`;

    resultEl.innerHTML = leftSideHTML + rightSideHTML;

    resultEl.addEventListener("click", () => {
      onResultClick(item);
      hideResults(dom);
      if (dom.searchInput) dom.searchInput.value = "";
    });
    dom.searchResults.appendChild(resultEl);
  });
};

export const initSearch = ({ dom, onResultClick, getCurrentContents }) => {
  if (!dom || !dom.searchInput || !dom.searchResults) return;
  dom.searchInput.placeholder = "Cerca note, film, serie TV, cartelle... (Ctrl+K)";

  let selectedIndex = -1;

  const updateSelection = () => {
    const items = dom.searchResults.querySelectorAll(".result-item");
    items.forEach((item, index) => {
      if (index === selectedIndex) {
        item.classList.add("is-active");
        item.scrollIntoView({ block: "nearest" });
      } else {
        item.classList.remove("is-active");
      }
    });
  };

  const handleSearchInput = () => {
    selectedIndex = -1;
    const query = dom.searchInput.value.trim();
    const allContents = getCurrentContents();

    if (!query) {
      const initialResults = allContents.map(item => ({ item, matchContext: null }));
      renderResults(initialResults, { dom, onResultClick });
      showResults(dom);
      return;
    }

    const lowerCaseQuery = query.toLowerCase();

    const scoredResults = allContents
      .map(item => {
        let score = 0;
        let matchContext = null;
        const lowerCaseTitle = (item.title || '').toLowerCase();

        const hasTitleMatch = lowerCaseTitle.includes(lowerCaseQuery);
        const startsWith = lowerCaseTitle.startsWith(lowerCaseQuery);

        if (startsWith) {
          score = 30;
        } else if (hasTitleMatch) {
          score = 20;
        }

        const deepMatch = findDeepMatch(item, lowerCaseQuery);
        if (deepMatch.isMatch) {
          if (score === 0) {
            score = 10;
          }
          matchContext = deepMatch.context;
        }

        if (score === 0) {
          return null;
        }

        if (item.type !== 'box') {
          score += 5;
        }

        return { item, score, matchContext };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);

    renderResults(scoredResults, { dom, onResultClick });
    showResults(dom);
  };

  const debouncedSearch = debounce(handleSearchInput, 250);

  dom.searchInput.addEventListener("input", debouncedSearch);
  dom.searchInput.addEventListener("focus", handleSearchInput);

  dom.searchInput.addEventListener("keydown", (e) => {
    const items = dom.searchResults.querySelectorAll(".result-item");
    if (dom.searchResults.classList.contains("hidden") || !items.length) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (selectedIndex < items.length - 1) {
          selectedIndex++;
        }
        updateSelection();
        break;
      case "ArrowUp":
        e.preventDefault();
        if (selectedIndex > 0) {
          selectedIndex--;
        }
        updateSelection();
        break;
      case "Enter":
        e.preventDefault();
        if (selectedIndex >= 0 && items[selectedIndex]) {
          items[selectedIndex].click();
        }
        break;
    }
  });

  document.addEventListener("click", (e) => {
    if (dom.searchModal && !dom.searchModal.contains(e.target)) {
      hideResults(dom);
    }
  });

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "k") {
      e.preventDefault();
      dom.searchInput.focus();
      dom.searchInput.select();
    }

    if (e.key === "Escape") {
      if (dom.searchResults && !dom.searchResults.classList.contains("hidden")) {
        hideResults(dom);
        dom.searchInput.blur();
      }
    }
  });
};