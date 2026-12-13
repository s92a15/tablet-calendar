/**
 * Page 4: 待辦事項 (Google Tasks 雙向連動) (js/views/tasks.js)
 */
import { formatYmd } from '../timetable-engine.js';
import { ICONS, bindImeSafeEnter, escapeHtml } from '../ui-helpers.js';

export function renderTasksView(container, state, actions) {
  const lists = state.personal.taskLists || [];
  const activeListId = state.config.activeTaskListId || (lists[0] && lists[0].id) || '@default';
  const filter = state.ui.taskFilter || 'pending'; // 'pending' | 'completed' | 'all'
  const tasks = (state.personal.tasksByList && state.personal.tasksByList[activeListId]) || [];

  const filtered = tasks.filter((t) => {
    if (filter === 'pending') return !t.completed;
    if (filter === 'completed') return t.completed;
    return true;
  });

  const pendingCount = tasks.filter((t) => !t.completed).length;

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
          <form class="tasks-add-form" id="tasksAddForm">
            <label for="tasksAddInput" class="sr-only">新增待辦標題</label>
            <input id="tasksAddInput" type="text" class="input-field" placeholder="輸入待辦事項，按 Enter 新增…" autocomplete="off" />
            <label for="tasksAddDue" class="sr-only">到期日</label>
            <input id="tasksAddDue" type="date" class="input-field input-date" value="${formatYmd(state.now || new Date())}" />
            <button type="submit" class="btn btn-primary">新增</button>
          </form>
        </header>

        <div class="tasks-list">
          ${filtered.length
            ? filtered.map((t) => renderTaskFullRow(t, activeListId)).join('')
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

  container.querySelectorAll('[data-toggle-task]').forEach((cb) => {
    cb.addEventListener('change', () => {
      actions.toggleTask(cb.dataset.listId, cb.dataset.taskId, cb.checked);
    });
  });

  container.querySelectorAll('[data-edit-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = tasks.find((item) => item.id === btn.dataset.editTask);
      if (t) actions.openTaskEdit(activeListId, t);
    });
  });

  container.querySelectorAll('[data-delete-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.deleteTask(activeListId, btn.dataset.deleteTask);
    });
  });

  const form = container.querySelector('#tasksAddForm');
  const input = container.querySelector('#tasksAddInput');
  const dueInput = container.querySelector('#tasksAddDue');
  if (form && input) {
    const submitFn = () => {
      const title = input.value.trim();
      if (!title) return;
      input.value = '';
      actions.createTask(activeListId, {
        title,
        due: dueInput ? dueInput.value : ''
      });
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitFn();
    });
    bindImeSafeEnter(input, submitFn);
  }
}

function renderTaskFullRow(task, listId) {
  return `
    <div class="task-full-row ${task.completed ? 'is-done' : ''}">
      <label class="task-row-main">
        <input type="checkbox" class="task-cb-input" data-toggle-task="1" data-list-id="${escapeHtml(listId)}" data-task-id="${escapeHtml(task.id)}" ${task.completed ? 'checked' : ''} />
        <span class="task-cb-box" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="task-cb-svg"><path d="M5 12.5l4.5 4.5L19 7"/></svg>
        </span>
        <div class="task-text-col">
          <span class="task-title">${escapeHtml(task.title)}</span>
          ${task.notes ? `<span class="task-notes">${escapeHtml(task.notes)}</span>` : ''}
        </div>
      </label>
      <div class="task-row-actions">
        ${task.due ? `<span class="task-due tabular">${escapeHtml(task.due)}</span>` : ''}
        <button type="button" class="icon-btn" data-edit-task="${escapeHtml(task.id)}" aria-label="編輯待辦">${ICONS.edit}</button>
        <button type="button" class="icon-btn is-danger" data-delete-task="${escapeHtml(task.id)}" aria-label="刪除待辦">${ICONS.trash}</button>
      </div>
    </div>
  `;
}
