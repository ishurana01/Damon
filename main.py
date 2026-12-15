
from app.ingestion.repository_loader import RepositoryLoader
from app.ingestion.file_reader import FileReader
from git.exc import GitError
from collections import Counter


def main():

    print("=" * 60)
    print("       DAMON - AI Codebase Intelligence Copilot")
    print("=" * 60)

    repo_url = input("\nEnter GitHub repository URL: ").strip()

    try:

        # Step 1: Clone repository
        loader = RepositoryLoader()
        repo_path = loader.clone_repository(repo_url)

        print(f"\nRepository location: {repo_path.resolve()}")

        # Step 2: Read repository
        print("\nReading repository files...")

        reader = FileReader()
        documents = reader.read_repository(repo_path)

        # Step 3: Calculate repository statistics
        total_files = len(documents)

        total_lines = sum(
            doc["total_lines"] for doc in documents
        )

        total_size = sum(
            doc["size_bytes"] for doc in documents
        )

        language_counts = Counter(
            doc["language"] for doc in documents
        )

        # Step 4: Display statistics
        print("\n" + "=" * 60)
        print("              REPOSITORY ANALYSIS")
        print("=" * 60)

        print(f"Repository: {repo_path.name}")
        print(f"Total files: {total_files}")
        print(f"Total lines: {total_lines:,}")
        print(f"Total size: {total_size / 1024:.2f} KB")

        # Step 5: Display language distribution
        print("\nFile Type Distribution")
        print("-" * 40)

        for language, count in language_counts.most_common():
            print(f"{language:<15} : {count} files")

        # Step 6: Display sample files
        print("\nSample Files")
        print("-" * 40)

        for doc in documents[:10]:
            print(
                f'{doc["file_path"]} '
                f'({doc["total_lines"]} lines)'
            )

        # Step 7: Preview extracted source code
        if documents:

            sample = next(
                (doc for doc in documents
                 if doc["language"] == "py"),
                documents[0]
            )

            print("\nSource Code Preview")
            print("-" * 40)
            print(f'File: {sample["file_path"]}')
            print(f'Language: {sample["language"]}')
            print(f'Lines: {sample["total_lines"]}')

            print("\n" + sample["content"][:500])

        print("\n" + "=" * 60)
        print("Repository ingestion completed successfully!")
        print("=" * 60)

    except (ValueError, GitError, OSError) as error:
        print(f"\nError: {error}")


if __name__ == "__main__":
    main()
