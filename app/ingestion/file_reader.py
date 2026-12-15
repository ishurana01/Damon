
import os
from pathlib import Path


class FileReader:

    SUPPORTED_EXTENSIONS = {
        ".py", ".js", ".ts", ".jsx", ".tsx",
        ".java", ".cpp", ".c", ".h", ".cs",
        ".go", ".rs", ".html", ".css", ".sql",
        ".md", ".rst", ".txt", ".json",
        ".yaml", ".yml", ".toml"
    }

    IGNORED_DIRECTORIES = {
        ".git", ".github", ".venv", "venv",
        "node_modules", "__pycache__",
        "dist", "build", ".idea", ".vscode",
        ".pytest_cache", ".devcontainer"
    }

    IGNORED_FILES = {
        ".env", "credentials.json", "secrets.json",
        "package-lock.json", "uv.lock"
    }

    MAX_FILE_SIZE = 1024 * 1024  # 1 MB

    def read_repository(self, repo_path):

        repo_path = Path(repo_path)
        documents = []

        if not repo_path.is_dir():
            raise ValueError("Repository directory does not exist.")

        for root, dirs, files in os.walk(repo_path):

            # Skip unnecessary directories
            dirs[:] = [
                directory for directory in dirs
                if directory not in self.IGNORED_DIRECTORIES
                and not (Path(root) / directory).is_symlink()
            ]

            for filename in files:

                file_path = Path(root) / filename

                # Skip sensitive and unnecessary files
                if (
                    filename.lower() in self.IGNORED_FILES
                    or filename.lower().startswith(".env.")
                ):
                    continue

                # Skip symbolic links
                if file_path.is_symlink():
                    continue

                # Check supported file extensions
                if file_path.suffix.lower() not in self.SUPPORTED_EXTENSIONS:
                    continue

                try:

                    # Skip excessively large files
                    if file_path.stat().st_size > self.MAX_FILE_SIZE:
                        continue

                    # Read source code
                    content = file_path.read_text(encoding="utf-8")

                    # Skip empty files
                    if not content.strip():
                        continue

                    # Create structured document
                    document = {
                        "file_path": file_path.relative_to(
                            repo_path
                        ).as_posix(),

                        "file_name": filename,

                        "language": file_path.suffix.lower()[1:],

                        "content": content,

                        "total_lines": len(content.splitlines()),

                        "size_bytes": file_path.stat().st_size
                    }

                    documents.append(document)

                except (OSError, UnicodeError) as error:
                    print(f"Skipping {file_path}: {error}")

        return documents
