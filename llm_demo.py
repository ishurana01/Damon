
import json
from time import perf_counter

from app.rag.llm import generate

def main():

    context = {
        "question": "What does the add function do?",
        "previous_question": "",
        "excerpts": [
            {
                "id": 1,
                "file": "calculator.py",
                "content": (
                    "def add(a, b):\n"
                    "    return a + b"
                )
            }
        ]
    }

    print("Generating answer using Qwen3...")

    start = perf_counter()

    response = generate(context)

    elapsed = perf_counter() - start

    print("\nLLM Response")
    print("=" * 50)

    print(json.dumps(response, indent=4))

    print(f"\nGeneration time: {elapsed:.2f} seconds")

if __name__ == "__main__":
    main()