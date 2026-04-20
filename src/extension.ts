import * as vscode from "vscode";
import * as fs from "fs";
import { CodeSnippetProvider } from "./CodeSnippetProvider";
import { SnipDB } from "./db";

export async function activate(context: vscode.ExtensionContext) {
  const db = new SnipDB();
  const provider = new CodeSnippetProvider(context, db);

  // Register view + commands before async DB init so VS Code
  // always finds them, even if the database is slow to load.
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider("codesnippetSidebar", provider),
    vscode.commands.registerCommand("codesnippet.newSnippet", () =>
      provider.openAddForm(),
    ),
    vscode.commands.registerCommand("codesnippet.insertSnippet", () => {
      // Handled via webview message
    }),
    vscode.commands.registerCommand("codesnippet.saveFromSelection", () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const selection = editor.document.getText(editor.selection);
      if (!selection) return;
      const language = editor.document.languageId;
      provider.openAddFormWithCode(selection, language);
    }),
  );

  try {
    const storagePath = context.globalStorageUri.fsPath;
    if (!fs.existsSync(storagePath)) {
      fs.mkdirSync(storagePath, { recursive: true });
    }
    await db.init(storagePath);
    provider.refresh();
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    vscode.window.showErrorMessage(
      `CodeSnippet: Failed to initialize database — ${msg}`,
    );
  }
}

export function deactivate() {}
