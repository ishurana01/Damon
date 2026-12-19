
import json
from pathlib import Path


class RepositoryRegistry:

    def __init__(self):

        self.path = Path(
            "damon_data/repositories.json"
        )

        self.path.parent.mkdir(
            parents=True,
            exist_ok=True
        )

    def load(self):

        if not self.path.exists():
            return {}

        return json.loads(
            self.path.read_text(encoding="utf-8")
        )

    def save(self, repositories):

        temp_path = self.path.with_suffix(".tmp")

        temp_path.write_text(
            json.dumps(repositories, indent=4),
            encoding="utf-8"
        )

        temp_path.replace(self.path)

    def add(self, repository):

        repositories = self.load()

        repositories[
            repository["repository_id"]
        ] = repository

        self.save(repositories)

    def get(self, repository_id):

        return self.load().get(repository_id)

    def list_all(self):

        return list(self.load().values())
