import hashlib
import json
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "deployment" / "src" / "snapshot.json"

MAX_BYTES = 400
MAX_LINES = 14

ALLOWED_EXTENSIONS = {
    ".py", ".js", ".jsx", ".css", ".md", ".json"
}

ALLOWED_PREFIXES = (
    "app/",
    "tests/",
    "frontend/src/",
)


def git(*args):
    return subprocess.check_output(
        ["git", *args],
        cwd=ROOT,
    ).decode("utf-8")


def allowed_file(path):
    if path in {"README.md", "requirements.txt"}:
        return True

    return (
        path.startswith(ALLOWED_PREFIXES)
        and Path(path).suffix in ALLOWED_EXTENSIONS
    )


def create_chunks(path, lines, commit):
    chunks = []
    start = 0

    while start < len(lines):
        end = start
        size = 0

        while end < len(lines):
            line_size = len(
                lines[end].encode("utf-8")
            ) + 1

            if (
                end - start >= MAX_LINES
                or size + line_size > MAX_BYTES
            ):
                break

            size += line_size
            end += 1

        if end == start:
            start += 1
            continue

        text = "\n".join(lines[start:end])

        if text.strip():
            identity = (
                f"{commit}:{path}:{start + 1}:{end}"
            )

            chunk_id = hashlib.sha256(
                identity.encode()
            ).hexdigest()[:40]

            chunks.append({
                "id": chunk_id,
                "file_path": path,
                "start_line": start + 1,
                "end_line": end,
                "text": text,
            })

        if end == len(lines):
            break

        overlap = min(2, (end - start) // 3)
        start = end - overlap

    return chunks


def main():
    revision = (
        sys.argv[1]
        if len(sys.argv) > 1
        else "origin/main"
    )

    commit = git(
        "rev-parse", revision
    ).strip()

    paths = git(
        "ls-tree", "-r", "--name-only", commit
    ).splitlines()

    files = []
    chunks = []

    for path in sorted(paths):
        if not allowed_file(path):
            continue

        content = git("show", f"{commit}:{path}")
        lines = content.splitlines()

        files.append({
            "file_path": path,
            "content": "\n".join(lines),
            "total_lines": len(lines),
        })

        chunks.extend(
            create_chunks(path, lines, commit)
        )

    snapshot = {
        "repository_id": f"damon-{commit[:12]}",
        "repository_name": "ishurana01/damon",
        "repository_url": (
            "https://github.com/ishurana01/Damon"
        ),
        "commit_sha": commit,
        "total_files": len(files),
        "total_lines": sum(
            f["total_lines"] for f in files
        ),
        "total_chunks": len(chunks),
        "files": files,
        "chunks": chunks,
    }

    OUTPUT.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUTPUT.write_text(
        json.dumps(
            snapshot,
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    print("Damon Cloud Snapshot")
    print("--------------------")
    print("Commit:", commit[:12])
    print("Files:", snapshot["total_files"])
    print("Lines:", snapshot["total_lines"])
    print("Chunks:", snapshot["total_chunks"])
    print("Saved to:", OUTPUT)


if __name__ == "__main__":
    main()