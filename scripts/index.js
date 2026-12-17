(() => {
  const PROBLEM_URL_RE = /https:\/\/leetcode\.com\/problems\/([^\/?#]+)/i;
  const TF_LABELS = { '30d': '30d', '3m': '3m', '6m': '6m', '>6m': '>6m' };

  let datasetsPromise = null;
  let lastUrl = window.location.href;
  let currentBaseUrl = null;
  let tooltipPinned = false;
  let isCollapsed = false;

  async function getDatasets() {
    if (!datasetsPromise) {
      datasetsPromise = (async () => {
        const [mainRes, compRes] = await Promise.all([
          fetch(chrome.runtime.getURL('resources/data.json')),
          fetch(chrome.runtime.getURL('resources/companyData.json')),
        ]);
        const [mainData, companyDataMap] = await Promise.all([
          mainRes.json(),
          compRes.json(),
        ]);
        const problemMap = new Map();
        for (const q of mainData) {
          if (q && q.url) problemMap.set(q.url, q);
        }
        return { problemMap, companyDataMap };
      })();
    }
    return datasetsPromise;
  }

  function extractBaseProblemUrl(url) {
    const m = url.match(PROBLEM_URL_RE);
    return m ? `https://leetcode.com/problems/${m[1].toLowerCase()}/` : null;
  }

  function isProblemPage(url) {
    return /https:\/\/leetcode\.com\/problems\/[^\/]+/i.test(url);
  }

  function isProblemsetPage(url) {
    return /https:\/\/leetcode\.com\/problemset/i.test(url);
  }

  // --- Floating Button & Tooltip ---
  const floatingBtn = document.createElement('div');
  floatingBtn.className = 'blc-floating-btn';
  floatingBtn.title = 'PrepTags — Drag to move, click to pin';

  const btnImg = document.createElement('img');
  btnImg.src = chrome.runtime.getURL('resources/icon.png');
  btnImg.className = 'blc-btn-img';
  btnImg.draggable = false;

  const tooltip = document.createElement('div');
  tooltip.className = 'blc-tooltip';

  const restorePill = document.createElement('button');
  restorePill.className = 'blc-restore-pill';
  restorePill.type = 'button';
  restorePill.textContent = 'PrepTags';
  restorePill.title = 'Show PrepTags button';

  floatingBtn.appendChild(btnImg);
  floatingBtn.appendChild(tooltip);
  document.body.appendChild(floatingBtn);
  document.body.appendChild(restorePill);

  function clampPosition(left, top) {
    const maxLeft = Math.max(8, window.innerWidth - 56);
    const maxTop = Math.max(8, window.innerHeight - 56);
    return {
      left: Math.min(Math.max(8, left), maxLeft),
      top: Math.min(Math.max(8, top), maxTop),
    };
  }

  function updateTooltipSide() {
    const rect = floatingBtn.getBoundingClientRect();
    const openRight = rect.left < window.innerWidth / 2;
    tooltip.classList.toggle('blc-tooltip-right', openRight);
    tooltip.classList.toggle('blc-tooltip-left', !openRight);
  }

  function applyVisibility() {
    const onProblem = isProblemPage(window.location.href);
    if (!onProblem) {
      floatingBtn.style.display = 'none';
      restorePill.style.display = 'none';
      return;
    }
    floatingBtn.style.display = isCollapsed ? 'none' : 'flex';
    restorePill.style.display = isCollapsed ? 'block' : 'none';
  }

  // Load saved position & collapsed state
  if (chrome?.storage?.local) {
    chrome.storage.local.get(['blcBtnPos', 'blcCollapsed'], (res) => {
      if (res.blcBtnPos && typeof res.blcBtnPos.left === 'number' && typeof res.blcBtnPos.top === 'number') {
        const clamped = clampPosition(res.blcBtnPos.left, res.blcBtnPos.top);
        floatingBtn.style.left = `${clamped.left}px`;
        floatingBtn.style.top = `${clamped.top}px`;
        floatingBtn.style.right = 'auto';
      }
      isCollapsed = Boolean(res.blcCollapsed);
      applyVisibility();
      updateTooltipSide();
    });
  }

  // Dragging logic
  let dragState = null;
  floatingBtn.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.blc-tooltip')) return;
    const rect = floatingBtn.getBoundingClientRect();
    dragState = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false,
    };
    floatingBtn.setPointerCapture(e.pointerId);
  });

  floatingBtn.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) > 5) {
      dragState.moved = true;
      floatingBtn.classList.add('blc-dragging');
    }
    if (dragState.moved) {
      const clamped = clampPosition(dragState.origLeft + dx, dragState.origTop + dy);
      floatingBtn.style.left = `${clamped.left}px`;
      floatingBtn.style.top = `${clamped.top}px`;
      floatingBtn.style.right = 'auto';
      updateTooltipSide();
    }
  });

  floatingBtn.addEventListener('pointerup', (e) => {
    if (!dragState) return;
    const wasMoved = dragState.moved;
    dragState = null;
    floatingBtn.classList.remove('blc-dragging');
    if (wasMoved) {
      const rect = floatingBtn.getBoundingClientRect();
      if (chrome?.storage?.local) {
        chrome.storage.local.set({ blcBtnPos: { left: rect.left, top: rect.top } });
      }
    } else if (!e.target.closest('.blc-tooltip')) {
      tooltipPinned = !tooltipPinned;
      floatingBtn.classList.toggle('blc-pinned', tooltipPinned);
      updateTooltipSide();
    }
  });

  floatingBtn.addEventListener('mouseenter', updateTooltipSide);

  restorePill.addEventListener('click', () => {
    isCollapsed = false;
    applyVisibility();
    if (chrome?.storage?.local) {
      chrome.storage.local.set({ blcCollapsed: false });
    }
  });

  window.addEventListener('resize', () => {
    if (floatingBtn.style.left) {
      const rect = floatingBtn.getBoundingClientRect();
      const clamped = clampPosition(rect.left, rect.top);
      floatingBtn.style.left = `${clamped.left}px`;
      floatingBtn.style.top = `${clamped.top}px`;
    }
    updateTooltipSide();
  });

  // --- Full Company Modal ---
  const modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'blc-modal-backdrop';
  modalBackdrop.style.display = 'none';
  document.body.appendChild(modalBackdrop);

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) modalBackdrop.style.display = 'none';
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalBackdrop.style.display !== 'none') {
      modalBackdrop.style.display = 'none';
    }
  });

  async function openCompanyModal(companyName) {
    const [{ companyDataMap }, solvedState] = await Promise.all([
      getDatasets(),
      globalThis.PrepTagsSync ? globalThis.PrepTagsSync.loadSolvedState() : Promise.resolve({ solvedSet: new Set() }),
    ]);
    let solvedSet = solvedState.solvedSet || new Set();
    const allQuestions = companyDataMap[companyName] || [];

    modalBackdrop.textContent = '';

    const card = document.createElement('div');
    card.className = 'blc-modal-card';

    // Header
    const header = document.createElement('div');
    header.className = 'blc-modal-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'blc-modal-title-wrap';
    const titleEl = document.createElement('h2');
    titleEl.className = 'blc-modal-title';
    titleEl.textContent = companyName;
    const countBadge = document.createElement('span');
    countBadge.className = 'blc-modal-count';
    countBadge.textContent = `${allQuestions.length} problems`;
    titleWrap.appendChild(titleEl);
    titleWrap.appendChild(countBadge);

    const headerActions = document.createElement('div');
    headerActions.className = 'blc-modal-actions';

    const syncBtn = document.createElement('button');
    syncBtn.type = 'button';
    syncBtn.className = 'blc-btn-sync';
    syncBtn.textContent = solvedSet.size > 0 ? `Synced (${solvedSet.size})` : 'Sync Solved';
    syncBtn.title = 'Fetch your solved problems from your logged-in LeetCode account';
    syncBtn.addEventListener('click', async () => {
      if (!globalThis.PrepTagsSync) return;
      syncBtn.disabled = true;
      syncBtn.textContent = 'Syncing...';
      try {
        const res = await globalThis.PrepTagsSync.syncSolvedFromLeetCode();
        solvedSet = res.solvedSet;
        syncBtn.textContent = `Synced (${res.count})`;
        renderList();
      } catch (err) {
        syncBtn.textContent = 'Sign in first';
        syncBtn.title = err.message || 'Please sign in to leetcode.com';
      } finally {
        syncBtn.disabled = false;
      }
    });

    const randomBtn = document.createElement('button');
    randomBtn.type = 'button';
    randomBtn.className = 'blc-btn-random';
    randomBtn.textContent = 'Random';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'blc-btn-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      modalBackdrop.style.display = 'none';
    });

    headerActions.appendChild(syncBtn);
    headerActions.appendChild(randomBtn);
    headerActions.appendChild(closeBtn);
    header.appendChild(titleWrap);
    header.appendChild(headerActions);

    // Filter controls
    const controls = document.createElement('div');
    controls.className = 'blc-modal-controls';

    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'blc-search-input';
    searchInput.placeholder = 'Search problem title...';

    const filterRow = document.createElement('div');
    filterRow.className = 'blc-filter-row';

    let selectedDiff = 'All';
    let selectedTf = 'All';
    let selectedStatus = 'All';

    const diffGroup = document.createElement('div');
    diffGroup.className = 'blc-pill-group';
    for (const diff of ['All', 'Easy', 'Medium', 'Hard']) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `blc-filter-pill${diff === 'All' ? ' active' : ''}`;
      btn.textContent = diff;
      btn.addEventListener('click', () => {
        selectedDiff = diff;
        for (const b of diffGroup.children) b.classList.remove('active');
        btn.classList.add('active');
        renderList();
      });
      diffGroup.appendChild(btn);
    }

    const statusGroup = document.createElement('div');
    statusGroup.className = 'blc-pill-group';
    for (const status of ['All', 'Unsolved', 'Solved']) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `blc-filter-pill${status === 'All' ? ' active' : ''}`;
      btn.textContent = status;
      btn.addEventListener('click', () => {
        selectedStatus = status;
        for (const b of statusGroup.children) b.classList.remove('active');
        btn.classList.add('active');
        renderList();
      });
      statusGroup.appendChild(btn);
    }

    const tfGroup = document.createElement('div');
    tfGroup.className = 'blc-pill-group';
    for (const tf of ['All', '30d', '3m', '6m', '>6m']) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `blc-filter-pill${tf === 'All' ? ' active' : ''}`;
      btn.textContent = tf;
      btn.addEventListener('click', () => {
        selectedTf = tf;
        for (const b of tfGroup.children) b.classList.remove('active');
        btn.classList.add('active');
        renderList();
      });
      tfGroup.appendChild(btn);
    }

    filterRow.appendChild(diffGroup);
    filterRow.appendChild(statusGroup);
    filterRow.appendChild(tfGroup);
    controls.appendChild(searchInput);
    controls.appendChild(filterRow);

    const listEl = document.createElement('div');
    listEl.className = 'blc-modal-list';

    function isSolved(item) {
      const slug = globalThis.PrepTagsSync
        ? globalThis.PrepTagsSync.extractSlug(item.url)
        : '';
      return slug ? solvedSet.has(slug) : false;
    }

    function getFiltered() {
      const q = searchInput.value.trim().toLowerCase();
      return allQuestions.filter((item) => {
        if (selectedDiff !== 'All' && item.diff !== selectedDiff) return false;
        if (selectedTf !== 'All' && item.tf !== selectedTf) return false;
        if (selectedStatus === 'Solved' && !isSolved(item)) return false;
        if (selectedStatus === 'Unsolved' && isSolved(item)) return false;
        if (q && !item.title.toLowerCase().includes(q)) return false;
        return true;
      });
    }

    function renderList() {
      const items = getFiltered();
      const solvedInCompany = allQuestions.filter(isSolved).length;
      countBadge.textContent =
        solvedSet.size > 0
          ? `${items.length} shown • ${solvedInCompany}/${allQuestions.length} solved`
          : `${items.length} / ${allQuestions.length} problems`;
      listEl.textContent = '';

      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'blc-empty-msg';
        empty.textContent = 'No matching problems found.';
        listEl.appendChild(empty);
        return;
      }

      const frag = document.createDocumentFragment();
      for (const item of items) {
        const row = document.createElement('a');
        row.className = 'blc-problem-row';
        if (currentBaseUrl && item.url === currentBaseUrl) {
          row.classList.add('blc-current-problem');
        }
        row.href = item.url;

        const nameWrap = document.createElement('span');
        nameWrap.className = 'blc-problem-name-wrap';

        if (isSolved(item)) {
          const check = document.createElement('span');
          check.className = 'blc-solved-check';
          check.textContent = '✓';
          check.title = 'Solved';
          nameWrap.appendChild(check);
        }

        const nameSpan = document.createElement('span');
        nameSpan.className = 'blc-problem-name';
        nameSpan.textContent = item.title;
        nameWrap.appendChild(nameSpan);

        const metaWrap = document.createElement('span');
        metaWrap.className = 'blc-problem-meta';

        if (item.diff) {
          const diffBadge = document.createElement('span');
          diffBadge.className = `blc-diff blc-diff-${item.diff.toLowerCase()}`;
          diffBadge.textContent = item.diff;
          metaWrap.appendChild(diffBadge);
        }

        if (item.tf && TF_LABELS[item.tf]) {
          const tfBadge = document.createElement('span');
          tfBadge.className = `blc-tf blc-tf-${item.tf.replace('>', 'gt')}`;
          tfBadge.textContent = TF_LABELS[item.tf];
          metaWrap.appendChild(tfBadge);
        }

        if (typeof item.freq === 'number') {
          const freqBadge = document.createElement('span');
          freqBadge.className = 'blc-freq';
          freqBadge.textContent = `${item.freq}%`;
          metaWrap.appendChild(freqBadge);
        }

        row.appendChild(nameWrap);
        row.appendChild(metaWrap);
        frag.appendChild(row);
      }
      listEl.appendChild(frag);
    }

    randomBtn.addEventListener('click', () => {
      const filtered = getFiltered().filter((q) => q.url !== currentBaseUrl);
      const unsolved = filtered.filter((q) => !isSolved(q));
      const pool = unsolved.length > 0 ? unsolved : filtered.length > 0 ? filtered : getFiltered();
      if (pool.length === 0) return;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      window.location.href = pick.url;
    });

    searchInput.addEventListener('input', renderList);

    card.appendChild(header);
    card.appendChild(controls);
    card.appendChild(listEl);
    modalBackdrop.appendChild(card);

    renderList();
    modalBackdrop.style.display = 'flex';
    searchInput.focus();
  }

  // --- Update Tooltip on Problem Page ---
  async function updateProblemTooltip(url) {
    currentBaseUrl = extractBaseProblemUrl(url);
    applyVisibility();
    if (!currentBaseUrl) return;

    try {
      const { problemMap } = await getDatasets();
      const problem = problemMap.get(currentBaseUrl);
      const rawCompanies = problem ? problem.companies : [];
      const companies = [...rawCompanies].sort((a, b) => {
        const nameA = typeof a === 'string' ? a : a.name;
        const nameB = typeof b === 'string' ? b : b.name;
        return nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
      });

      tooltip.textContent = '';

      const header = document.createElement('div');
      header.className = 'blc-tooltip-header';

      const headerTitle = document.createElement('span');
      headerTitle.textContent = companies.length
        ? `Asked by ${companies.length} companies`
        : 'Company Data Unavailable';

      const hideBtn = document.createElement('button');
      hideBtn.type = 'button';
      hideBtn.className = 'blc-hide-btn';
      hideBtn.textContent = 'Hide';
      hideBtn.title = 'Minimize floating button';
      hideBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        isCollapsed = true;
        tooltipPinned = false;
        floatingBtn.classList.remove('blc-pinned');
        applyVisibility();
        if (chrome?.storage?.local) {
          chrome.storage.local.set({ blcCollapsed: true });
        }
      });

      header.appendChild(headerTitle);
      header.appendChild(hideBtn);
      tooltip.appendChild(header);

      if (companies.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'blc-tooltip-empty';
        empty.textContent = 'No company tags recorded for this problem yet.';
        tooltip.appendChild(empty);
        return;
      }

      const grid = document.createElement('div');
      grid.className = 'blc-company-grid';

      for (const c of companies) {
        const name = typeof c === 'string' ? c : c.name;
        const tf = typeof c === 'object' ? c.tf : null;
        const freq = typeof c === 'object' ? c.freq : null;

        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'blc-company-chip';
        chip.title = `${name}${tf && tf !== 'all' ? ` • ${tf}` : ''}${typeof freq === 'number' ? ` • ${freq}%` : ''} (Click for all problems)`;

        const nameSpan = document.createElement('span');
        nameSpan.className = 'blc-chip-name';
        nameSpan.textContent = name;
        chip.appendChild(nameSpan);

        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          openCompanyModal(name);
        });

        grid.appendChild(chip);
      }
      tooltip.appendChild(grid);
    } catch (err) {
      console.error('PrepTags error loading data:', err);
    }
  }

  // --- Inline Tags on /problemset/ ---
  async function annotateProblemsetRows() {
    if (!isProblemsetPage(window.location.href)) return;
    try {
      const { problemMap } = await getDatasets();
      const links = Array.from(document.querySelectorAll('a[href*="/problems/"]')).filter((a) => {
        if (a.dataset.blcTagged) return false;
        if (a.closest('.blc-modal-backdrop')) return false;
        const href = a.getAttribute('href') || '';
        // Skip solution/submission sub-links
        if (/\/(submissions|solutions|description)\b/i.test(href)) return false;
        const text = a.textContent.trim();
        // Problemset rows typically start with problem number or have substantial title text
        return text.length > 0 && (a.closest('[role="row"]') || a.closest('tr') || /^\d+\.\s/.test(text));
      });

      if (links.length === 0) return;

      const BATCH = 20;
      for (let i = 0; i < links.length; i += BATCH) {
        const batch = links.slice(i, i + BATCH);
        await new Promise((resolve) =>
          requestAnimationFrame(() => {
            for (const link of batch) {
              link.dataset.blcTagged = '1';
              const fullUrl = new URL(link.getAttribute('href'), 'https://leetcode.com').href;
              const baseUrl = extractBaseProblemUrl(fullUrl);
              if (!baseUrl) continue;

              const prob = problemMap.get(baseUrl);
              if (!prob || !prob.companies || prob.companies.length === 0) continue;

              const container = document.createElement('span');
              container.className = 'blc-inline-tags';

              const top = prob.companies.slice(0, 3);
              for (const c of top) {
                const cname = typeof c === 'string' ? c : c.name;
                const pill = document.createElement('button');
                pill.type = 'button';
                pill.className = 'blc-inline-pill';
                pill.textContent = cname;
                pill.addEventListener('click', (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openCompanyModal(cname);
                });
                container.appendChild(pill);
              }

              if (prob.companies.length > 3) {
                const more = document.createElement('span');
                more.className = 'blc-inline-more';
                more.textContent = `+${prob.companies.length - 3}`;
                container.appendChild(more);
              }

              const parent = link.parentElement;
              if (parent && !parent.querySelector('.blc-inline-tags')) {
                parent.appendChild(container);
              }
            }
            resolve();
          })
        );
      }
    } catch (err) {
      console.error('PrepTags problemset annotation error:', err);
    }
  }

  // Initial run
  updateProblemTooltip(window.location.href);
  annotateProblemsetRows();
  if (globalThis.PrepTagsSync) {
    globalThis.PrepTagsSync.autoSyncIfStale();
  }

  // Observe SPA navigation & problemset table updates
  let debounceTimer;
  new MutationObserver(() => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
        tooltipPinned = false;
        floatingBtn.classList.remove('blc-pinned');
        updateProblemTooltip(lastUrl);
      }
      if (isProblemsetPage(window.location.href)) {
        annotateProblemsetRows();
      }
    }, 250);
  }).observe(document.body, { subtree: true, childList: true });
})();
