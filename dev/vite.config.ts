import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const devDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(devDir, "..");
const referencesDir = join(repoRoot, "references");
const examplesDir = join(repoRoot, "examples", "kice-bar");

const pieDir = join(repoRoot, "examples", "kice-pie");
const lineDir = join(repoRoot, "examples", "kice-line");
const scatterDir = join(repoRoot, "examples", "kice-scatter");
const scienceDir = join(repoRoot, "examples", "kice-science");
const exampleRoots = [examplesDir, pieDir, lineDir, scatterDir, scienceDir];
const isExample = (path: string) => exampleRoots.some(root => path.startsWith(root + sep));

const GROUP_FOLDERS: Record<string, string[]> = {
  pie: ["구성비 원·도넛 그래프"],
  piecewise: ["구간별 직선·운동 그래프"],
  step: ["계단형 상태 변화"],
  timeseries: ["시계열·계열 비교선"],
  function: ["두 변수의 함수·관계 곡선"],
  wave: ["파형·주기 곡선"],
  vertical: ["고도·수심별 연직 분포선"],
  scatter: ["산점도·좌표 표지", "상태 경로·순환선", "두 변수 좌표의 변화 경로", "크기 기호 산점도"],
  science: [
    "상평형·상 경계",
    "에너지 준위·전이",
    "방사축·극좌표 그래프",
    "수온·염분도",
    "변수 평면의 등치선",
    "좌표 평면의 범위·영역",
    "분광 세기·파장 곡선",
    "이종 그래프 병렬 패널",
    "범주별 점 비교",
    "풍향·풍속 관측 시계열",
    "스펙트럼선 위치",
    "단일 수치축·구간 표지",
    "입체 좌표·세 지표 비교",
    "반응 경로·에너지 장벽",
    "에너지띠·띠 간격",
    "누적 면적 그래프",
    "연령축 줄무늬 구간",
    "비례 면적 분할도",
    "단면 위 고도별 분포대",
  ],
  comparison: ["범주 비교 막대"],
  composition: ["누적 막대·구성비 띠"],
  related: ["막대·선 복합 그래프", "막대·점 복합 그래프", "좌우 대칭 막대·인구 피라미드"],
};

const SUBJECT_NAMES: Record<string, string> = {
  biology1: "생명과학Ⅰ",
  biology2: "생명과학Ⅱ",
  chem1: "화학Ⅰ",
  chem2: "화학Ⅱ",
  physics1: "물리학Ⅰ",
  physics2: "물리학Ⅱ",
  earth1: "지구과학Ⅰ",
  earth2: "지구과학Ⅱ",
  hangukji: "한국지리",
  segyeji: "세계지리",
  sahoe: "사회·문화",
  kyungje: "경제",
  jungchi: "정치와 법",
};

interface RefPngMeta {
  absPath: string;
  relPath: string;
  folder: string;
  fileName: string;
  width: number;
  height: number;
}

function walkFiles(dir: string, ext: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, ext));
    else if (extname(entry.name) === ext) out.push(full);
  }
  return out;
}

