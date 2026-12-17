
import uuid

from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    VectorParams,
    PointStruct
)


class QdrantStore:

    def __init__(
        self,
        storage_path="qdrant_storage",
        collection_name="damon_code",
        vector_size=384
    ):

        self.collection_name = collection_name
        self.vector_size = vector_size

        self.client = QdrantClient(
            path=storage_path
        )

        self.create_collection()

    def create_collection(self):

        if not self.client.collection_exists(
            self.collection_name
        ):

            self.client.create_collection(
                collection_name=self.collection_name,
                vectors_config=VectorParams(
                    size=self.vector_size,
                    distance=Distance.COSINE
                )
            )

            print(
                f"Collection created: "
                f"{self.collection_name}"
            )

        else:
            print(
                f"Collection already exists: "
                f"{self.collection_name}"
            )

    def store_chunks(self, embedded_chunks):

        points = []

        for chunk in embedded_chunks:

            point_id = str(
                uuid.uuid5(
                    uuid.NAMESPACE_URL,
                    chunk["chunk_id"]
                )
            )

            payload = {
                key: value
                for key, value in chunk.items()
                if key != "embedding"
            }

            point = PointStruct(
                id=point_id,
                vector=chunk["embedding"],
                payload=payload
            )

            points.append(point)

        # Upload in batches
        batch_size = 100

        for start in range(
            0, len(points), batch_size
        ):

            batch = points[
                start:start + batch_size
            ]

            self.client.upsert(
                collection_name=self.collection_name,
                points=batch,
                wait=True
            )

        return len(points)

    def count_points(self):

        result = self.client.count(
            collection_name=self.collection_name,
            exact=True
        )

        return result.count

    def search(self, query_vector, top_k=5):

        response = self.client.query_points(
            collection_name=self.collection_name,
            query=query_vector,
            limit=top_k,
            with_payload=True
        )

        results = []

        for point in response.points:

            results.append({
                **(point.payload or {}),
                "score": point.score
            })

        return results

    def close(self):

        self.client.close()
