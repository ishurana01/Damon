
import ast
import hashlib

class ASTParser:

    def parse_document(self, document):

        # Process Python files only
        if document["language"] != "py":
            return []

        content = document["content"]
        file_path = document["file_path"]
        lines = content.splitlines()

        # Convert source code into an AST
        try:
            tree = ast.parse(content)
        except SyntaxError:
            return []

        chunks = []

        # Recursively visit AST nodes
        def visit(node, scope=""):

            if isinstance(
                node,
                (
                    ast.FunctionDef,
                    ast.AsyncFunctionDef,
                    ast.ClassDef
                )
            ):

                symbol_name = (
                    f"{scope}.{node.name}"
                    if scope else node.name
                )

                start_line = node.lineno
                end_line = node.end_lineno

                # Include decorators in the chunk
                if node.decorator_list:
                    start_line = min(
                        decorator.lineno
                        for decorator in node.decorator_list
                    )

                # Identify the type of code
                if isinstance(node, ast.ClassDef):
                    chunk_type = "class"
                elif isinstance(node, ast.AsyncFunctionDef):
                    chunk_type = "async_function"
                else:
                    chunk_type = "function"

                # Extract original source code
                chunk_content = "\n".join(
                    lines[start_line - 1:end_line]
                )

                # Generate a deterministic chunk ID
                unique_key = (
                    f"{file_path}:{symbol_name}:"
                    f"{start_line}:{end_line}"
                )

                chunk_id = hashlib.sha256(
                    unique_key.encode("utf-8")
                ).hexdigest()

                chunks.append({
                    "chunk_id": chunk_id,
                    "file_path": file_path,
                    "language": document["language"],
                    "symbol_name": symbol_name,
                    "chunk_type": chunk_type,
                    "start_line": start_line,
                    "end_line": end_line,
                    "total_lines": end_line - start_line + 1,
                    "content": chunk_content
                })

                scope = symbol_name

            # Visit nested functions and classes
            for child in ast.iter_child_nodes(node):
                visit(child, scope)

        visit(tree)

        return chunks

    def parse_documents(self, documents):

        all_chunks = []

        for document in documents:
            chunks = self.parse_document(document)
            all_chunks.extend(chunks)

        return all_chunks