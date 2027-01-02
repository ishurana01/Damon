export const CHUNK_LIMITS = {
  maxBytes: 480,
  maxLines: 30,
  overlapLines: 4,
  maxChunks: 256,
};

const encoder = new TextEncoder();

function splitIntoUnits(content) {
  const lines = content.split("\n");
  const units = [];

  for (let i = 0; i < lines.length; i++) {
    const line =
      lines[i] + (i < lines.length - 1 ? "\n" : "");

    let text = "";
    let bytes = 0;

    for (const char of line) {
      const size = encoder.encode(char).length;

      if (bytes + size > CHUNK_LIMITS.maxBytes) {
        units.push({
          text,
          bytes,
          line: i + 1,
        });

        text = "";
        bytes = 0;
      }

      text += char;
      bytes += size;
    }

    if (text) {
      units.push({
        text,
        bytes,
        line: i + 1,
      });
    }
  }

  return units;
}

export function chunkRepository(repositoryId, files) {
  const chunks = [];

  for (const file of files) {
    const units = splitIntoUnits(file.content);

    let start = 0;

    while (start < units.length) {
      let end = start;
      let bytes = 0;

      // Build a bounded chunk
      while (
        end < units.length &&
        bytes + units[end].bytes <= CHUNK_LIMITS.maxBytes &&
        units[end].line - units[start].line + 1
          <= CHUNK_LIMITS.maxLines
      ) {
        bytes += units[end].bytes;
        end++;
      }

      const text = units
        .slice(start, end)
        .map((u) => u.text)
        .join("");

      // Ignore whitespace-only chunks
      if (text.trim()) {
        chunks.push({
          id: crypto.randomUUID(),
          repository_id: repositoryId,
          file_path: file.file_path,
          start_line: units[start].line,
          end_line: units[end - 1].line,
          text,
        });

        if (chunks.length > CHUNK_LIMITS.maxChunks) {
          throw new Error(
            "Repository exceeds Damon's chunk limit."
          );
        }
      }

      if (end === units.length) break;

      // Preserve overlap while ensuring progress
      let next = end;
      let overlapBytes = 0;

      while (
        next > start + 1 &&
        units[next - 1].line >=
          units[end - 1].line -
          CHUNK_LIMITS.overlapLines + 1 &&
        overlapBytes +
          units[next - 1].bytes +
          units[end].bytes <= CHUNK_LIMITS.maxBytes &&
        units[end].line - units[next - 1].line + 1
          <= CHUNK_LIMITS.maxLines
      ) {
        next--;
        overlapBytes += units[next].bytes;
      }

      start = next;
    }
  }

  if (!chunks.length) {
    throw new Error("No indexable chunks found.");
  }

  return chunks;
}