function readPngSize(filePath: string): [number, number] {
  const buf = readFileSync(filePath);
  if (buf.length < 24) return [0, 0];
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

function scanReferences(): RefPngMeta[] {
  return walkFiles(referencesDir, ".png").map((absPath) => {
    const [width, height] = readPngSize(absPath);
    return {
      absPath,
      relPath: relative(referencesDir, absPath).split(sep).join("/"),
      folder: basename(dirname(absPath)).normalize("NFC"),
      fileName: basename(absPath).normalize("NFC"),
      width,
      height,
    };
  });
}

function parseMetaFromId(id: string) {
  const m = /(\d{4})-(JUN|SEP|CSAT)-([a-z0-9]+)-Q(\d+)-([FT]\d+)/i.exec(id);
  if (!m) {
    return { sourceId: null, year: null, exam: null, subjectKey: null, subject: "기타" };
  }
  const subjectKey = m[3].toLowerCase();
  return {
    sourceId: m[0],
    year: m[1],
    exam: m[2].toUpperCase(),
    subjectKey,
    subject: SUBJECT_NAMES[subjectKey] ?? subjectKey,
  };
}

function buildCatalog() {
  const allRefs = scanReferences();
  const refBySourceId = new Map<string, RefPngMeta[]>();
  for (const ref of allRefs) {
    const m = /\d{4}-(?:JUN|SEP|CSAT)-[a-z0-9]+-Q\d+-[FT]\d+/i.exec(ref.fileName);
    if (m) {
      const key = m[0].toLowerCase();
      const list = refBySourceId.get(key) ?? [];
      list.push(ref);
      refBySourceId.set(key, list);
    }
  }

  const refIndex: Record<string, { url: string; width: number; height: number; folder: string; fileName: string }> = {};
  for (const [key, list] of refBySourceId) {
    const r = list[0];
    refIndex[key] = {
      url: `/@kice-dev/ref/${r.relPath.split("/").map(encodeURIComponent).join("/")}`,
      width: r.width,
      height: r.height,
      folder: r.folder,
      fileName: r.fileName,
    };
  }

  const items: Record<string, unknown>[] = [];
  for (const [group, folders] of Object.entries(GROUP_FOLDERS)) {
    const groupDir =
      group === "pie"
        ? pieDir
        : group === "scatter"
          ? scatterDir
          : group === "science"
            ? scienceDir
          : group === "piecewise" || group === "step" || group === "timeseries" || group === "function" || group === "wave" || group === "vertical"
            ? join(lineDir, group)
            : join(examplesDir, group);
    const jsonFiles = walkFiles(groupDir, ".json");
    const crops: Record<string, [number, number, number, number]> = Object.assign(
      {},
      ...jsonFiles
        .filter((f) => basename(f).startsWith("crops"))
        .map((f) => JSON.parse(readFileSync(f, "utf8")) as Record<string, [number, number, number, number]>),
    );

    for (const file of jsonFiles.sort()) {
      let spec: Record<string, unknown>;
      try {
        spec = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      } catch {
        continue;
      }
      if (typeof spec.type !== "string" || !spec.type.startsWith("kice-")) continue;

      const id = basename(file, ".json");
      const meta = parseMetaFromId(id);
      const candidates = meta.sourceId ? refBySourceId.get(meta.sourceId.toLowerCase()) ?? [] : [];
      const matched = candidates.find((r) => folders.includes(r.folder)) ?? candidates[0] ?? null;

      items.push({
        id,
        key: `${group}/${id}`,
        group,
        chartType: spec.type,
        year: meta.year,
        exam: meta.exam,
        subject: meta.subject,
        categoryFolder: matched?.folder ?? folders[0],
        specPath: relative(repoRoot, file).split(sep).join("/"),
        editable: true,
        spec,
        reference: matched
          ? {
              url: `/@kice-dev/ref/${matched.relPath.split("/").map(encodeURIComponent).join("/")}`,
              width: matched.width,
              height: matched.height,
              crop: crops[id] ?? null,
              fileName: matched.fileName,
            }
          : null,
      });
    }
  }

  return {
    items,
    refIndex,
    counts: {
      examples: items.length,
      references: allRefs.length,
    },
  };
}

interface ViteDevServerLike {
  watcher: {
    add(path: string): void;
    on(event: "change", cb: (file: string) => void): void;
  };
  ws: {
    send(payload: { type: "custom"; event: string; data?: unknown }): void;
  };
  middlewares: {
    use(fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void | Promise<void>): void;
  };
}

function kiceDevCatalogPlugin() {
  return {
    name: "kice-dev-catalog",
    configureServer(server: ViteDevServerLike) {
      exampleRoots.forEach(root => server.watcher.add(root));
      server.watcher.on("change", (file) => {
        if (isExample(file) && file.endsWith(".json")) {
          server.ws.send({ type: "custom", event: "kice-catalog-updated", data: { file } });
        }
      });

      server.middlewares.use(async (req, res, next) => {
        const reqUrl = req.url ?? "";
        const [pathname] = reqUrl.split("?");

        if (pathname === "/@kice-dev/catalog.json" && req.method === "GET") {
          try {
            const payload = JSON.stringify(buildCatalog());
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.end(payload);
          } catch (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: String(err) }));
          }
          return;
        }

        if (pathname.startsWith("/@kice-dev/ref/") && req.method === "GET") {
          const encoded = pathname.slice("/@kice-dev/ref/".length);
          const relParts = encoded.split("/").map((p) => decodeURIComponent(p));
          const target = resolve(referencesDir, ...relParts);
          if (!target.startsWith(referencesDir + sep) || !existsSync(target)) {
            res.statusCode = 404;
            res.end("Not found");
            return;
          }
          res.setHeader("Content-Type", "image/png");
          res.setHeader("Cache-Control", "public, max-age=3600");
          res.end(readFileSync(target));
          return;
        }

        if (pathname === "/@kice-dev/save" && req.method === "POST") {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(Buffer.from(chunk));
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
              specPath?: string;
              spec?: unknown;
            };
            if (!body.specPath || !body.spec || typeof body.spec !== "object") {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: "specPath and spec object required" }));
              return;
            }
            const target = resolve(repoRoot, body.specPath);
            if (!isExample(target) || !target.endsWith(".json")) {
              res.statusCode = 403;
              res.end(JSON.stringify({ error: "Only JSON files in the chart example directories can be saved" }));
              return;
            }
            writeFileSync(target, JSON.stringify(body.spec, null, 2) + "\n", "utf8");
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ ok: true, specPath: body.specPath }));
          } catch (err) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: String(err) }));
          }
          return;
        }

        next();
      });
    },
  };
}

export default {
  root: devDir,
  resolve: {
    alias: [
      { find: /^kice-chart$/, replacement: resolve(repoRoot, "packages/kice-chart/src/index.ts") },
      { find: "kice-chart/react", replacement: resolve(repoRoot, "packages/kice-chart/src/react.tsx") },
      { find: "kice-chart/ztd", replacement: resolve(repoRoot, "packages/kice-chart/src/ztd.ts") },
      { find: /^react$/, replacement: resolve(repoRoot, "packages/kice-chart/node_modules/react") },
      { find: /^react\/(.+)$/, replacement: resolve(repoRoot, "packages/kice-chart/node_modules/react/$1") },
      { find: /^react-dom$/, replacement: resolve(repoRoot, "packages/kice-chart/node_modules/react-dom") },
      { find: /^react-dom\/(.+)$/, replacement: resolve(repoRoot, "packages/kice-chart/node_modules/react-dom/$1") },
    ],
  },
  server: {
    port: 4173,
    fs: {
      allow: [repoRoot],
    },
  },
  plugins: [kiceDevCatalogPlugin()],
};
