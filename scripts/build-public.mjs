import { cp, mkdir, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = join(projectRoot, "dist");

// 이 목록에 있는 파일만 웹에 공개합니다.
// 관리자 페이지와 로컬 서버 파일은 의도적으로 포함하지 않습니다.
const publicFiles = [
  "index.html",
  "guide.html",
  "css/styles.css",
  "css/guide.css",
  "js/script.js",
  "js/guide.js",
  "js/admin-link.js",
  "js/cases-data.js",
];

const publicFolders = ["assets"];

async function copyRequiredFile(relativePath) {
  const source = join(projectRoot, relativePath);
  const destination = join(outputRoot, relativePath);

  try {
    await stat(source);
  } catch {
    throw new Error(`공개 사이트 필수 파일이 없습니다: ${relativePath}`);
  }

  await mkdir(dirname(destination), { recursive: true });
  await cp(source, destination);
}

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });

for (const file of publicFiles) {
  await copyRequiredFile(file);
}

for (const folder of publicFolders) {
  const source = join(projectRoot, folder);
  const destination = join(outputRoot, folder);
  await cp(source, destination, { recursive: true });
}

console.log("공개용 사이트가 dist 폴더에 준비되었습니다.");
