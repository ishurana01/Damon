
import numpy as np
from app.embeddings.embedding_engine import EmbeddingEngine

engine = EmbeddingEngine()

code_samples = [
    "def verify_credentials(username, password): "
    "return check_password(username, password)",

    "def calculate_total(price, quantity): "
    "return price * quantity",

    "def validate_token(token): "
    "return decode_jwt(token)",

    "def connect_database(): "
    "return create_connection()"
]

query = "How does the application authenticate users?"

code_embeddings = engine.embed_texts(code_samples)

query_embedding = engine.embed_query(query)

# Normalized vectors allow cosine similarity
# to be calculated using the dot product
scores = np.dot(code_embeddings, query_embedding)

results = sorted(
    zip(code_samples, scores),
    key=lambda item: item[1],
    reverse=True
)

print("\nQuery:", query)

print("\nEmbedding dimension:", len(query_embedding))

print("\nSemantic Search Results")
print("=" * 60)

for code, score in results:

    print(f"\nSimilarity: {score:.4f}")
    print(f"Code: {code}")