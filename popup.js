let companyData = {};
let sortedCompanies = [];
let solvedSet = new Set();
let activeCompany = null;
let selectedDiff = 'All';
let selectedTf = 'All';
let selectedStatus = 'All';

const statusText = document.getElementById('statusText');
const syncBtn = document.getElementById('syncBtn');
const backBtn = document.getElementById('backBtn');
const companyView = document.getElementById('companyView');
const problemView = document.getElementById('problemView');
const companySearch = document.getElementById('companySearch');
const companyList = document.getElementById('companyList');
const selectedCompanyName = document.getElementById('selectedCompanyName');
const randomProblemBtn = document.getElementById('randomProblemBtn');
const problemSearch = document.getElementById('problemSearch');
const problemList = document.getElementById('problemList');
const diffFilters = document.getElementById('diffFilters');
const statusFilters = document.getElementById('statusFilters');
const tfFilters = document.getElementById('tfFilters');

function isSolved(item) {
  const slug = globalThis.PrepTagsSync ? globalThis.PrepTagsSync.extractSlug(item.url) : '';
  return slug ? solvedSet.has(slug) : false;
}

function updateHeaderStatus() {
  if (activeCompany) {
    const items = getFilteredProblems();
    const total = (companyData[activeCompany] || []).length;
    const solvedInComp = (companyData[activeCompany] || []).filter(isSolved).length;
    statusText.textContent =
      solvedSet.size > 0
        ? `${items.length} shown • ${solvedInComp}/${total} solved`
        : `${items.length} matching problems`;
  } else {
    statusText.textContent =
      solvedSet.size > 0
        ? `${sortedCompanies.length} companies • ${solvedSet.size} solved`
        : `${sortedCompanies.length} companies`;
  }
}

function renderCompanyList() {
  const query = companySearch.value.trim().toLowerCase();
  const matches = query
    ? sortedCompanies.filter((c) => c.name.toLowerCase().includes(query))
    : sortedCompanies;

  const slice = matches.slice(0, 80);
  companyList.textContent = '';

  if (slice.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No companies match your search.';
    companyList.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const c of slice) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'row-btn';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'row-title';
    nameSpan.textContent = c.name;

    const countSpan = document.createElement('span');
    countSpan.className = 'count-pill';
    countSpan.textContent = `${c.count}`;

    btn.appendChild(nameSpan);
    btn.appendChild(countSpan);
    btn.addEventListener('click', () => openCompany(c.name));
    frag.appendChild(btn);
  }
  companyList.appendChild(frag);
}

function getFilteredProblems() {
  if (!activeCompany) return [];
  const list = companyData[activeCompany] || [];
  const q = problemSearch.value.trim().toLowerCase();
  return list.filter((item) => {
    if (selectedDiff !== 'All' && item.diff !== selectedDiff) return false;
    if (selectedTf !== 'All' && item.tf !== selectedTf) return false;
    if (selectedStatus === 'Solved' && !isSolved(item)) return false;
    if (selectedStatus === 'Unsolved' && isSolved(item)) return false;
    if (q && !item.title.toLowerCase().includes(q)) return false;
    return true;
  });
}

function renderProblemList() {
  const items = getFilteredProblems();
  updateHeaderStatus();
  problemList.textContent = '';

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No matching problems.';
    problemList.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of items.slice(0, 150)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'row-btn';

    const titleWrap = document.createElement('span');
    titleWrap.className = 'row-title-wrap';

    if (isSolved(item)) {
      const checkEl = document.createElement('span');
      checkEl.className = 'solved-check';
      checkEl.textContent = '✓';
      checkEl.title = 'Solved';
      titleWrap.appendChild(checkEl);
    }

    const titleSpan = document.createElement('span');
    titleSpan.className = 'row-title';
    titleSpan.textContent = item.title;
    titleWrap.appendChild(titleSpan);

    const metaSpan = document.createElement('span');
    metaSpan.className = 'row-meta';

    if (item.diff) {
      const diffEl = document.createElement('span');
      diffEl.className = `diff-${item.diff.toLowerCase()}`;
      diffEl.textContent = item.diff;
      metaSpan.appendChild(diffEl);
    }
    if (item.tf) {
      const tfEl = document.createElement('span');
      tfEl.className = 'tf-badge';
      tfEl.textContent = item.tf;
      metaSpan.appendChild(tfEl);
    }
    if (typeof item.freq === 'number') {
      const freqEl = document.createElement('span');
      freqEl.className = 'freq-badge';
      freqEl.textContent = `${item.freq}%`;
      metaSpan.appendChild(freqEl);
    }

    btn.appendChild(titleWrap);
    btn.appendChild(metaSpan);
    btn.addEventListener('click', () => {
      chrome.tabs.create({ url: item.url });
    });
    frag.appendChild(btn);
  }
  problemList.appendChild(frag);
}

