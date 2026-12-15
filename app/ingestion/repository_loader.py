
from git import Repo
from pathlib import Path
from urllib.parse import urlparse
import re

class RepositoryLoader:

    def __init__(self, base_dir="repositories"):
        self.base_dir = Path(base_dir)
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def clone_repository(self, repo_url):

        # Validate the GitHub URL
        repo_url = repo_url.strip()
        parsed_url = urlparse(repo_url)

        if (
            parsed_url.scheme != "https"
            or parsed_url.netloc != "github.com"
            or parsed_url.query
            or parsed_url.fragment
        ):
            raise ValueError("Please enter a valid GitHub HTTPS URL.")

        # Extract owner and repository name
        parts = parsed_url.path.strip("/").split("/")

        if len(parts) != 2:
            raise ValueError("Invalid repository URL.")

        owner, repo_name = parts

        if repo_name.endswith(".git"):
            repo_name = repo_name[:-4]

        for name in (owner, repo_name):
            if (
                not re.fullmatch(r"[A-Za-z0-9_.-]+", name)
                or name in (".", "..")
            ):
                raise ValueError("Invalid repository name.")

        # Create local repository path
        repo_path = self.base_dir / owner / repo_name

        # Check whether repository already exists
        if repo_path.exists():
            Repo(repo_path)
            print(f"Repository already exists: {repo_name}")
            return repo_path

        repo_path.parent.mkdir(parents=True, exist_ok=True)

        # Clone repository
        print(f"Cloning repository: {owner}/{repo_name}")

        Repo.clone_from(repo_url, repo_path)

        print("Repository cloned successfully!")

        return repo_path