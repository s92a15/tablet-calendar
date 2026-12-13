/**
 * Page 4: 待辦事項（純顯示看板） (js/views/tasks.js)
 */
import { escapeHtml } from '../ui-helpers.js';

export function renderTasksView(container, state, actions) {
  const lists = state.personal.taskLists || [];
  const activeListId = state.config.activeTaskListId || (lists[0] && lists[0].id) || '@default';
  const filter = state.ui.taskFilter || 'pending';
  const tasks = (state.personal.tasksByList && state.personal.tasksByList[activeListId]) || [];

  const filtered = tasks.filter((t) => {
    if (filter === 'pending') return !t.completed;
    if (filter === 'completed') return t.completed;
    return true;
  });

  const pendingCount = tasks.filter((t) => !t.completed).length;

  const densityCls = filtered.length <= 4 ? 'is-sparse' : (filtered.length <= 10 ? 'is-medium' : '');

  container.innerHTML = `
    <div class="tasks-shell">
      <aside class="card tasks-sidebar" aria-label="待辦清單與篩選">
        <div class="sidebar-group">
          <div class="sidebar-title">清單</div>
          ${lists.map((l) => `
            <button type="button" class="sidebar-item ${l.id === activeListId ? 'is-active' : ''}" data-select-list="${escapeHtml(l.id)}">
              <span>${escapeHtml(l.title)}</span>
            </button>
          `).join('')}
        </div>

        <div class="sidebar-group">
          <div class="sidebar-title">顯示狀態</div>
          <button type="button" class="sidebar-item ${filter === 'pending' ? 'is-active' : ''}" data-task-filter="pending">未完成 (${pendingCount})</button>
          <button type="button" class="sidebar-item ${filter === 'completed' ? 'is-active' : ''}" data-task-filter="completed">已完成</button>
          <button type="button" class="sidebar-item ${filter === 'all' ? 'is-active' : ''}" data-task-filter="all">全部項目</button>
        </div>
      </aside>

      <div class="card tasks-main">
        <header class="view-toolbar tasks-head">
          <h2 class="view-heading">待辦事項${state.personal.isDemo ? '（預覽）' : ''}</h2>
        </header>

        <div class="tasks-grid-list ${densityCls}">
          ${filtered.length
            ? filtered.map((t) => `
              <div class="task-full-row ${t.completed ? 'is-done' : ''}">
                <span class="task-dot ${t.completed ? 'is-done' : ''}" aria-hidden="true"></span>
                <div class="task-text-col">
                  <span class="task-title">${escapeHtml(t.title)}</span>
                  ${t.notes ? `<span class="task-notes">${escapeHtml(t.notes)}</span>` : ''}
                </div>
                ${t.due ? `<span class="task-due tabular">${escapeHtml(t.due)}</span>` : ''}
              </div>
            `).join('')
            : '<div class="empty-state">目前沒有符合條件的待辦事項</div>'}
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-select-list]').forEach((btn) => {
    btn.addEventListener('click', () => actions.selectTaskList(btn.dataset.selectList));
  });

  container.querySelectorAll('[data-task-filter]').forEach((btn) => {
    btn.addEventListener('click', () => actions.setTaskFilter(btn.dataset.taskFilter));
  });
}
