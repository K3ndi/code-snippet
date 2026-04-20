## SnipVault VS Code Extension - Development Guidelines

This is a VS Code sidebar extension for managing code snippets locally using SQLite.

### Project Type

VS Code Extension (TypeScript)

### Technology Stack

- **Language**: TypeScript
- **UI**: WebviewViewProvider (VS Code Sidebar)
- **Database**: sql.js (Pure JavaScript SQLite)
- **Build**: TypeScript compiler

### Build & Run Instructions

- **Build**: `npm run compile`
- **Watch**: `npm run watch`
- **Debug**: Press `F5` in VS Code to launch Extension Development Host

### Key Files

- `src/extension.ts` - Extension entry point
- `src/SnipVaultProvider.ts` - Sidebar UI provider
- `src/db.ts` - Database management
- `media/panel.js` - Webview UI logic
- `media/sql-wasm.wasm` - SQL.js WebAssembly module

### Important Notes

- The sql-wasm.wasm file must be included in the packaged extension
- All database operations are local - no backend or login required
- The extension stores data in VS Code's globalStorageUri path
- TypeScript strict mode is enabled

### Data Storage Location

Database file is stored at: `${context.globalStorageUri}/snipvault.db`

### Database Schema

```sql
CREATE TABLE snippets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  code TEXT NOT NULL,
  language TEXT DEFAULT '',
  tags TEXT DEFAULT '',
  note TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
)
```
