(() => {
  const GRAPHQL_URL = 'https://leetcode.com/graphql';
  const AUTO_SYNC_INTERVAL_MS = 30 * 60 * 1000;

  const USER_STATUS_QUERY = `
    query globalData {
      userStatus {
        isSignedIn
        username
      }
    }
  `;

  const SOLVED_LIST_QUERY = `
    query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
      problemsetQuestionList: questionList(
        categorySlug: $categorySlug
        limit: $limit
        skip: $skip
        filters: $filters
      ) {
        total: totalNum
        questions: data {
          titleSlug
          status
        }
      }
    }
  `;

  function extractSlug(url) {
    if (!url) return '';
    const m = url.match(/https?:\/\/leetcode\.com\/problems\/([^\/?#]+)/i);
    return m ? m[1].toLowerCase() : '';
  }

  async function graphqlRequest(query, variables = {}) {
    const res = await fetch(GRAPHQL_URL, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) {
      throw new Error(`LeetCode GraphQL HTTP ${res.status}`);
    }
    const json = await res.json();
    if (json.errors && json.errors.length > 0) {
      throw new Error(json.errors[0].message || 'GraphQL error');
    }
    return json.data;
  }

  async function loadSolvedState() {
    if (!chrome?.storage?.local) {
      return { solvedSet: new Set(), syncedAt: null, username: null };
    }
    const data = await chrome.storage.local.get([
      'blcSolvedSlugs',
      'blcSolvedSyncedAt',
      'blcUsername',
    ]);
    return {
      solvedSet: new Set(Array.isArray(data.blcSolvedSlugs) ? data.blcSolvedSlugs : []),
      syncedAt: data.blcSolvedSyncedAt || null,
      username: data.blcUsername || null,
    };
  }

  async function syncSolvedFromLeetCode() {
    const statusData = await graphqlRequest(USER_STATUS_QUERY);
    const userStatus = statusData?.userStatus;
    if (!userStatus || !userStatus.isSignedIn) {
      throw new Error('Please sign in to leetcode.com in Chrome first.');
    }

    const solvedSlugs = new Set();
    const limit = 1000;
    let skip = 0;
    let total = Infinity;

    while (skip < total) {
      const listData = await graphqlRequest(SOLVED_LIST_QUERY, {
        categorySlug: '',
        limit,
        skip,
        filters: { status: 'AC' },
      });
      const block = listData?.problemsetQuestionList;
      if (!block || !Array.isArray(block.questions)) break;
      total = typeof block.total === 'number' ? block.total : 0;
      for (const q of block.questions) {
        if (q?.titleSlug) solvedSlugs.add(q.titleSlug.toLowerCase());
      }
      if (block.questions.length < limit) break;
      skip += limit;
    }

    const slugsArray = Array.from(solvedSlugs);
    const syncedAt = Date.now();
    const username = userStatus.username || null;

    if (chrome?.storage?.local) {
      await chrome.storage.local.set({
        blcSolvedSlugs: slugsArray,
        blcSolvedSyncedAt: syncedAt,
        blcUsername: username,
      });
    }

    return {
      solvedSet: solvedSlugs,
      count: slugsArray.length,
      syncedAt,
      username,
    };
  }

  async function autoSyncIfStale() {
    try {
      const { syncedAt } = await loadSolvedState();
      if (!syncedAt || Date.now() - syncedAt > AUTO_SYNC_INTERVAL_MS) {
        return await syncSolvedFromLeetCode();
      }
    } catch {
      // Silent ignore on auto-sync (e.g. user not logged in)
    }
    return null;
  }

  globalThis.PrepTagsSync = {
    extractSlug,
    loadSolvedState,
    syncSolvedFromLeetCode,
    autoSyncIfStale,
  };
})();
