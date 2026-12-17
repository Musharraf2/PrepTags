# PrepTags — LeetCode Company Insights

**PrepTags** is a Chrome extension (Manifest V3) that displays company tags, interview recency (`30d`, `3m`, `6m`, `>6m`), and frequency on LeetCode problem pages, and lets you explore **3,691** problems across **1,073** companies completely offline.

---

## Features

- **Alphabetical Company Grid:** Draggable, collapsible floating button on LeetCode problem pages that reveals an alphabetical grid of companies asking the problem.
- **Full Company Modal:** Click any company to view **all** of its problems with search, Difficulty filter (`Easy` / `Medium` / `Hard`), Timeframe filter (`30d` / `3m` / `6m` / `>6m`), frequency percentage, and a **Random** problem picker.
- **Problemset Inline Tags:** Displays top recent company tags directly on `leetcode.com/problemset/` rows.
- **Company Explorer Popup:** Search all 1,073 companies from the extension toolbar, filter problems by difficulty/recency, or jump to a random problem.
- **100% Client-Side:** All data is bundled locally—no external tracking or user data collection.

---

## Installation (Chrome / Edge / Brave)

1. **Clone or Download this Repository:**
   ```sh
   git clone https://github.com/Musharraf2/PrepTags.git
   ```
2. **Load in Chrome:**
   - Open `chrome://extensions/`
   - Enable **Developer mode** (top right)
   - Click **Load unpacked**
   - Select the `PrepTags` folder
3. **Usage:**
   - Open any problem on `https://leetcode.com/problems/...` or browse `https://leetcode.com/problemset/`
   - Hover or click the floating button to view company tags, or click the extension icon in your toolbar to search by company.
