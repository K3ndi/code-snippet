const vscode = acquireVsCodeApi();

let allSnippets = [];
let selectedSnippet = null;
let currentTag = 'all';
let isEditMode = false;
let editingSnippetId = null;

const elements = {
  searchInput: document.getElementById('searchInput'),
  listPane: document.getElementById('listPane'),
  detailPane: document.getElementById('detailPane'),
  detailTitle: document.getElementById('detailTitle'),
  detailMeta: document.getElementById('detailMeta'),
  detailNote: document.getElementById('detailNote'),
  detailCode: document.getElementById('detailCode'),
  formPane: document.getElementById('formPane'),
  formTitleHeader: document.getElementById('formTitleHeader'),
  formTitleInput: document.getElementById('formTitleInput'),
  formLanguage: document.getElementById('formLanguage'),
  formTags: document.getElementById('formTags'),
  formNote: document.getElementById('formNote'),
  formCode: document.getElementById('formCode'),
  detailBackBtn: document.getElementById('detailBackBtn'),
  insertBtn: document.getElementById('insertBtn'),
  copyBtn: document.getElementById('copyBtn'),
  editBtn: document.getElementById('editBtn'),
  deleteBtn: document.getElementById('deleteBtn'),
  formSaveBtn: document.getElementById('formSaveBtn'),
  formCancelBtn: document.getElementById('formCancelBtn'),
  addBtn: document.getElementById('addBtn'),
  tagButtons: document.querySelectorAll('.tag-btn'),
};

// Event listeners
elements.searchInput.addEventListener('input', handleSearch);
elements.detailBackBtn.addEventListener('click', () => {
  elements.detailPane.classList.remove('active');
  selectedSnippet = null;
});
elements.insertBtn.addEventListener('click', handleInsertClick);
elements.copyBtn.addEventListener('click', handleCopyClick);
elements.editBtn.addEventListener('click', handleEditClick);
elements.deleteBtn.addEventListener('click', handleDeleteClick);
elements.formSaveBtn.addEventListener('click', handleFormSave);
elements.formCancelBtn.addEventListener('click', handleFormCancel);
elements.addBtn.addEventListener('click', () => showAddForm());

elements.tagButtons.forEach(btn => {
  btn.addEventListener('click', handleTagFilter);
});

// Message from extension
window.addEventListener('message', event => {
  const message = event.data;
  if (message.command === 'snippets') {
    allSnippets = message.data;
    renderList(allSnippets);
  } else if (message.command === 'openAdd') {
    showAddForm();
  }
});

// Load initial data
vscode.postMessage({ command: 'getAll' });

function renderList(snippets) {
  const filteredSnippets = currentTag === 'all' 
    ? snippets 
    : snippets.filter(s => s.tags.toLowerCase().includes(currentTag.toLowerCase()));

  if (filteredSnippets.length === 0) {
    elements.listPane.innerHTML = '<div class="empty-state">No snippets found</div>';
    return;
  }

  elements.listPane.innerHTML = filteredSnippets.map(snippet => `
    <div class="snippet-item" data-id="${snippet.id}" onclick="selectSnippet(${snippet.id})">
      <div class="snippet-title">${escapeHtml(snippet.title)}</div>
      <div class="snippet-meta">
        ${snippet.language ? `<span class="snippet-badge">${escapeHtml(snippet.language)}</span>` : ''}
        <span class="snippet-time">${getRelativeTime(snippet.created_at)}</span>
      </div>
    </div>
  `).join('');
}

function selectSnippet(id) {
  selectedSnippet = allSnippets.find(s => s.id === id);
  
  if (!selectedSnippet) return;

  // Update active state
  document.querySelectorAll('.snippet-item').forEach(item => {
    item.classList.remove('selected');
  });
  document.querySelector(`[data-id="${id}"]`)?.classList.add('selected');

  // Show detail pane
  elements.detailPane.classList.add('active');
  elements.formPane.classList.remove('active');

  // Populate detail view
  elements.detailTitle.textContent = selectedSnippet.title;
  
  const tags = selectedSnippet.tags.split(',').filter(t => t.trim());
  elements.detailMeta.innerHTML = tags.map(tag => 
    `<span class="snippet-badge">${escapeHtml(tag.trim())}</span>`
  ).join('');
  
  elements.detailNote.textContent = selectedSnippet.note || '';
  elements.detailCode.textContent = selectedSnippet.code;
}

