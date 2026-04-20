import * as vscode from "vscode";
import { SnipDB } from "./db";

interface SnippetMessage {
  title: string;
  code: string;
  language: string;
  tags: string;
  note: string;
}

interface UpdateMessage extends SnippetMessage {
  id: number;
}

type WebviewMessage =
  | { command: "getAll" }
  | { command: "search"; query: string }
  | { command: "add" } & SnippetMessage
  | { command: "update" } & UpdateMessage
  | { command: "delete"; id: number }
  | { command: "insert"; code: string }
  | { command: "toggleFavorite"; id: number };

export class CodeSnippetProvider implements vscode.WebviewViewProvider {
  private view?: vscode.WebviewView;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly db: SnipDB,
  ) {}

  /* ── Lifecycle ────────────────────────────────────────── */

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = { enableScripts: true };
    webviewView.webview.html = this.buildHtml();

    webviewView.webview.onDidReceiveMessage((msg: WebviewMessage) =>
      this.handleMessage(webviewView.webview, msg),
    );

    this.refresh();
  }

  refresh(): void {
    this.postSnippets(this.view?.webview);
  }

  openAddForm(): void {
    if (!this.view) return;
    this.view.show?.(true);
    const lang = this.getActiveEditorLanguage();
    this.view.webview.postMessage({ command: "openAdd", language: lang });
  }

  openAddFormWithCode(code: string, languageId: string): void {
    if (!this.view) return;
    this.view.show?.(true);
    const language = this.mapLanguageId(languageId);
    this.view.webview.postMessage({ command: "openAddWithCode", code, language });
  }

  private getActiveEditorLanguage(): string {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return "";
    return this.mapLanguageId(editor.document.languageId);
  }

  private mapLanguageId(langId: string): string {
    const map: Record<string, string> = {
      javascript: "JavaScript", typescript: "TypeScript", python: "Python",
      rust: "Rust", go: "Go", java: "Java", csharp: "C#", cpp: "C++",
      c: "C", ruby: "Ruby", php: "PHP", swift: "Swift", kotlin: "Kotlin",
      dart: "Dart", html: "HTML", css: "CSS", scss: "SCSS", sql: "SQL",
      shellscript: "Shell", powershell: "PowerShell", lua: "Lua",
      perl: "Perl", r: "R", scala: "Scala", haskell: "Haskell",
      clojure: "Clojure", elixir: "Elixir", fsharp: "F#",
      "objective-c": "Objective-C", json: "JSON", xml: "XML", yaml: "YAML",
      toml: "TOML", markdown: "Markdown", graphql: "GraphQL",
      dockerfile: "Docker", vue: "Vue", svelte: "Svelte",
      typescriptreact: "React", javascriptreact: "React",
      zig: "Zig", nim: "Nim", ocaml: "OCaml", matlab: "MATLAB",
      terraform: "Terraform", solidity: "Solidity",
    };
    return map[langId] || "";
  }

  /* ── Message router ──────────────────────────────────── */

  private async handleMessage(
    webview: vscode.Webview,
    msg: WebviewMessage,
  ): Promise<void> {
    try {
      switch (msg.command) {
        case "getAll":
          this.postSnippets(webview);
          break;

        case "search":
          webview.postMessage({
            command: "snippets",
            data: msg.query ? this.db.search(msg.query) : this.db.getAll(),
          });
          break;

        case "add":
          this.db.addSnippet(msg.title, msg.code, msg.language, msg.tags, msg.note);
          this.postSnippets(webview);
          break;

        case "update":
          this.db.updateSnippet(msg.id, msg.title, msg.code, msg.language, msg.tags, msg.note);
          this.postSnippets(webview);
          break;

        case "delete":
          this.db.deleteSnippet(msg.id);
          this.postSnippets(webview);
          break;

        case "insert":
          await this.insertAtCursor(msg.code);
          break;

        case "toggleFavorite":
          this.db.toggleFavorite(msg.id);
          this.postSnippets(webview);
          break;
      }
    } catch (err) {
      const text = err instanceof Error ? err.message : "Unknown error";
      vscode.window.showErrorMessage(`CodeSnippet: ${text}`);
    }
  }

  private postSnippets(webview?: vscode.Webview): void {
    webview?.postMessage({ command: "snippets", data: this.db.getAll() });
  }

  private async insertAtCursor(code: string): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showErrorMessage("No active editor");
      return;
    }
    await editor.edit((b) => b.insert(editor.selection.active, code));
  }

  /* ── HTML ─────────────────────────────────────────────── */

  private buildHtml(): string {
    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CodeSnippet</title>
  ${this.buildStyles()}
</head>
<body>
  <div class="container">
    ${this.buildToolbar()}
    ${this.buildTagFilters()}
    <div class="snippet-count" id="snippetCount"></div>
    <div class="views">
      ${this.buildListView()}
      ${this.buildDetailView()}
      ${this.buildFormView()}
    </div>
  </div>
  ${this.buildScript()}
</body>
</html>`;
  }

  /* ── Styles ───────────────────────────────────────────── */

  private buildStyles(): string {
    return /* html */ `<style>
    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      background: var(--vscode-sideBar-background);
      color: var(--vscode-foreground);
      font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif);
      font-size: var(--vscode-font-size, 13px);
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    ::-webkit-scrollbar { width: 6px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: var(--vscode-scrollbarSlider-background); border-radius: 3px; }
    ::-webkit-scrollbar-thumb:hover { background: var(--vscode-scrollbarSlider-hoverBackground); }

    .container { display: flex; flex-direction: column; height: 100vh; }

    /* ── Toolbar ── */
    .toolbar {
      padding: 8px 12px;
      background: var(--vscode-sideBar-background);
      border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border, var(--vscode-panel-border));
    }
    .toolbar-row { display: flex; gap: 6px; align-items: center; }

    .search-input {
      flex: 1; padding: 5px 8px;
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, transparent);
      border-radius: 4px;
      color: var(--vscode-input-foreground);
      font-family: inherit; font-size: 12px;
      transition: border-color 0.15s;
    }
    .search-input:focus {
      outline: none;
      border-color: var(--vscode-focusBorder);
    }
    .search-input::placeholder { color: var(--vscode-input-placeholderForeground); }

    /* ── Tags ── */
    .tag-filters {
      padding: 6px 12px;
      background: var(--vscode-sideBar-background);
      border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border, var(--vscode-panel-border));
      display: flex; flex-wrap: wrap; gap: 4px;
    }
    .tag-btn {
      padding: 2px 8px;
      background: transparent;
      border: 1px solid var(--vscode-button-secondaryBackground, var(--vscode-input-border, #555));
      border-radius: 10px;
      color: var(--vscode-descriptionForeground);
      cursor: pointer;
      font-family: inherit; font-size: 11px; font-weight: 400;
      transition: all 0.15s;
    }
    .tag-btn:hover {
      color: var(--vscode-foreground);
      background: var(--vscode-list-hoverBackground);
    }
    .tag-btn.active {
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
      border-color: var(--vscode-badge-background);
      font-weight: 500;
    }

    /* ── Views ── */
    .views { flex: 1; position: relative; overflow: hidden; }
    .view {
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      overflow-y: auto; display: none; flex-direction: column;
      background: var(--vscode-sideBar-background);
    }
    .view.active { display: flex; }

    /* ── List ── */
    .empty-state {
      padding: 40px 20px; text-align: center;
      color: var(--vscode-descriptionForeground); font-size: 12px;
    }
    .empty-icon {
      width: 48px; height: 48px; margin: 0 auto 12px;
      opacity: 0.4;
    }
    .empty-icon svg { width: 100%; height: 100%; }
    .empty-hint {
      color: var(--vscode-textLink-foreground); font-size: 11px; margin-top: 8px;
      cursor: pointer;
    }
    .empty-hint:hover { text-decoration: underline; }

    .snippet-item {
      padding: 8px 12px;
      cursor: pointer; transition: background 0.1s;
      border-left: 2px solid transparent;
    }
    .snippet-item:hover {
      background: var(--vscode-list-hoverBackground);
      border-left-color: var(--vscode-focusBorder);
    }

    .snippet-item .s-title {
      font-weight: 500; color: var(--vscode-foreground);
      margin-bottom: 3px; font-size: 12px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .snippet-item .s-meta { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    .snippet-item .s-preview {
      font-family: var(--vscode-editor-font-family, 'Cascadia Code', 'Fira Code', monospace);
      font-size: 11px; color: var(--vscode-descriptionForeground);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      margin-top: 4px; opacity: 0.7;
    }

    .badge {
      display: inline-flex; align-items: center;
      padding: 1px 6px; border-radius: 3px;
      font-size: 10px; font-weight: 500;
    }
    .badge-lang {
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
    }
    .badge-tag {
      background: var(--vscode-textCodeBlock-background, rgba(128,128,128,0.15));
      color: var(--vscode-descriptionForeground);
    }
    .time-stamp { font-size: 10px; color: var(--vscode-descriptionForeground); }

    /* ── Favorite ── */
    .fav-btn {
      background: none; border: none; cursor: pointer; padding: 2px;
      color: var(--vscode-descriptionForeground); font-size: 14px;
      line-height: 1; opacity: 0.5; transition: opacity 0.15s, color 0.15s;
    }
    .fav-btn:hover { opacity: 1; }
    .fav-btn.is-fav { color: #f5c542; opacity: 1; }
    .snippet-item .s-title-row {
      display: flex; align-items: center; justify-content: space-between; gap: 4px;
    }

    /* ── Detail ── */
    .detail-header {
      padding: 12px;
      background: var(--vscode-sideBarSectionHeader-background, var(--vscode-sideBar-background));
      border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border, var(--vscode-panel-border));
    }
    .detail-title {
      font-size: 14px; font-weight: 600; color: var(--vscode-foreground);
      margin: 8px 0 6px;
    }
    .detail-note {
      font-size: 12px; color: var(--vscode-descriptionForeground);
      margin-top: 4px;
    }
    .detail-body { flex: 1; padding: 12px; overflow-y: auto; }

    /* Code block */
    .code-block {
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border, var(--vscode-input-border, #333));
      border-radius: 6px; overflow: hidden;
    }
    .code-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 6px 12px;
      background: var(--vscode-editorGroupHeader-tabsBackground, var(--vscode-editor-background));
      border-bottom: 1px solid var(--vscode-panel-border, var(--vscode-input-border, #333));
      font-size: 11px; color: var(--vscode-descriptionForeground);
    }
    .code-lang {
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 10px; font-weight: 500;
      color: var(--vscode-badge-foreground);
      background: var(--vscode-badge-background);
      padding: 1px 6px; border-radius: 3px;
    }
    .code-body { padding: 10px 12px; overflow-x: auto; }
    .code-body pre {
      font-family: var(--vscode-editor-font-family, 'Cascadia Code', 'Fira Code', monospace);
      font-size: var(--vscode-editor-font-size, 12px);
      line-height: 1.6; color: var(--vscode-editor-foreground);
      white-space: pre-wrap; word-wrap: break-word; margin: 0;
    }
    .line-num {
      display: inline-block; width: 28px; text-align: right;
      margin-right: 12px; color: var(--vscode-editorLineNumber-foreground, var(--vscode-descriptionForeground));
      user-select: none;
    }

    /* ── Buttons ── */
    .actions {
      display: flex; gap: 6px; padding: 10px 12px; flex-wrap: wrap;
      background: var(--vscode-sideBar-background);
      border-top: 1px solid var(--vscode-sideBarSectionHeader-border, var(--vscode-panel-border));
    }
    .btn {
      padding: 5px 12px; border: none; border-radius: 4px;
      cursor: pointer; font-family: inherit;
      font-size: 12px; font-weight: 400;
      transition: opacity 0.15s;
    }
    .btn:hover { opacity: 0.85; }
    .btn-primary {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    .btn-secondary {
      background: var(--vscode-button-secondaryBackground, var(--vscode-input-background));
      color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
    }
    .btn-danger {
      background: transparent;
      color: var(--vscode-errorForeground, #f44);
      border: 1px solid var(--vscode-errorForeground, #f44);
    }
    .btn-danger:hover { background: rgba(255,68,68,0.1); }
    .btn-sm { padding: 3px 8px; font-size: 11px; }
    .btn-icon {
      background: transparent; border: none; padding: 4px;
      color: var(--vscode-descriptionForeground);
      cursor: pointer; display: inline-flex; align-items: center;
      border-radius: 4px;
    }
    .btn-icon:hover {
      background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,0.2));
      color: var(--vscode-foreground);
    }
    .btn-icon svg { width: 16px; height: 16px; }

    /* ── Form ── */
    .form-body { flex: 1; padding: 12px; overflow-y: auto; }
    .form-group { margin-bottom: 12px; }
    .form-label {
      display: block; margin-bottom: 4px;
      font-size: 11px; font-weight: 500; color: var(--vscode-foreground);
    }
    .form-label .req { color: var(--vscode-errorForeground, #f44); }
    .form-input, .form-textarea {
      width: 100%; padding: 5px 8px;
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, transparent);
      border-radius: 4px;
      color: var(--vscode-input-foreground);
      font-family: inherit; font-size: 12px;
      transition: border-color 0.15s;
    }
    .form-input:focus, .form-textarea:focus {
      outline: none;
      border-color: var(--vscode-focusBorder);
    }
    .form-textarea {
      min-height: 140px; resize: vertical; line-height: 1.5;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: var(--vscode-editor-font-size, 12px);
    }

    /* ── Language dropdown ── */
    .lang-dropdown { position: relative; }
    .lang-list {
      display: none; position: absolute; top: 100%; left: 0; right: 0;
      max-height: 160px; overflow-y: auto;
      background: var(--vscode-dropdown-background, var(--vscode-input-background));
      border: 1px solid var(--vscode-dropdown-border, var(--vscode-input-border, #555));
      border-top: none;
      border-radius: 0 0 4px 4px; z-index: 10;
    }
    .lang-list.open { display: block; }
    .lang-option {
      padding: 4px 8px; cursor: pointer; font-size: 12px;
      color: var(--vscode-dropdown-foreground, var(--vscode-foreground));
      transition: background 0.1s;
    }
    .lang-option:hover, .lang-option.highlighted {
      background: var(--vscode-list-activeSelectionBackground);
      color: var(--vscode-list-activeSelectionForeground);
    }

    /* ── Misc ── */
    .snippet-count {
      padding: 4px 12px; font-size: 11px;
      color: var(--vscode-descriptionForeground);
      border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border, var(--vscode-panel-border));
    }
    .snippet-count span { font-weight: 600; }
    .separator { height: 1px; background: var(--vscode-sideBarSectionHeader-border, var(--vscode-panel-border)); }
  </style>`;
  }

  /* ── HTML partials ────────────────────────────────────── */

  private buildToolbar(): string {
    return /* html */ `
    <div class="toolbar">
      <div class="toolbar-row">
        <input type="text" id="searchInput" class="search-input" placeholder="Search snippets..." />
        <button class="btn btn-primary btn-sm" id="addBtn">+ New</button>
      </div>
    </div>`;
  }

  private buildTagFilters(): string {
    const tags = ["all", "JS", "TS", "Rust", "SQL", "RN", "Other"];
    const buttons = tags
      .map(
        (t) =>
          `<button class="tag-btn${t === "all" ? " active" : ""}" data-tag="${t}">${t.toLowerCase()}</button>`,
      )
      .join("\n        ");

    return /* html */ `
    <div class="tag-filters" id="tagFilters">
      ${buttons}
    </div>`;
  }

  private buildListView(): string {
    return /* html */ `
    <div class="view active" id="listView">
      <div class="empty-state" id="emptyState">
        <div class="empty-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="8" y1="13" x2="16" y2="13"/>
            <line x1="8" y1="17" x2="12" y2="17"/>
          </svg>
        </div>
        No snippets yet
        <div class="empty-hint" id="emptyHint">Create your first snippet</div>
      </div>
      <div id="listItems"></div>
    </div>`;
  }

  private buildDetailView(): string {
    return /* html */ `
    <div class="view" id="detailView">
      <div class="detail-header">
        <button class="btn btn-icon" id="detailBackBtn" title="Back">
          <svg viewBox="0 0 16 16" fill="currentColor"><path d="M11 2L5 8l6 6V2z"/></svg>
        </button>
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div class="detail-title" id="detailTitle"></div>
          <button class="fav-btn" id="detailFavBtn" title="Toggle favorite">&#9734;</button>
        </div>
        <div class="s-meta" id="detailMeta" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;"></div>
        <div class="detail-note" id="detailNote"></div>
      </div>
      <div class="detail-body">
        <div class="code-block">
          <div class="code-header">
            <span style="font-size:11px;">Code</span>
            <span class="code-lang" id="detailLang"></span>
          </div>
          <div class="code-body"><pre id="detailCode"></pre></div>
        </div>
      </div>
      <div class="actions">
        <button class="btn btn-primary" id="insertBtn">Insert</button>
        <button class="btn btn-secondary" id="copyBtn">Copy</button>
        <button class="btn btn-secondary" id="editBtn">Edit</button>
        <button class="btn btn-danger" id="deleteBtn">Delete</button>
      </div>
    </div>`;
  }

  private buildFormView(): string {
    return /* html */ `
    <div class="view" id="formView">
      <div class="detail-header">
        <button class="btn btn-icon" id="formBackBtn" title="Back">
          <svg viewBox="0 0 16 16" fill="currentColor"><path d="M11 2L5 8l6 6V2z"/></svg>
        </button>
        <div class="detail-title" id="formHeader">New Snippet</div>
      </div>
      <div class="form-body">
        <div class="form-group">
          <label class="form-label">Title <span class="req">*</span></label>
          <input type="text" id="formTitle" class="form-input" placeholder="Snippet name" />
        </div>
        <div class="form-group">
          <label class="form-label">Language</label>
          <div class="lang-dropdown">
            <input type="text" id="formLanguage" class="form-input" placeholder="Select language" autocomplete="off" />
            <div class="lang-list" id="langList"></div>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Tags</label>
          <input type="text" id="formTags" class="form-input" placeholder="Comma separated" />
        </div>
        <div class="form-group">
          <label class="form-label">Note</label>
          <input type="text" id="formNote" class="form-input" placeholder="Description" />
        </div>
        <div class="form-group">
          <label class="form-label">Code <span class="req">*</span></label>
          <textarea id="formCode" class="form-textarea" placeholder="Paste code here..."></textarea>
        </div>
      </div>
      <div class="actions">
        <button class="btn btn-primary" id="formSaveBtn" style="flex:1;">Save</button>
        <button class="btn btn-secondary" id="formCancelBtn" style="flex:1;">Cancel</button>
      </div>
    </div>`;
  }

  /* ── Client-side JavaScript ──────────────────────────── */

  private buildScript(): string {
    return /* html */ `<script>
  (function () {
    var vscode = acquireVsCodeApi();

    /* ── State ── */
    var allSnippets = [];
    var selectedSnippet = null;
    var currentTag = "all";
    var isEditMode = false;
    var editingId = null;

    /* ── DOM refs ── */
    var listView   = document.getElementById("listView");
    var detailView = document.getElementById("detailView");
    var formView   = document.getElementById("formView");

    /* ── Navigation ── */
    function showView(view) {
      listView.classList.remove("active");
      detailView.classList.remove("active");
      formView.classList.remove("active");
      view.classList.add("active");
    }

    /* ── Helpers ── */
    function esc(text) {
      if (!text) return "";
      var el = document.createElement("div");
      el.textContent = text;
      return el.innerHTML;
    }

    function relTime(dateStr) {
      if (!dateStr) return "";
      var sec = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
      if (sec < 60) return "just now";
      var min = Math.floor(sec / 60);  if (min < 60) return min + "m ago";
      var hr  = Math.floor(min / 60);  if (hr  < 24) return hr  + "h ago";
      var day = Math.floor(hr  / 24);  if (day < 30) return day + "d ago";
      var mo  = Math.floor(day / 30);  if (mo  < 12) return mo  + "mo ago";
      return Math.floor(mo / 12) + "y ago";
    }

    /* ── List rendering ── */
    function renderList() {
      var filtered = currentTag === "all"
        ? allSnippets
        : allSnippets.filter(function (s) {
            return s.tags && s.tags.toLowerCase().includes(currentTag.toLowerCase());
          });

      var emptyEl = document.getElementById("emptyState");
      var listEl  = document.getElementById("listItems");
      var countEl = document.getElementById("snippetCount");

      if (filtered.length === 0) {
        emptyEl.style.display = "block";
        listEl.innerHTML  = "";
        countEl.innerHTML = "";
        return;
      }

      emptyEl.style.display = "none";
      countEl.innerHTML =
        "<span>" + filtered.length + "</span> snippet" +
        (filtered.length !== 1 ? "s" : "");

      listEl.innerHTML = filtered
        .map(function (s) {
          var preview = (s.code || "").split("\\n")[0].substring(0, 60);
          var starCls = s.favorite ? "fav-btn is-fav" : "fav-btn";
          var starChar = s.favorite ? "&#9733;" : "&#9734;";
          return (
            '<div class="snippet-item" data-id="' + s.id + '">' +
              '<div class="s-title-row">' +
                '<div class="s-title">' + esc(s.title) + "</div>" +
                '<button class="' + starCls + '" data-fav-id="' + s.id + '" title="Toggle favorite">' + starChar + "</button>" +
              "</div>" +
              '<div class="s-meta">' +
                (s.language
                  ? '<span class="badge badge-lang">' + esc(s.language) + "</span>"
                  : "") +
                '<span class="time-stamp">' + relTime(s.created_at) + "</span>" +
              "</div>" +
              (preview ? '<div class="s-preview">' + esc(preview) + "</div>" : "") +
            "</div>"
          );
        })
        .join("");

      listEl.querySelectorAll(".snippet-item").forEach(function (el) {
        el.addEventListener("click", function (e) {
          if (e.target.closest(".fav-btn")) return;
          selectedSnippet = allSnippets.find(function (s) {
            return s.id === Number(el.dataset.id);
          });
          if (selectedSnippet) showDetail();
        });
      });

      listEl.querySelectorAll(".fav-btn").forEach(function (btn) {
        btn.addEventListener("click", function (e) {
          e.stopPropagation();
          vscode.postMessage({ command: "toggleFavorite", id: Number(btn.dataset.favId) });
        });
      });
    }

    /* ── Detail view ── */
    function showDetail() {
      if (!selectedSnippet) return;

      document.getElementById("detailTitle").textContent = selectedSnippet.title;
      document.getElementById("detailNote").textContent  = selectedSnippet.note || "";
      document.getElementById("detailLang").textContent   = selectedSnippet.language || "txt";

      var favBtn = document.getElementById("detailFavBtn");
      favBtn.innerHTML = selectedSnippet.favorite ? "&#9733;" : "&#9734;";
      favBtn.classList.toggle("is-fav", !!selectedSnippet.favorite);

      var lines = selectedSnippet.code.split("\\n");
      document.getElementById("detailCode").innerHTML = lines
        .map(function (line, i) {
          return '<span class="line-num">' + (i + 1) + "</span>" + esc(line);
        })
        .join("\\n");

      var tags = (selectedSnippet.tags || "").split(",").filter(function (t) { return t.trim(); });
      document.getElementById("detailMeta").innerHTML =
        (selectedSnippet.language
          ? '<span class="badge badge-lang">' + esc(selectedSnippet.language) + "</span>"
          : "") +
        tags
          .map(function (t) {
            return '<span class="badge badge-tag">' + esc(t.trim()) + "</span>";
          })
          .join("");

      showView(detailView);
    }

    /* ── Detail actions ── */
    document.getElementById("detailBackBtn").addEventListener("click", function () {
      showView(listView);
    });

    document.getElementById("detailFavBtn").addEventListener("click", function () {
      if (selectedSnippet) {
        vscode.postMessage({ command: "toggleFavorite", id: selectedSnippet.id });
        selectedSnippet.favorite = selectedSnippet.favorite ? 0 : 1;
        var favBtn = document.getElementById("detailFavBtn");
        favBtn.innerHTML = selectedSnippet.favorite ? "&#9733;" : "&#9734;";
        favBtn.classList.toggle("is-fav", !!selectedSnippet.favorite);
      }
    });

    document.getElementById("insertBtn").addEventListener("click", function () {
      if (selectedSnippet) {
        vscode.postMessage({ command: "insert", code: selectedSnippet.code });
      }
    });

    document.getElementById("copyBtn").addEventListener("click", function () {
      if (!selectedSnippet) return;
      navigator.clipboard.writeText(selectedSnippet.code).catch(function () {});
      var btn = document.getElementById("copyBtn");
      btn.textContent = "Copied!";
      setTimeout(function () { btn.textContent = "Copy"; }, 1500);
    });

    document.getElementById("editBtn").addEventListener("click", function () {
      if (!selectedSnippet) return;
      isEditMode = true;
      editingId = selectedSnippet.id;
      document.getElementById("formHeader").textContent   = "Edit Snippet";
      document.getElementById("formTitle").value           = selectedSnippet.title;
      document.getElementById("formLanguage").value        = selectedSnippet.language || "";
      document.getElementById("formTags").value            = selectedSnippet.tags || "";
      document.getElementById("formNote").value            = selectedSnippet.note || "";
      document.getElementById("formCode").value            = selectedSnippet.code;
      showView(formView);
    });

    /* Delete with inline confirmation (confirm() is blocked in webviews) */
    var deleteBtn = document.getElementById("deleteBtn");
    var pendingDelete = false;

    deleteBtn.addEventListener("click", function () {
      if (!selectedSnippet) return;

      if (!pendingDelete) {
        pendingDelete = true;
        deleteBtn.textContent = "Confirm?";
        deleteBtn.style.background = "#ff6b6b25";
        setTimeout(function () {
          if (pendingDelete) {
            pendingDelete = false;
            deleteBtn.textContent = "Delete";
            deleteBtn.style.background = "";
          }
        }, 3000);
        return;
      }

      vscode.postMessage({ command: "delete", id: selectedSnippet.id });
      pendingDelete = false;
      deleteBtn.textContent = "Delete";
      deleteBtn.style.background = "";
      selectedSnippet = null;
      showView(listView);
    });

    /* ── Form ── */
    document.getElementById("addBtn").addEventListener("click", function () {
      isEditMode = false;
      editingId = null;
      document.getElementById("formHeader").textContent = "New Snippet";
      clearForm();
      showView(formView);
    });

    document.getElementById("formBackBtn").addEventListener("click", navigateBack);
    document.getElementById("formCancelBtn").addEventListener("click", navigateBack);

    function navigateBack() {
      showView(selectedSnippet ? detailView : listView);
    }

    document.getElementById("formSaveBtn").addEventListener("click", function () {
      var title    = document.getElementById("formTitle").value.trim();
      var code     = document.getElementById("formCode").value.trim();
      var language = document.getElementById("formLanguage").value.trim();
      var tags     = document.getElementById("formTags").value.trim();
      var note     = document.getElementById("formNote").value.trim();

      if (!title || !code) return;

      var msg = { title: title, code: code, language: language, tags: tags, note: note };

      if (isEditMode && editingId) {
        vscode.postMessage(Object.assign({ command: "update", id: editingId }, msg));
      } else {
        vscode.postMessage(Object.assign({ command: "add" }, msg));
      }

      clearForm();
      showView(listView);
    });

    function clearForm() {
      ["formTitle", "formLanguage", "formTags", "formNote", "formCode"].forEach(function (id) {
        document.getElementById(id).value = "";
      });
    }

    /* ── Search ── */
    document.getElementById("searchInput").addEventListener("input", function (e) {
      var q = e.target.value.trim();
      vscode.postMessage(q ? { command: "search", query: q } : { command: "getAll" });
    });

    /* ── Tag filter ── */
    document.querySelectorAll(".tag-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        currentTag = btn.dataset.tag;
        document.querySelectorAll(".tag-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        renderList();
      });
    });

    /* ── Extension messages ── */
    window.addEventListener("message", function (event) {
      var msg = event.data;
      if (msg.command === "snippets") {
        allSnippets = msg.data || [];
        renderList();
      } else if (msg.command === "openAdd") {
        isEditMode = false;
        editingId = null;
        document.getElementById("formHeader").textContent = "New Snippet";
        clearForm();
        if (msg.language) {
          document.getElementById("formLanguage").value = msg.language;
        }
        showView(formView);
      } else if (msg.command === "openAddWithCode") {
        isEditMode = false;
        editingId = null;
        document.getElementById("formHeader").textContent = "New Snippet";
        clearForm();
        document.getElementById("formCode").value = msg.code || "";
        if (msg.language) {
          document.getElementById("formLanguage").value = msg.language;
        }
        showView(formView);
      }
    });

    /* ── Language dropdown ── */
    var LANGUAGES = [
      "Assembly", "Angular", "Bash", "C", "C#", "C++", "CSS", "Clojure",
      "Dart", "Docker", "Elixir", "F#", "Go", "GraphQL", "HTML", "Haskell",
      "JSON", "Java", "JavaScript", "Kotlin", "Lua", "MATLAB", "Markdown",
      "Nim", "OCaml", "Objective-C", "PHP", "Perl", "PowerShell", "Python",
      "R", "React", "React Native", "Ruby", "Rust", "SCSS", "SQL", "Scala",
      "Shell", "Solidity", "Svelte", "Swift", "TOML", "Terraform",
      "TypeScript", "Vue", "XML", "YAML", "Zig"
    ];

    var langInput = document.getElementById("formLanguage");
    var langList  = document.getElementById("langList");
    var hlIdx     = -1;

    function renderLangOptions(filter) {
      var matches = filter
        ? LANGUAGES.filter(function (l) { return l.toLowerCase().includes(filter.toLowerCase()); })
        : LANGUAGES;

      hlIdx = -1;

      if (matches.length === 0) {
        langList.classList.remove("open");
        return;
      }

      langList.innerHTML = matches
        .map(function (l) {
          return '<div class="lang-option" data-lang="' + esc(l) + '">' + esc(l) + "</div>";
        })
        .join("");
      langList.classList.add("open");

      langList.querySelectorAll(".lang-option").forEach(function (opt) {
        opt.addEventListener("mousedown", function (e) {
          e.preventDefault();
          langInput.value = opt.dataset.lang;
          langList.classList.remove("open");
        });
      });
    }

    langInput.addEventListener("focus", function () { renderLangOptions(langInput.value); });
    langInput.addEventListener("input", function () { renderLangOptions(langInput.value); });
    langInput.addEventListener("blur",  function () {
      setTimeout(function () { langList.classList.remove("open"); }, 150);
    });

    langInput.addEventListener("keydown", function (e) {
      var opts = langList.querySelectorAll(".lang-option");
      if (!opts.length) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        hlIdx = Math.min(hlIdx + 1, opts.length - 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        hlIdx = Math.max(hlIdx - 1, 0);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (hlIdx >= 0 && hlIdx < opts.length) langInput.value = opts[hlIdx].dataset.lang;
        langList.classList.remove("open");
        return;
      } else if (e.key === "Escape") {
        langList.classList.remove("open");
        return;
      } else {
        return;
      }

      opts.forEach(function (o, i) { o.classList.toggle("highlighted", i === hlIdx); });
      opts[hlIdx].scrollIntoView({ block: "nearest" });
    });

    /* ── Empty state hint click ── */
    var emptyHintEl = document.getElementById("emptyHint");
    if (emptyHintEl) {
      emptyHintEl.addEventListener("click", function () {
        isEditMode = false;
        editingId = null;
        document.getElementById("formHeader").textContent = "New Snippet";
        clearForm();
        showView(formView);
      });
    }

    /* ── Boot ── */
    vscode.postMessage({ command: "getAll" });
  })();
</script>`;
  }
}