function openCompany(name) {
  activeCompany = name;
  selectedCompanyName.textContent = name;
  problemSearch.value = '';
  selectedDiff = 'All';
  selectedTf = 'All';
  selectedStatus = 'All';
  for (const b of diffFilters.children) b.classList.toggle('active', b.dataset.val === 'All');
  for (const b of statusFilters.children) b.classList.toggle('active', b.dataset.val === 'All');
  for (const b of tfFilters.children) b.classList.toggle('active', b.dataset.val === 'All');

  companyView.hidden = true;
  problemView.hidden = false;
  backBtn.hidden = false;
  renderProblemList();
  problemSearch.focus();
}

backBtn.addEventListener('click', () => {
  activeCompany = null;
  problemView.hidden = true;
  companyView.hidden = false;
  backBtn.hidden = true;
  updateHeaderStatus();
  companySearch.focus();
});

syncBtn.addEventListener('click', async () => {
  if (!globalThis.PrepTagsSync) return;
  syncBtn.disabled = true;
  syncBtn.textContent = 'Syncing...';
  try {
    const res = await globalThis.PrepTagsSync.syncSolvedFromLeetCode();
    solvedSet = res.solvedSet;
    syncBtn.textContent = `Synced (${res.count})`;
    updateHeaderStatus();
    if (activeCompany) renderProblemList();
  } catch (err) {
    syncBtn.textContent = 'Sign in';
    syncBtn.title = err.message || 'Sign in to leetcode.com in Chrome first';
  } finally {
    syncBtn.disabled = false;
  }
});

companySearch.addEventListener('input', renderCompanyList);
problemSearch.addEventListener('input', renderProblemList);

diffFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  selectedDiff = btn.dataset.val;
  for (const b of diffFilters.children) b.classList.toggle('active', b === btn);
  renderProblemList();
});

statusFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  selectedStatus = btn.dataset.val;
  for (const b of statusFilters.children) b.classList.toggle('active', b === btn);
  renderProblemList();
});

tfFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  selectedTf = btn.dataset.val;
  for (const b of tfFilters.children) b.classList.toggle('active', b === btn);
  renderProblemList();
});

randomProblemBtn.addEventListener('click', () => {
  const items = getFilteredProblems();
  if (items.length === 0) return;
  const unsolved = items.filter((q) => !isSolved(q));
  const pool = unsolved.length > 0 ? unsolved : items;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  chrome.tabs.create({ url: pick.url });
});

document.getElementById('contribute').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://github.com/Musharraf2/PrepTags' });
});

(async () => {
  try {
    const [res, solvedState] = await Promise.all([
      fetch(chrome.runtime.getURL('resources/companyData.json')),
      globalThis.PrepTagsSync
        ? globalThis.PrepTagsSync.loadSolvedState()
        : Promise.resolve({ solvedSet: new Set() }),
    ]);
    companyData = await res.json();
    solvedSet = solvedState.solvedSet || new Set();
    if (solvedSet.size > 0) {
      syncBtn.textContent = `Synced (${solvedSet.size})`;
    }
    sortedCompanies = Object.keys(companyData)
      .map((name) => ({ name, count: companyData[name].length }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    updateHeaderStatus();
    renderCompanyList();
  } catch (err) {
    statusText.textContent = 'Failed to load data';
    console.error('PrepTags popup error:', err);
  }
})();
