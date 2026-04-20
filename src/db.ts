import * as fs from "fs";
import * as path from "path";
import initSqlJs, { Database } from "sql.js";

export interface Snippet {
  id: number;
  title: string;
  code: string;
  language: string;
  tags: string;
  note: string;
  created_at: string;
  favorite: number;
}

const SNIPPET_COLUMNS =
  "id, title, code, language, tags, note, created_at, favorite";

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS snippets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    code TEXT NOT NULL,
    language TEXT DEFAULT '',
    tags TEXT DEFAULT '',
    note TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    favorite INTEGER DEFAULT 0
  )
`;

const MIGRATE_FAVORITE_SQL = `
  ALTER TABLE snippets ADD COLUMN favorite INTEGER DEFAULT 0
`;

const SEARCH_SQL = `
  SELECT ${SNIPPET_COLUMNS} FROM snippets
  WHERE title LIKE ? OR tags LIKE ? OR note LIKE ? OR language LIKE ?
  ORDER BY created_at DESC
`;

export class SnipDB {
  private db: Database | null = null;
  private dbPath = "";

  async init(storagePath: string): Promise<void> {
    if (!fs.existsSync(storagePath)) {
      fs.mkdirSync(storagePath, { recursive: true });
    }

    this.dbPath = path.join(storagePath, "codesnippet.db");

    const SQL = await initSqlJs();

    this.db = fs.existsSync(this.dbPath)
      ? new SQL.Database(fs.readFileSync(this.dbPath))
      : new SQL.Database();

    this.db.run(CREATE_TABLE_SQL);

    // Migrate existing databases that lack the favorite column
    try {
      this.db.run(MIGRATE_FAVORITE_SQL);
    } catch {
      // Column already exists — ignore
    }

    this.persist();
  }

  getAll(): Snippet[] {
    return this.query(
      `SELECT ${SNIPPET_COLUMNS} FROM snippets ORDER BY favorite DESC, created_at DESC`,
    );
  }

  search(term: string): Snippet[] {
    const pattern = `%${term}%`;
    return this.query(SEARCH_SQL, [pattern, pattern, pattern, pattern]);
  }

  addSnippet(
    title: string,
    code: string,
    language: string,
    tags: string,
    note: string,
  ): number {
    this.exec(
      "INSERT INTO snippets (title, code, language, tags, note) VALUES (?, ?, ?, ?, ?)",
      [title, code, language, tags, note],
    );

    const result = this.requireDb().exec("SELECT last_insert_rowid() as id");
    return result.length > 0 && result[0].values.length > 0
      ? (result[0].values[0][0] as number)
      : -1;
  }

  updateSnippet(
    id: number,
    title: string,
    code: string,
    language: string,
    tags: string,
    note: string,
  ): void {
    this.exec(
      "UPDATE snippets SET title = ?, code = ?, language = ?, tags = ?, note = ? WHERE id = ?",
      [title, code, language, tags, note, id],
    );
  }

  deleteSnippet(id: number): void {
    this.exec("DELETE FROM snippets WHERE id = ?", [id]);
  }

  toggleFavorite(id: number): void {
    this.exec(
      "UPDATE snippets SET favorite = CASE WHEN favorite = 1 THEN 0 ELSE 1 END WHERE id = ?",
      [id],
    );
  }

  /** Run a parameterized statement and persist to disk. */
  private exec(sql: string, params: (string | number)[]): void {
    const db = this.requireDb();
    const stmt = db.prepare(sql);
    stmt.bind(params);
    stmt.step();
    stmt.free();
    this.persist();
  }

  /** Run a SELECT and map rows to Snippet objects. */
  private query(sql: string, params?: (string | number)[]): Snippet[] {
    const db = this.requireDb();
    const result = params ? db.exec(sql, params) : db.exec(sql);

    if (result.length === 0) {
      return [];
    }

    return result[0].values.map(
      (row): Snippet => ({
        id: row[0] as number,
        title: row[1] as string,
        code: row[2] as string,
        language: row[3] as string,
        tags: row[4] as string,
        note: row[5] as string,
        created_at: row[6] as string,
        favorite: (row[7] as number) || 0,
      }),
    );
  }

  private requireDb(): Database {
    if (!this.db) {
      throw new Error("Database not initialized");
    }
    return this.db;
  }

  private persist(): void {
    if (!this.db) return;
    fs.writeFileSync(this.dbPath, Buffer.from(this.db.export()));
  }
}
