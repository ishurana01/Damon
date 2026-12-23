import { readFile } from "node:fs/promises";

const snapshot = JSON.parse(
  await readFile(
    new URL("./src/snapshot.json", import.meta.url),
    "utf8"
  )
);

let offset = Number(process.argv[2] ?? 0);

if (
  !Number.isInteger(offset) ||
  offset < 0 ||
  offset > snapshot.chunks.length
) {
  throw new Error("Invalid starting offset");
}

console.log("Damon Cloud Ingestion");
console.log("---------------------");
console.log("Repository:", snapshot.repository_name);
console.log("Total chunks:", snapshot.chunks.length);

while (offset < snapshot.chunks.length) {
  const url = new URL(
    "http://127.0.0.1:8787/api/dev/seed"
  );

  url.searchParams.set("offset", String(offset));

  url.searchParams.set(
    "repository_id",
    snapshot.repository_id
  );

  try {
    const response = await fetch(url, {
      method: "POST",
      signal: AbortSignal.timeout(120000),
    });

    const result = await response.json();

    if (
      !response.ok ||
      result.status !== "ok" ||
      !Number.isInteger(result.next_offset) ||
      result.next_offset <= offset ||
      result.next_offset > snapshot.chunks.length
    ) {
      throw new Error(JSON.stringify(result));
    }

    offset = result.next_offset;

    console.log(
      `Uploaded: ${offset}/${snapshot.chunks.length}`
    );
  } catch (error) {
    console.error("Ingestion failed:", error.message);
    console.log(`Resume using: node seed.mjs ${offset}`);
    process.exit(1);
  }
}

console.log("All embedding batches submitted!");
