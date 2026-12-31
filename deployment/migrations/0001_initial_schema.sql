-- Migration number: 0001 	 2026-12-31T09:03:02.706Z
CREATE TABLE users (
    id TEXT PRIMARY KEY NOT NULL,
    google_sub TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    display_name TEXT,
    avatar_url TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE auth_sessions (
    token_hash TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE repositories (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    repository_url TEXT NOT NULL,
    repository_name TEXT NOT NULL,
    commit_sha TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'indexing',
            'ready',
            'failed',
            'deleting'
        )),
    total_files INTEGER NOT NULL DEFAULT 0
        CHECK (total_files >= 0),
    total_lines INTEGER NOT NULL DEFAULT 0
        CHECK (total_lines >= 0),
    total_chunks INTEGER NOT NULL DEFAULT 0
        CHECK (total_chunks >= 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, repository_url)
);

CREATE TABLE repository_files (
    repository_id TEXT NOT NULL
        REFERENCES repositories(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    language TEXT,
    content TEXT NOT NULL,
    total_lines INTEGER NOT NULL
        CHECK (total_lines >= 0),
    size_bytes INTEGER NOT NULL
        CHECK (size_bytes >= 0),
    PRIMARY KEY (repository_id, file_path)
);

CREATE TABLE repository_chunks (
    id TEXT PRIMARY KEY NOT NULL,
    repository_id TEXT NOT NULL,
    file_path TEXT NOT NULL,
    start_line INTEGER NOT NULL
        CHECK (start_line >= 1),
    end_line INTEGER NOT NULL
        CHECK (end_line >= start_line),
    text TEXT NOT NULL,
    FOREIGN KEY (repository_id, file_path)
        REFERENCES repository_files(
            repository_id, file_path
        ) ON DELETE CASCADE
);

CREATE TABLE conversations (
    id TEXT PRIMARY KEY NOT NULL,
    repository_id TEXT NOT NULL
        REFERENCES repositories(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'New conversation',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL
        REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL
        CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    sources_json TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_sessions_user
    ON auth_sessions(user_id);

CREATE INDEX idx_sessions_expiry
    ON auth_sessions(expires_at);

CREATE INDEX idx_repos_user
    ON repositories(user_id, created_at);

CREATE INDEX idx_chunks_file
    ON repository_chunks(repository_id, file_path);

CREATE INDEX idx_conversations_repo
    ON conversations(repository_id, created_at);

CREATE INDEX idx_messages_conversation
    ON messages(conversation_id, id);