function handleSearch(e) {
  const query = e.target.value.trim();
  if (query) {
    vscode.postMessage({ command: 'search', query });
  } else {
    vscode.postMessage({ command: 'getAll' });
  }
}

function handleTagFilter(e) {
  const tag = e.target.dataset.tag;
  currentTag = tag;

  elements.tagButtons.forEach(btn => {
    btn.classList.remove('active');
  });
  e.target.classList.add('active');

  renderList(allSnippets);
}

function handleInsertClick() {
  if (selectedSnippet) {
    vscode.postMessage({ command: 'insert', code: selectedSnippet.code });
  }
}

function handleCopyClick() {
  if (selectedSnippet) {
    navigator.clipboard.writeText(selectedSnippet.code);
    // Show feedback (optional)
    const originalText = elements.copyBtn.textContent;
    elements.copyBtn.textContent = 'Copied!';
    setTimeout(() => {
      elements.copyBtn.textContent = originalText;
    }, 2000);
  }
}

function handleEditClick() {
  if (selectedSnippet) {
    showEditForm(selectedSnippet);
  }
}

function handleDeleteClick() {
  if (selectedSnippet && confirm(`Delete "${selectedSnippet.title}"?`)) {
    vscode.postMessage({ command: 'delete', id: selectedSnippet.id });
    selectedSnippet = null;
    elements.detailPane.classList.remove('active');
  }
}

function showAddForm() {
  isEditMode = false;
  editingSnippetId = null;
  elements.formTitleHeader.textContent = 'New Snippet';
  clearFormInputs();
  elements.formPane.classList.add('active');
  elements.detailPane.classList.remove('active');
}

function showEditForm(snippet) {
  isEditMode = true;
  editingSnippetId = snippet.id;
  elements.formTitleHeader.textContent = 'Edit Snippet';
  
  elements.formTitleInput.value = snippet.title;
  elements.formLanguage.value = snippet.language;
  elements.formTags.value = snippet.tags;
  elements.formNote.value = snippet.note;
  elements.formCode.value = snippet.code;

  elements.formPane.classList.add('active');
  elements.detailPane.classList.remove('active');
}

function handleFormSave() {
  const title = elements.formTitleInput.value.trim();
  const code = elements.formCode.value.trim();
  const language = elements.formLanguage.value.trim();
  const tags = elements.formTags.value.trim();
  const note = elements.formNote.value.trim();

  if (!title || !code) {
    alert('Title and Code are required');
    return;
  }

  if (isEditMode && editingSnippetId) {
    vscode.postMessage({
      command: 'update',
      id: editingSnippetId,
      title,
      code,
      language,
      tags,
      note
    });
  } else {
    vscode.postMessage({
      command: 'add',
      title,
      code,
      language,
      tags,
      note
    });
  }

  handleFormCancel();
}

function handleFormCancel() {
  clearFormInputs();
  elements.formPane.classList.remove('active');
  if (selectedSnippet) {
    elements.detailPane.classList.add('active');
  }
}

function clearFormInputs() {
  elements.formTitleInput.value = '';
  elements.formLanguage.value = '';
  elements.formTags.value = '';
  elements.formNote.value = '';
  elements.formCode.value = '';
}

function getRelativeTime(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}

function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, m => map[m]);
}

// Make selectSnippet available globally
window.selectSnippet = selectSnippet;
window.showAddForm = showAddForm;

// Add keyboard shortcut for new snippet (Ctrl+Alt+N)
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.altKey && e.key === 'n') {
    e.preventDefault();
    showAddForm();
  }
});
