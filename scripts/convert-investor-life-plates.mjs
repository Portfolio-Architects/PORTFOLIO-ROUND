import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const TARGET_WIDTH = 960;
const TARGET_HEIGHT = 420;
const MIN_BYTES = 15_000;
const MAX_BYTES = 150_000;

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_DIR = path.join(REPO_ROOT, 'apps', 'web', 'public', 'images', 'investor-life');

/**
 * 34 new 16:9 watercolor plates -> 960x420 WebP.
 * `cropTopPct` overrides dead-center vertical cropping (e.g. 0.045 keeps tall spires uncut).
 */
const PLATE_SOURCES = [
  { id: 'birth-1900-port', file: 'birth_1900_port_1798017676907.jpg' },
  { id: 'birth-1900-provincial', file: 'birth_1900_provincial_1798017611647.jpg' },
  { id: 'birth-1945-port', file: 'birth_1945_port_1798017614195.jpg' },
  { id: 'birth-1945-provincial', file: 'birth_1945_provincial_1798017697095.jpg' },
  { id: 'birth-1956-seoul', file: 'birth_1956_seoul_1798017726259.jpg' },
  { id: 'birth-1956-coastal-industrial', file: 'birth_1956_coastal_industrial_1798017613218.jpg' },
  { id: 'birth-1956-provincial-town', file: 'birth_1956_provincial_town_1798017771548.jpg' },
  { id: 'birth-1975-seoul-gangnam', file: 'birth_1975_seoul_gangnam_1798017677325.jpg' },
  { id: 'birth-2010-seoul-gangnam', file: 'birth_2010_seoul_gangnam_1798017697650.jpg' },
  {
    id: 'birth-1997-seoul-other',
    file: 'birth_1997_seoul_other_1798017830183.jpg',
    cropTopPct: 0.045,
  },
  { id: 'birth-1975-metro-suburb', file: 'birth_1975_metro_suburb_1798017679958.jpg' },
  {
    id: 'birth-2010-metro-pangyo',
    file: 'birth_2010_metro_pangyo_1798017695686.jpg',
    cropTopPct: 0.065,
  },
  { id: 'birth-2010-incheon-songdo', file: 'birth_2010_incheon_songdo_1798017855107.jpg' },
  { id: 'birth-1975-busan-haeundae', file: 'birth_1975_busan_haeundae_1798017871366.jpg' },
  { id: 'birth-2003-busan-haeundae', file: 'birth_2003_busan_haeundae_1798017888657.jpg' },
  { id: 'birth-1975-ulsan-namgu', file: 'birth_1975_ulsan_namgu_1798017830446.jpg' },
  { id: 'birth-1975-daegu-suseong', file: 'birth_1975_daegu_suseong_1798017938515.jpg' },
  { id: 'birth-1975-daejeon-yuseong', file: 'birth_1975_daejeon_yuseong_1798017956193.jpg' },
  { id: 'birth-1975-gwangju-seogu', file: 'birth_1975_gwangju_seogu_1798018064103.jpg' },
  { id: 'birth-1975-jeonju', file: 'birth_1975_jeonju_1798017830128.jpg' },
  { id: 'birth-1975-chuncheon', file: 'birth_1975_chuncheon_1798017973799.jpg' },
  { id: 'birth-1975-changwon', file: 'birth_1975_changwon_1798017987868.jpg' },
  { id: 'birth-1975-suncheon', file: 'birth_1975_suncheon_1798018007481.jpg' },
  { id: 'birth-1975-inland-city', file: 'birth_1975_inland_city_1798018181977.jpg' },
  { id: 'epilogue-bankruptcy', file: 'epilogue_bankruptcy_1798017944464.jpg' },
  { id: 'epilogue-compound-investor', file: 'epilogue_compound_investor_1798018236335.jpg' },
  { id: 'epilogue-home-roots', file: 'epilogue_home_roots_1798018093999.jpg' },
  { id: 'epilogue-career-craft', file: 'epilogue_career_craft_1798018112513.jpg' },
  { id: 'epilogue-entrepreneur-builder', file: 'epilogue_entrepreneur_builder_1798018131182.jpg' },
  { id: 'epilogue-crisis-survivor', file: 'epilogue_crisis_survivor_1798018069924.jpg' },
  { id: 'epilogue-family-warmth', file: 'epilogue_family_warmth_1798018293098.jpg' },
  { id: 'epilogue-minimal-freedom', file: 'epilogue_minimal_freedom_1798018312849.jpg' },
  { id: 'epilogue-late-care-giver', file: 'epilogue_late_care_giver_1798018104947.jpg' },
  { id: 'epilogue-bio-longevity', file: 'epilogue_bio_longevity_1798018123879.jpg' },
];

