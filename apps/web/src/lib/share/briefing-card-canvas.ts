import {
  CANVAS_MONO_FONT,
  CANVAS_SANS_FONT,
  CANVAS_SERIF_FONT,
  createEditorialCardCanvas,
  drawEditorialCardFooter,
  drawHorizontalRule,
  drawRoundBrandHeader,
  drawRoundedRect,
  setFittedCanvasFont,
  wrapCanvasTextLines,
} from './web-share.js';

export interface BriefingCardCompanyItem {
  badge: string;
  nameKo: string;
}

export interface BriefingSummaryCardPayload {
  title: string;
  sectorLabel: string;
  accentHex?: string;
  publishedDate: string;
  takeaway: string;
  checkpoints: readonly string[];
  companies: readonly BriefingCardCompanyItem[];
}

export function stripEditorialMarkdown(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/==\*\*([\s\S]*?)\*\*==/g, '$1')
    .replace(/\*\*([\s\S]*?)\*\*/g, '$1')
    .replace(/==([\s\S]*?)==/g, '$1')
    .replace(/~~([\s\S]*?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(^|\s)_([^_\s][^_]*?)_(?=\s|$|[.,!?;:)\]])/g, '$1$2')
    .replace(/\*+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function renderBriefingSummaryCardPngDataUrl(
  payload: BriefingSummaryCardPayload,
): Promise<string> {
  const width = 1080;
  const height = 1350;
  const accentHex = payload.accentHex || '#D96B4F';
  const padX = 88;
  const innerW = width - padX * 2;

  const { canvas, ctx } = await createEditorialCardCanvas({
    width,
    height,
  });

  drawRoundBrandHeader(ctx, {
    x: padX,
    y: 84,
    rightX: width - padX,
    sectionLabel: '리서치 노트',
    metaLabel: payload.publishedDate,
    metaColor: '#545049',
    scale: 1.15,
  });
  drawHorizontalRule(ctx, padX, width - padX, 144, '#141413', 2);

  let cursorY = 202;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accentHex;
  ctx.font = `700 22px ${CANVAS_SANS_FONT}`;
  ctx.fillText(payload.sectorLabel, padX, cursorY);

  cursorY += 54;
  ctx.fillStyle = '#141413';
  ctx.font = `700 48px ${CANVAS_SERIF_FONT}`;
  for (const line of wrapCanvasTextLines(
    (s) => ctx.measureText(s).width,
    stripEditorialMarkdown(payload.title),
    innerW,
    3,
  )) {
    ctx.fillText(line, padX, cursorY);
    cursorY += 64;
  }

  cursorY += 12;
  drawHorizontalRule(ctx, padX, width - padX, cursorY, '#DCD7CA', 1.5);
  cursorY += 44;

  const cleanTakeaway = stripEditorialMarkdown(payload.takeaway);
  if (cleanTakeaway) {
    ctx.fillStyle = '#706B62';
    ctx.font = `700 20px ${CANVAS_SANS_FONT}`;
    ctx.fillText('핵심 내용', padX, cursorY);
    cursorY += 42;

    ctx.fillStyle = '#141413';
    ctx.font = `500 29px ${CANVAS_SANS_FONT}`;
    for (const line of wrapCanvasTextLines((s) => ctx.measureText(s).width, cleanTakeaway, innerW, 5)) {
      ctx.fillText(line, padX, cursorY);
      cursorY += 45;
    }
  }

  const visibleCheckpoints = (Array.isArray(payload.checkpoints) ? payload.checkpoints : [])
    .map(stripEditorialMarkdown)
    .filter(Boolean)
    .slice(0, 2);
  if (visibleCheckpoints.length > 0 && cursorY < 960) {
    cursorY = Math.max(cursorY + 26, 770);
    drawHorizontalRule(ctx, padX, width - padX, cursorY);
    cursorY += 42;
    ctx.fillStyle = '#B84D33';
    ctx.font = `700 20px ${CANVAS_SANS_FONT}`;
    ctx.fillText('앞으로 볼 체크포인트', padX, cursorY);
    cursorY += 38;

    visibleCheckpoints.forEach((cp, idx) => {
      ctx.fillStyle = '#B84D33';
      ctx.font = `700 22px ${CANVAS_MONO_FONT}`;
      ctx.fillText(`0${idx + 1}`, padX, cursorY);
      ctx.fillStyle = '#2E2C29';
      ctx.font = `500 24px ${CANVAS_SANS_FONT}`;
      const cpLines = wrapCanvasTextLines((s) => ctx.measureText(s).width, cp, innerW - 50, 2);
      cpLines.forEach((line, lineIdx) => {
        ctx.fillText(line, padX + 48, cursorY + lineIdx * 34);
      });
      cursorY += cpLines.length * 34 + 22;
    });
  }

  const visibleCompanies: readonly BriefingCardCompanyItem[] = Array.isArray(payload.companies)
    ? payload.companies.filter((c): c is BriefingCardCompanyItem => Boolean(c)).slice(0, 3)
    : [];
  if (visibleCompanies.length > 0) {
    const compTopY = 1096;
    drawHorizontalRule(ctx, padX, width - padX, compTopY);
    ctx.fillStyle = '#706B62';
    ctx.font = `700 18px ${CANVAS_SANS_FONT}`;
    ctx.fillText('관련 상장사', padX, compTopY + 34);

    let chipX = padX;
    const chipY = compTopY + 54;
    for (const comp of visibleCompanies) {
      const label = `${comp.badge}  ${comp.nameKo}`;
      ctx.font = `600 20px ${CANVAS_SANS_FONT}`;
      const chipW = Math.min(280, ctx.measureText(label).width) + 32;
      if (chipX + chipW > width - padX) break;
      drawRoundedRect(ctx, chipX, chipY, chipW, 44, 10);
      ctx.fillStyle = '#F4F2EB';
      ctx.fill();
      ctx.strokeStyle = '#DCD7CA';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#141413';
      setFittedCanvasFont(ctx, label, 600, 20, 15, CANVAS_SANS_FONT, chipW - 24);
      ctx.fillText(label, chipX + 16, chipY + 29, chipW - 24);
      chipX += chipW + 12;
    }
  }

  drawEditorialCardFooter(ctx, {
    width,
    padX,
    ruleY: height - 122,
    textY: height - 80,
    leftText: '다르게 보는 주식과 세상',
    domainText: 'roundfolio.net',
    leftSize: 20,
    rightSize: 22,
  });

  return canvas.toDataURL('image/png');
}
