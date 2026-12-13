import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const SCHEMES = ["light", "dark"] as const;
type Scheme = (typeof SCHEMES)[number];

const STORYBOOK_URL = process.env.OPENBOT_STORYBOOK_URL ?? "http://127.0.0.1:6006";
const STORY_PATH = "iframe.html?id=auth-apploadingscreen--seeded&viewMode=story&args=seed:7";
const WIDTH = 1280;
const HEIGHT = 720;
const FRAME_RATE = 30;
const RAIN_SETTLE_MS = Number(process.env.OPENBOT_LOOP_SETTLE_MS ?? 4500);
const EMPTY_TAIL_MS = 400;
const MOUNT_PAINT_S = 0.15;
const OUTPUT_DIRECTORY = resolve("packages/ui/src/assets/loading");
const WORK_DIRECTORY = resolve(".openbot-build/loading-loop");

interface Frame {
  file: string;
  at: number;
}

interface FallResult {
  plushes: number;
  fallMs: number;
}

async function record(scheme: Scheme): Promise<{ frames: number; seconds: number; fall: FallResult }> {
  const directory = join(WORK_DIRECTORY, scheme);
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
      colorScheme: scheme,
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      new MutationObserver((_records, observer) => {
        if (!document.querySelector(".app-loading")) return;
        observer.disconnect();
        const style = document.createElement("style");
        style.textContent = ".app-loading { animation: none !important; opacity: 1 !important; }";
        document.head.append(style);
        document.documentElement.dataset.loopMountedAt = String(Date.now() / 1000);
      }).observe(document, { childList: true, subtree: true });
    });
    const storyUrl = `${STORYBOOK_URL}/${STORY_PATH}&globals=colorScheme:${scheme}`;
    await page.goto(storyUrl);
    await page.waitForLoadState("networkidle");

    const session = await context.newCDPSession(page);
    const frames: Frame[] = [];
    let count = 0;
    session.on("Page.screencastFrame", (event) => {
      const file = join(directory, `${String(count).padStart(5, "0")}.jpg`);
      count += 1;
      writeFileSync(file, Buffer.from(event.data, "base64"));
      frames.push({ file, at: event.metadata.timestamp ?? 0 });
      void session.send("Page.screencastFrameAck", { sessionId: event.sessionId });
    });
    await session.send("Page.startScreencast", {
      format: "jpeg",
      quality: 95,
      maxWidth: WIDTH,
      maxHeight: HEIGHT,
      everyNthFrame: 1,
    });

    await page.reload();
    await page.waitForSelector(".app-loading[data-phase]");
    const mountedAt = Number(await page.evaluate(() => document.documentElement.dataset.loopMountedAt));
    await page.waitForTimeout(RAIN_SETTLE_MS);
    const fall = await page.evaluate(
      (tail) =>
        new Promise<{ plushes: number; fallMs: number }>((done) => {
          const plushes = [...document.querySelectorAll<HTMLElement>(".app-loading-plush")];
          const distance = window.innerHeight * 1.3;
          const startedAt = performance.now();
          const animations = plushes.map((plush, index) =>
            plush.animate([{ translate: "0 0" }, { translate: `0 ${distance}px` }], {
              duration: 650 + Math.random() * 450,
              delay: index * 18 + Math.random() * 260,
              easing: "cubic-bezier(0.55, 0, 0.9, 0.45)",
              fill: "forwards",
              composite: "add",
            }),
          );
          void Promise.all(animations.map((animation) => animation.finished)).then(() =>
            setTimeout(() => done({ plushes: plushes.length, fallMs: performance.now() - startedAt }), tail),
          );
        }),
      EMPTY_TAIL_MS,
    );
    await session.send("Page.stopScreencast");

    const ordered = frames.filter((frame) => frame.at >= mountedAt + MOUNT_PAINT_S).sort((a, b) => a.at - b.at);
    const lines = ["ffconcat version 1.0"];
    ordered.forEach((frame, index) => {
      const next = ordered[index + 1];
      lines.push(`file '${frame.file}'`);
      if (next) lines.push(`duration ${(next.at - frame.at).toFixed(5)}`);
    });
    const last = ordered.at(-1);
    if (last) lines.push(`file '${last.file}'`);
    const listFile = join(directory, "frames.ffconcat");
    writeFileSync(listFile, `${lines.join("\n")}\n`);

    mkdirSync(OUTPUT_DIRECTORY, { recursive: true });
    const output = join(OUTPUT_DIRECTORY, `crew-loop-${scheme}.webm`);
    const encoded = spawnSync(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        listFile,
        "-vf",
        `fps=${FRAME_RATE},format=yuv420p`,
        "-an",
        "-c:v",
        "libvpx-vp9",
        "-crf",
        "36",
        "-b:v",
        "0",
        "-row-mt",
        "1",
        "-g",
        String(FRAME_RATE * 4),
        output,
      ],
      { encoding: "utf8" },
    );
    if (encoded.status !== 0) throw new Error(`ffmpeg failed: ${encoded.stderr}`);
    const span = ordered.length > 1 ? (ordered[ordered.length - 1]?.at ?? 0) - (ordered[0]?.at ?? 0) : 0;
    return { frames: ordered.length, seconds: span, fall };
  } finally {
    await browser.close();
  }
}

const report: Partial<Record<Scheme, Awaited<ReturnType<typeof record>>>> = {};
for (const scheme of SCHEMES) report[scheme] = await record(scheme);
mkdirSync(WORK_DIRECTORY, { recursive: true });
writeFileSync(join(WORK_DIRECTORY, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