function parseSourceDir() {
  const arg = process.argv.find((a) => a.startsWith('--source-dir='));
  const dir = arg ? arg.slice('--source-dir='.length) : process.env.INVESTOR_LIFE_SOURCE_DIR;
  if (!dir) {
    throw new Error('Pass --source-dir=<path> or set INVESTOR_LIFE_SOURCE_DIR.');
  }
  return dir;
}

async function convertPlate(sourceDir, entry) {
  const srcPath = path.join(sourceDir, entry.file);
  const outPath = path.join(OUTPUT_DIR, `${entry.id}.webp`);

  const meta = await sharp(srcPath).metadata();
  if (!meta.width || !meta.height) {
    throw new Error(`Could not read dimensions for ${srcPath}`);
  }

  let pipeline;
  if (typeof entry.cropTopPct === 'number') {
    const targetAspect = TARGET_WIDTH / TARGET_HEIGHT;
    const cropWidth = meta.width;
    const cropHeight = Math.min(meta.height, Math.round(cropWidth / targetAspect));
    const maxTop = Math.max(0, meta.height - cropHeight);
    const top = Math.max(0, Math.min(maxTop, Math.round(meta.height * entry.cropTopPct)));
    pipeline = sharp(srcPath)
      .extract({ left: 0, top, width: cropWidth, height: cropHeight })
      .resize(TARGET_WIDTH, TARGET_HEIGHT, { fit: 'fill' });
  } else {
    pipeline = sharp(srcPath).resize(TARGET_WIDTH, TARGET_HEIGHT, {
      fit: 'cover',
      position: 'centre',
    });
  }

  const baseBuffer = await pipeline.png().toBuffer();

  let chosenQuality = 82;
  let webpBuf = await sharp(baseBuffer).webp({ quality: chosenQuality, effort: 6 }).toBuffer();

  for (const fallbackQuality of [78, 74, 70, 66]) {
    if (webpBuf.length < MAX_BYTES) break;
    chosenQuality = fallbackQuality;
    webpBuf = await sharp(baseBuffer).webp({ quality: chosenQuality, effort: 6 }).toBuffer();
  }

  if (webpBuf.length <= MIN_BYTES || webpBuf.length >= MAX_BYTES) {
    throw new Error(
      `Out-of-bounds WebP size for ${entry.id}: ${webpBuf.length} bytes (expected ${MIN_BYTES}..${MAX_BYTES})`,
    );
  }

  await fs.writeFile(outPath, webpBuf);
  const outMeta = await sharp(outPath).metadata();
  if (outMeta.width !== TARGET_WIDTH || outMeta.height !== TARGET_HEIGHT) {
    throw new Error(
      `Dimension mismatch for ${entry.id}: got ${outMeta.width}x${outMeta.height}, expected ${TARGET_WIDTH}x${TARGET_HEIGHT}`,
    );
  }

  return {
    id: entry.id,
    bytes: webpBuf.length,
    quality: chosenQuality,
    width: outMeta.width,
    height: outMeta.height,
  };
}

async function main() {
  const sourceDir = parseSourceDir();
  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  const results = [];
  for (const entry of PLATE_SOURCES) {
    const res = await convertPlate(sourceDir, entry);
    results.push(res);
  }

  const allFiles = (await fs.readdir(OUTPUT_DIR)).filter((f) => f.endsWith('.webp')).sort();
  let totalBytes = 0;
  for (const r of results) {
    totalBytes += r.bytes;
    console.log(
      `[OK] ${r.id.padEnd(32)} ${String(r.width)}x${String(r.height)}  ${(r.bytes / 1024).toFixed(1).padStart(5)} KB  q=${r.quality}`,
    );
  }
  console.log(
    `\nConverted ${results.length} plates (${(totalBytes / 1024).toFixed(1)} KB total). Output dir now has ${allFiles.length} WebP files.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
