/**
 * Settings navigation mirroring Kilo Code's settings panel (sections + tabs).
 * Tabs Axiom implements are enabled; the rest render disabled so the full
 * Kilo surface is visible without dead ends. Pure data + HTML, no vscode dep.
 */

/**
 * Kilo tab ids grouped into sidebar sections. `enabled` pages Axiom serves.
 * @type {Array<{section: string, items: Array<{id: string, label: string, enabled: boolean}>}>}
 */
const SECTIONS = [
  {
    section: 'Providers & models',
    items: [
      { id: 'providers', label: 'Providers', enabled: true },
      { id: 'models', label: 'Models', enabled: true },
    ],
  },
  {
    section: 'Agent',
    items: [
      { id: 'agentBehaviour', label: 'Agent Behaviour', enabled: false },
      { id: 'autoApprove', label: 'Auto Approve', enabled: false },
      { id: 'checkpoints', label: 'Checkpoints', enabled: false },
      { id: 'context', label: 'Context', enabled: false },
    ],
  },
  {
    section: 'Interface',
    items: [
      { id: 'display', label: 'Display', enabled: false },
      { id: 'notifications', label: 'Notifications', enabled: true },
      { id: 'language', label: 'Language', enabled: false },
    ],
  },
  {
    section: 'Tools',
    items: [
      { id: 'browser', label: 'Web Tools', enabled: false },
      { id: 'autocomplete', label: 'Autocomplete', enabled: false },
      { id: 'commitMessage', label: 'Commit Message', enabled: false },
      { id: 'indexing', label: 'Indexing', enabled: false },
      { id: 'sandboxing', label: 'Sandboxing', enabled: false },
    ],
  },
  {
    section: 'System',
    items: [
      { id: 'experimental', label: 'Experimental', enabled: false },
      { id: 'aboutKiloCode', label: 'About Axiom', enabled: false },
    ],
  },
];

/**
 * Single nav button. Disabled items render grayed, unclickable, with a note.
 * @param {{id: string, label: string, enabled: boolean}} item - Nav item.
 * @param {string} activeId - Currently shown tab id.
 * @returns {string} Button HTML.
 */
function navItemHtml(item, activeId) {
  if (!item.enabled) {
    return `<button type="button" class="nav-item disabled" data-tab="${item.id}" disabled tabindex="-1" title="Not available in Axiom">${item.label}</button>`;
  }
  const active = item.id === activeId ? ' active' : '';
  const current = item.id === activeId ? ' aria-current="true"' : '';
  return `<button type="button" class="nav-item${active}" data-tab="${item.id}"${current}>${item.label}</button>`;
}

/**
 * Renders the sidebar section list; the active tab gets `.active`.
 * @param {string} activeId - Currently shown tab id.
 * @returns {string} Sidebar HTML fragment.
 */
function renderSidebar(activeId) {
  const sections = SECTIONS.map(
    (group) =>
      `<div class="nav-section"><h3>${group.section}</h3>${group.items
        .map((item) => navItemHtml(item, activeId))
        .join('')}</div>`
  );
  return `<aside id="sidebar" aria-label="Settings sections">${sections.join('')}</aside>`;
}

/**
 * Finds a nav item by tab id.
 * @param {string} id - Tab id to look up.
 * @returns {{id: string, label: string, enabled: boolean}|undefined} Item or undefined.
 */
function findItem(id) {
  for (const group of SECTIONS) {
    const hit = group.items.find((item) => item.id === id);
    if (hit) return hit;
  }
  return undefined;
}

module.exports = { SECTIONS, renderSidebar, navItemHtml, findItem };
