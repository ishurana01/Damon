
import torch
from sentence_transformers import SentenceTransformer

class EmbeddingEngine:

    def __init__(
        self,
        model_name="sentence-transformers/all-MiniLM-L6-v2"
    ):

        self.model_name = model_name

        # Automatically select GPU or CPU
        self.device = (
            "cuda" if torch.cuda.is_available()
            else "cpu"
        )

        print(f"Loading embedding model: {model_name}")
        print(f"Using device: {self.device}")

        self.model = SentenceTransformer(
            model_name,
            device=self.device
        )

        self.dimension = (
            self.model.get_sentence_embedding_dimension()
        )

        print("Embedding model loaded successfully!")
        print(f"Embedding dimensions: {self.dimension}")

    def embed_texts(self, texts):

        if not texts:
            return []

        embeddings = self.model.encode(
            texts,
            batch_size=32,
            normalize_embeddings=True,
            show_progress_bar=True
        )

        return embeddings.tolist()

    def embed_query(self, query):

        embedding = self.model.encode(
            query,
            normalize_embeddings=True
        )

        return embedding.tolist()

    def embed_chunks(self, chunks):

        if not chunks:
            return []

        texts = []

        for chunk in chunks:

            text = (
                f"File: {chunk['file_path']}\n"
                f"Symbol: {chunk.get('symbol_name', '')}\n"
                f"Language: {chunk['language']}\n"
                f"Code:\n{chunk['content']}"
            )

            texts.append(text)

        embeddings = self.embed_texts(texts)

        embedded_chunks = []

        for chunk, embedding in zip(chunks, embeddings):

            embedded_chunks.append({
                **chunk,
                "embedding": embedding
            })

        return embedded_chunks