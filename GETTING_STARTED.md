# Getting Started with SnipVault

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Compile TypeScript

```bash
npm run compile
```

### 3. Launch in Debug Mode

Press **F5** in VS Code to start the Extension Development Host. This will open a new VS Code window with SnipVault loaded.

## Project Initialization

The project is already set up and ready to use:

- ✅ `package.json` - Configured with dependencies and scripts
- ✅ `tsconfig.json` - TypeScript compilation settings
- ✅ `src/extension.ts` - Main extension entry point
- ✅ `src/SnipVaultProvider.ts` - Sidebar UI provider
- ✅ `src/db.ts` - SQLite database layer
- ✅ `media/panel.js` - Webview UI logic
- ✅ `media/sql-wasm.wasm` - SQL.js WebAssembly binary

## Development Workflow

### Watch Mode

For automatic recompilation as you make changes:

```bash
npm run watch
```

### Debugging

1. Set breakpoints in your TypeScript code
2. Press F5 to launch the debugger
3. The debug console will show all output
4. Use Ctrl+Shift+K to reload the extension window

### Testing

You can test the extension in the Extension Development Host:

1. **Add a Snippet**: Click the + button and fill in the form
2. **Search**: Type in the search box to filter snippets
3. **Insert**: Select a snippet and click "Insert at cursor"
4. **Edit**: Click Edit to modify an existing snippet
5. **Delete**: Remove snippets you no longer need

The snippet data is stored locally in SQLite and persists between sessions.

## File Structure

```
src/
├── extension.ts        # Registers provider & commands
├── SnipVaultProvider.ts # WebviewViewProvider implementation
└── db.ts              # SQLite operations using sql.js

media/
├── panel.js           # Webview-side UI logic
└── sql-wasm.wasm      # SQL.js WebAssembly runtime

out/
├── extension.js       # Compiled entry point
├── SnipVaultProvider.js
└── db.js
```

## Key Components

### Extension Entry Point (`src/extension.ts`)

- Initializes the database
- Registers the WebviewViewProvider
- Registers VS Code commands

### WebviewViewProvider (`src/SnipVaultProvider.ts`)

- Manages the sidebar view
- Handles webview messages (search, add, delete, etc.)
- Returns the HTML/CSS for the UI
- Manages editor interactions

### Database (`src/db.ts`)

- Wraps sql.js for SQLite operations
- Stores snippets in a local database file
- Provides methods: `getAll()`, `search()`, `addSnippet()`, `updateSnippet()`, `deleteSnippet()`

### Webview UI (`media/panel.js`)

- Handles user interactions in the sidebar
- Communicates with the extension via `vscode.postMessage()`
- Manages form state and UI updates

## Packaging & Distribution

To create a `.vsix` file for distribution:

```bash
npm install -g vsce
vsce package
```

This creates a `snipvault-0.0.1.vsix` file that can be installed in VS Code via the Extensions sidebar.

## Troubleshooting

### Extension doesn't load

- Check the Debug Console (Ctrl+Shift+U) for error messages
- Ensure all TypeScript compiles without errors: `npm run compile`
- Verify the `out/` directory has the compiled `.js` files

### Database file not found

- The database is stored in VS Code's global storage directory
- It's created automatically on first use
- Check the console for the exact path

### Webview not rendering

- Open DevTools in the Extension Development Host (F12)
- Check for JavaScript errors in the console
- Verify `media/panel.js` is being loaded correctly

## Tips

- Use the **Extension Development Host** window to test your changes
- Reload the window (Ctrl+Shift+P → "Revert & Reload Window") to apply changes without restarting
- The `.vscodeignore` file controls what gets packaged in the final extension
- The `sql-wasm.wasm` file must be included in packages for the database to work

## Next Steps

1. Run `npm run watch` for continuous compilation
2. Press F5 to start debugging
3. Open the SnipVault sidebar (click the scissors icon)
4. Try creating, searching, and managing snippets
5. Explore modifying the UI in `SnipVaultProvider.ts`

Enjoy building with SnipVault! 🚀
