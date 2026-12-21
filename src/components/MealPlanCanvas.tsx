import React from 'react';
import type { HostTier, PaperConfig, ThemeId } from '../types/print';
import {
  MAX_GROCERY_ITEMS,
  THEME_OPTIONS,
  getOrderedDays,
  parseGroceryItems,
  truncateToWidthPt,
  wrapSvgText,
  type MealSlotKey,
  type WeekStart,
  type WeeklyMeals,
} from '../data/mealPlanPresets';

interface MealThemePalette {
  pageFill: string;
  headerBgFill: string | null;
  tableHeaderBgFill: string | null;
  altRowFill: string | null;
  primaryRuleStroke: string;
  secondaryRuleStroke: string;
  gridStroke: string;
  subtleLineStroke: string;
  headingFill: string;
  subtitleFill: string;
  accentFill: string;
  dayFill: string;
  bodyTextFill: string;
  mutedTextFill: string;
  checkboxStroke: string;
  waterStroke: string;
  titleFont: string;
  bodyFont: string;
  metaFont: string;
  isBodySerif: boolean;
}

const THEME_PALETTES: Record<ThemeId, MealThemePalette> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    headerBgFill: null,
    tableHeaderBgFill: null,
    altRowFill: null,
    primaryRuleStroke: '#111111',
    secondaryRuleStroke: '#71717A',
    gridStroke: '#D4D4D8',
    subtleLineStroke: '#E4E4E7',
    headingFill: '#111111',
    subtitleFill: '#52525B',
    accentFill: '#111111',
    dayFill: '#111111',
    bodyTextFill: '#18181B',
    mutedTextFill: '#71717A',
    checkboxStroke: '#3F3F46',
    waterStroke: '#52525B',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    metaFont: '"Courier", monospace',
    isBodySerif: false,
  },
  'sage-kitchen': {
    pageFill: '#FBFBF8',
    headerBgFill: '#EBF1EE',
    tableHeaderBgFill: '#EBF1EE',
    altRowFill: '#F4F7F5',
    primaryRuleStroke: '#4A6B5D',
    secondaryRuleStroke: '#8EA89B',
    gridStroke: '#D5E0DA',
    subtleLineStroke: '#E1E9E4',
    headingFill: '#1F3029',
    subtitleFill: '#4A6358',
    accentFill: '#4A6B5D',
    dayFill: '#2F4D40',
    bodyTextFill: '#24352E',
    mutedTextFill: '#647C71',
    checkboxStroke: '#4A6B5D',
    waterStroke: '#5E8272',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    metaFont: '"Helvetica", Arial, sans-serif',
    isBodySerif: false,
  },
  'warm-bistro': {
    pageFill: '#FAF6F0',
    headerBgFill: null,
    tableHeaderBgFill: '#F2E8DC',
    altRowFill: '#F6EFE6',
    primaryRuleStroke: '#B85D3B',
    secondaryRuleStroke: '#D9C5B2',
    gridStroke: '#E3D5C6',
    subtleLineStroke: '#E9DDD0',
    headingFill: '#3B2820',
    subtitleFill: '#765A4C',
    accentFill: '#B85D3B',
    dayFill: '#A14E2F',
    bodyTextFill: '#3B2820',
    mutedTextFill: '#856B5D',
    checkboxStroke: '#B85D3B',
    waterStroke: '#B85D3B',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    metaFont: '"Helvetica", Arial, sans-serif',
    isBodySerif: false,
  },
  'classic-serif': {
    pageFill: '#FFFFFF',
    headerBgFill: null,
    tableHeaderBgFill: '#F4F6FA',
    altRowFill: null,
    primaryRuleStroke: '#1B365D',
    secondaryRuleStroke: '#A6864B',
    gridStroke: '#CBD5E1',
    subtleLineStroke: '#DCE3EC',
    headingFill: '#1B365D',
    subtitleFill: '#475569',
    accentFill: '#A6864B',
    dayFill: '#1B365D',
    bodyTextFill: '#1E293B',
    mutedTextFill: '#64748B',
    checkboxStroke: '#1B365D',
    waterStroke: '#A6864B',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Times", Georgia, serif',
    metaFont: '"Times", Georgia, serif',
    isBodySerif: true,
  },
};

interface MealColumnSpec {
  key: MealSlotKey;
  label: string;
  x: number;
  width: number;
}

export interface MealPlanCanvasProps {
  title: string;
  subtitle: string;
  weekOf: string;
  weekStart: WeekStart;
  showSnacks: boolean;
  showWaterTracker: boolean;
  showGroceryList: boolean;
  showPrepNotes: boolean;
  meals: WeeklyMeals;
  groceryItemsText: string;
  prepNotes: string;
  paper: PaperConfig;
  themeId: ThemeId;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

/**
 * Pure vector droplet path centered around (cx, cy) with height ~7.4pt.
 */
function buildDropletPath(cx: number, cy: number): string {
  const topY = cy - 3.8;
  const botY = cy + 3.4;
  const rx = 2.7;
  return `M ${cx} ${topY} C ${cx + rx * 0.85} ${cy - 0.5} ${cx + rx} ${cy + 1.2} ${cx} ${botY} C ${cx - rx} ${cy + 1.2} ${cx - rx * 0.85} ${cy - 0.5} ${cx} ${topY} Z`;
}

export function MealPlanCanvas({
  title,
  subtitle,
  weekOf,
  weekStart,
  showSnacks,
  showWaterTracker,
  showGroceryList,
  showPrepNotes,
  meals,
  groceryItemsText,
  prepNotes,
  paper,
  themeId,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: MealPlanCanvasProps) {
  const palette = THEME_PALETTES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const { widthPt, heightPt, marginPt } = paper;
  const innerX = marginPt;
  const innerY = marginPt;
  const innerW = widthPt - marginPt * 2;
  const innerH = heightPt - marginPt * 2;
  const centerX = widthPt / 2;

  const orderedDays = getOrderedDays(weekStart);
  const groceryItems = parseGroceryItems(groceryItemsText);
  const weekRangeLabel = weekStart === 'sunday' ? 'Sun–Sat' : 'Mon–Sun';

  // Header vertical budget
  const headerY = innerY;
  const headerH = themeId === 'classic-serif' ? 76 : 66;

  // Footer vertical budget (anchored inside safe margin)
  const footerBaselineY = innerY + innerH - 4;
  const footerTopY = footerBaselineY - 14;

  // Main content region
  const contentTopY = headerY + headerH + 12;
  const contentBottomY = footerTopY - 10;
  const availableH = contentBottomY - contentTopY;

  const hasBottomZone = showGroceryList || showPrepNotes;
  const sectionGap = hasBottomZone ? 18 : 0;
  const bottomZoneH = hasBottomZone
    ? Math.min(192, Math.max(166, Math.round(availableH * 0.29)))
    : 0;
  const matrixH = availableH - bottomZoneH - sectionGap;

  // 7-day table geometry
  const tableHeaderH = 22;
  const rowH = (matrixH - tableHeaderH) / 7;
  const dayColW = 52;
  const waterColW = showWaterTracker ? 64 : 0;
  const mealsTotalW = innerW - dayColW - waterColW;

  const mealRatios: Array<{ key: MealSlotKey; label: string; ratio: number }> = showSnacks
    ? [
        { key: 'breakfast', label: 'Breakfast', ratio: 0.26 },
        { key: 'lunch', label: 'Lunch', ratio: 0.27 },
        { key: 'dinner', label: 'Dinner', ratio: 0.29 },
        { key: 'snacks', label: 'Snacks', ratio: 0.18 },
      ]
    : [
        { key: 'breakfast', label: 'Breakfast', ratio: 0.31 },
        { key: 'lunch', label: 'Lunch', ratio: 0.33 },
        { key: 'dinner', label: 'Dinner', ratio: 0.36 },
      ];

  const mealColumns: MealColumnSpec[] = [];
  let cursorX = innerX + dayColW;
  mealRatios.forEach((spec, idx) => {
    const colW =
      idx === mealRatios.length - 1
        ? innerX + dayColW + mealsTotalW - cursorX
        : Math.round(mealsTotalW * spec.ratio * 100) / 100;
    mealColumns.push({
      key: spec.key,
      label: spec.label,
      x: cursorX,
      width: colW,
    });
    cursorX += colW;
  });

  const waterColX = innerX + dayColW + mealsTotalW;

  // Meal cell text metrics
  const mealFontSize = showSnacks ? 8.3 : 8.8;
  const mealLineHeight = showSnacks ? 11.2 : 12;
  const maxMealLines = rowH >= 74 ? 4 : rowH >= 54 ? 3 : 2;

  // Bottom zone geometry (Grocery List + Prep Notes)
  const bottomY = contentTopY + matrixH + sectionGap;
  const bottomHeaderH = 20;
  const bottomBodyY = bottomY + bottomHeaderH + 4;
  const bottomBodyH = Math.max(0, bottomZoneH - bottomHeaderH - 4);
  const bottomRowCount = 7;
  const bottomRowH = bottomBodyH / bottomRowCount;

  const bottomColGap = showGroceryList && showPrepNotes ? 20 : 0;
  const groceryW = showGroceryList
    ? showPrepNotes
      ? Math.round((innerW - bottomColGap) * 0.62)
      : innerW
    : 0;
  const notesX = showGroceryList ? innerX + groceryW + bottomColGap : innerX;
  const notesW = showPrepNotes ? innerW - (showGroceryList ? groceryW + bottomColGap : 0) : 0;

  const displayTitle = truncateToWidthPt(
    title.trim() || 'One-Week Meal Plan',
    themeId === 'classic-serif' ? innerW - 40 : innerW - 180,
    themeId === 'classic-serif' ? 20 : 19,
    themeId === 'classic-serif' || themeId === 'warm-bistro'
  );

  const displaySubtitle = subtitle.trim()
    ? truncateToWidthPt(
        subtitle.trim(),
        themeId === 'classic-serif' ? innerW - 60 : innerW - 180,
        9.2,
        palette.isBodySerif
      )
    : '';

  const displayWeekOf = weekOf.trim()
    ? truncateToWidthPt(weekOf.trim(), 132, 9.5, palette.isBodySerif)
    : '';

  const wrappedPrepNotes = showPrepNotes
    ? wrapSvgText(prepNotes, Math.max(40, notesW - 6), 8.4, bottomRowCount, palette.isBodySerif)
    : [];

  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  return (
    <div
      className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
    >
      <svg
        ref={(el) => onRegisterSvg(0, el)}
        xmlns="http://www.w3.org/2000/svg"
        width={widthPt}
        height={heightPt}
        viewBox={`0 0 ${widthPt} ${heightPt}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-auto block"
        role="img"
        aria-label={`${displayTitle} - Printable ${paper.shortLabel} Vector Sheet`}
      >
        {/* Full-bleed flat paper background */}
        <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

        {/* ========================= HEADER ZONE ========================= */}
        {themeId === 'classic-serif' ? (
          <g>
            {/* Top double rule */}
            <line
              x1={innerX}
              y1={headerY}
              x2={innerX + innerW}
              y2={headerY}
              stroke={palette.primaryRuleStroke}
              strokeWidth={1.5}
            />
            <line
              x1={innerX}
              y1={headerY + 3.5}
              x2={innerX + innerW}
              y2={headerY + 3.5}
              stroke={palette.secondaryRuleStroke}
              strokeWidth={0.65}
            />

            <text
              x={centerX}
              y={headerY + 28}
              fill={palette.headingFill}
              fontFamily={palette.titleFont}
              fontSize={20}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="alphabetic"
            >
              {displayTitle}
            </text>

            {displaySubtitle ? (
              <text
                x={centerX}
                y={headerY + 43}
                fill={palette.subtitleFill}
                fontFamily={palette.bodyFont}
                fontSize={9.4}
                fontWeight={400}
                textAnchor="middle"
                dominantBaseline="alphabetic"
              >
                {displaySubtitle}
              </text>
            ) : null}

            {/* Small antique gold center diamond accent */}
            <polygon
              points={`${centerX},${headerY + 49.5} ${centerX + 3},${headerY + 52.5} ${centerX},${headerY + 55.5} ${centerX - 3},${headerY + 52.5}`}
              fill={palette.secondaryRuleStroke}
            />
            <line
              x1={centerX - 42}
              y1={headerY + 52.5}
              x2={centerX - 8}
              y2={headerY + 52.5}
              stroke={palette.secondaryRuleStroke}
              strokeWidth={0.6}
            />
            <line
              x1={centerX + 8}
              y1={headerY + 52.5}
              x2={centerX + 42}
              y2={headerY + 52.5}
              stroke={palette.secondaryRuleStroke}
              strokeWidth={0.6}
            />

            {/* Week Of bar */}
            <text
              x={innerX}
              y={headerY + 69}
              fill={palette.mutedTextFill}
              fontFamily={palette.bodyFont}
              fontSize={8.4}
              fontWeight={400}
              dominantBaseline="alphabetic"
            >
              {`${weekRangeLabel} Schedule`}
            </text>

            <text
              x={innerX + innerW - 142}
              y={headerY + 69}
              fill={palette.mutedTextFill}
              fontFamily={palette.bodyFont}
              fontSize={8.4}
              fontWeight={700}
              dominantBaseline="alphabetic"
            >
              Week of:
            </text>
            {displayWeekOf ? (
              <text
                x={innerX + innerW}
                y={headerY + 69}
                fill={palette.headingFill}
                fontFamily={palette.bodyFont}
                fontSize={9.4}
                fontWeight={400}
                textAnchor="end"
                dominantBaseline="alphabetic"
              >
                {displayWeekOf}
              </text>
            ) : null}
            <line
              x1={innerX + innerW - 102}
              y1={headerY + 71.5}
              x2={innerX + innerW}
              y2={headerY + 71.5}
              stroke={palette.secondaryRuleStroke}
              strokeWidth={0.65}
            />
          </g>
        ) : (
          <g>
            {/* Sage Kitchen soft flat tinted header banner */}
            {themeId === 'sage-kitchen' && palette.headerBgFill ? (
              <rect
                x={innerX}
                y={headerY}
                width={innerW}
                height={headerH}
                rx={4}
                fill={palette.headerBgFill}
              />
            ) : null}

            {/* Warm Bistro top terracotta rule */}
            {themeId === 'warm-bistro' ? (
              <>
                <line
                  x1={innerX}
                  y1={headerY}
                  x2={innerX + innerW}
                  y2={headerY}
                  stroke={palette.primaryRuleStroke}
                  strokeWidth={2}
                />
                <line
                  x1={innerX}
                  y1={headerY + 4}
                  x2={innerX + innerW}
                  y2={headerY + 4}
                  stroke={palette.secondaryRuleStroke}
                  strokeWidth={0.6}
                />
              </>
            ) : null}

            {/* Sage Kitchen minimalist botanical sprig icon */}
            {themeId === 'sage-kitchen' ? (
              <g transform={`translate(${innerX + 16}, ${headerY + 20})`}>
                <path
                  d="M 1 24 C 3 15 9 7 18 2"
                  fill="none"
                  stroke={palette.accentFill}
                  strokeWidth={1.1}
                  strokeLinecap="round"
                />
                <path
                  d="M 10 9 C 6 5 1 6 2 11 C 5 12 8 11 10 9 Z"
                  fill="none"
                  stroke={palette.accentFill}
                  strokeWidth={0.95}
                />
                <path
                  d="M 7 16 C 12 17 16 14 16 10 C 12 10 9 12 7 16 Z"
                  fill="none"
                  stroke={palette.accentFill}
                  strokeWidth={0.95}
                />
              </g>
            ) : null}

            {/* Title & Subtitle */}
            <text
              x={themeId === 'sage-kitchen' ? innerX + 42 : innerX}
              y={headerY + (themeId === 'sage-kitchen' ? 30 : 28)}
              fill={palette.headingFill}
              fontFamily={palette.titleFont}
              fontSize={19}
              fontWeight={700}
              dominantBaseline="alphabetic"
            >
              {displayTitle}
            </text>

            {displaySubtitle ? (
              <text
                x={themeId === 'sage-kitchen' ? innerX + 42 : innerX}
                y={headerY + (themeId === 'sage-kitchen' ? 46 : 45)}
                fill={palette.subtitleFill}
                fontFamily={palette.bodyFont}
                fontSize={9.2}
                fontWeight={400}
                dominantBaseline="alphabetic"
              >
                {displaySubtitle}
              </text>
            ) : null}

            {/* Right-aligned Week Of slot */}
            <text
              x={themeId === 'sage-kitchen' ? innerX + innerW - 14 : innerX + innerW}
              y={headerY + 22}
              fill={palette.mutedTextFill}
              fontFamily={palette.bodyFont}
              fontSize={7.4}
              fontWeight={700}
              letterSpacing={0.6}
              textAnchor="end"
              dominantBaseline="alphabetic"
            >
              WEEK OF
            </text>

            {displayWeekOf ? (
              <text
                x={themeId === 'sage-kitchen' ? innerX + innerW - 14 : innerX + innerW}
                y={headerY + 40}
                fill={palette.headingFill}
                fontFamily={palette.bodyFont}
                fontSize={9.8}
                fontWeight={700}
                textAnchor="end"
                dominantBaseline="alphabetic"
              >
                {displayWeekOf}
              </text>
            ) : null}

            <line
              x1={(themeId === 'sage-kitchen' ? innerX + innerW - 14 : innerX + innerW) - 134}
              y1={headerY + 44}
              x2={themeId === 'sage-kitchen' ? innerX + innerW - 14 : innerX + innerW}
              y2={headerY + 44}
              stroke={palette.secondaryRuleStroke}
              strokeWidth={0.75}
            />

            {/* Clean bottom rule for Ink Saver & Warm Bistro */}
            {themeId !== 'sage-kitchen' ? (
              <line
                x1={innerX}
                y1={headerY + headerH}
                x2={innerX + innerW}
                y2={headerY + headerH}
                stroke={palette.primaryRuleStroke}
                strokeWidth={themeId === 'ink-saver' ? 1.25 : 0.9}
              />
            ) : null}
          </g>
        )}

        {/* ========================= 7-DAY MEAL MATRIX ========================= */}
        <g>
          {/* Table header background band (Pro themes only; Ink Saver stays pure white) */}
          {palette.tableHeaderBgFill ? (
            <rect
              x={innerX}
              y={contentTopY}
              width={innerW}
              height={tableHeaderH}
              rx={themeId === 'sage-kitchen' ? 3 : 0}
              fill={palette.tableHeaderBgFill}
            />
          ) : null}

          {/* Column header labels */}
          <text
            x={innerX + 4}
            y={contentTopY + 14.5}
            fill={palette.accentFill}
            fontFamily={palette.bodyFont}
            fontSize={7.8}
            fontWeight={700}
            letterSpacing={0.7}
            dominantBaseline="alphabetic"
          >
            DAY
          </text>

          {mealColumns.map((col) => (
            <text
              key={col.key}
              x={col.x + 8}
              y={contentTopY + 14.5}
              fill={palette.accentFill}
              fontFamily={palette.bodyFont}
              fontSize={7.8}
              fontWeight={700}
              letterSpacing={0.7}
              dominantBaseline="alphabetic"
            >
              {col.label.toUpperCase()}
            </text>
          ))}

          {showWaterTracker ? (
            <text
              x={waterColX + waterColW / 2}
              y={contentTopY + 14.5}
              fill={palette.accentFill}
              fontFamily={palette.bodyFont}
              fontSize={7.8}
              fontWeight={700}
              letterSpacing={0.7}
              textAnchor="middle"
              dominantBaseline="alphabetic"
            >
              WATER
            </text>
          ) : null}

          {/* Header underline */}
          <line
            x1={innerX}
            y1={contentTopY + tableHeaderH}
            x2={innerX + innerW}
            y2={contentTopY + tableHeaderH}
            stroke={palette.primaryRuleStroke}
            strokeWidth={themeId === 'ink-saver' ? 0.9 : 0.8}
          />

          {/* 7 Day Rows */}
          {orderedDays.map((day, rowIdx) => {
            const rowTopY = contentTopY + tableHeaderH + rowIdx * rowH;
            const rowBottomY = rowTopY + rowH;
            const dayEntry = meals[day.id];
            const isAltRow = rowIdx % 2 === 1;

            return (
              <g key={day.id}>
                {/* Subtle alternating row wash on selected Pro themes */}
                {isAltRow && palette.altRowFill ? (
                  <rect
                    x={innerX}
                    y={rowTopY + 0.5}
                    width={innerW}
                    height={rowH - 1}
                    fill={palette.altRowFill}
                  />
                ) : null}

                {/* Day label cell */}
                <text
                  x={innerX + 4}
                  y={rowTopY + rowH / 2 - 2}
                  fill={palette.dayFill}
                  fontFamily={palette.titleFont}
                  fontSize={10.2}
                  fontWeight={700}
                  dominantBaseline="alphabetic"
                >
                  {day.shortLabel.toUpperCase()}
                </text>
                <text
                  x={innerX + 4}
                  y={rowTopY + rowH / 2 + 9}
                  fill={palette.mutedTextFill}
                  fontFamily={palette.bodyFont}
                  fontSize={6.8}
                  fontWeight={400}
                  dominantBaseline="alphabetic"
                >
                  {day.fullLabel}
                </text>

                {/* Meal cells */}
                {mealColumns.map((col) => {
                  const textVal = dayEntry[col.key];
                  const wrappedLines = wrapSvgText(
                    textVal,
                    col.width - 14,
                    mealFontSize,
                    maxMealLines,
                    palette.isBodySerif
                  );
                  const totalTextBlockH =
                    wrappedLines.length > 0
                      ? (wrappedLines.length - 1) * mealLineHeight + mealFontSize * 0.72
                      : 0;
                  const firstLineY =
                    rowTopY + (rowH - totalTextBlockH) / 2 + mealFontSize * 0.72;

                  return (
                    <g key={`${day.id}-${col.key}`}>
                      {wrappedLines.map((line, lineIdx) => (
                        <text
                          key={lineIdx}
                          x={col.x + 8}
                          y={firstLineY + lineIdx * mealLineHeight}
                          fill={palette.bodyTextFill}
                          fontFamily={palette.bodyFont}
                          fontSize={mealFontSize}
                          fontWeight={400}
                          dominantBaseline="alphabetic"
                        >
                          {line}
                        </text>
                      ))}
                    </g>
                  );
                })}

                {/* Daily 8-cup Water Tracker (2 rows × 4 vector circles/droplets) */}
                {showWaterTracker ? (
                  <g>
                    {[0, 1].map((dropRow) =>
                      [0, 1, 2, 3].map((dropCol) => {
                        const spacingX = 13.5;
                        const gridW = spacingX * 3;
                        const startCx = waterColX + (waterColW - gridW) / 2;
                        const cx = startCx + dropCol * spacingX;
                        const cy =
                          rowTopY + rowH / 2 + (dropRow === 0 ? -6.5 : 6.5);

                        if (themeId === 'warm-bistro' || themeId === 'sage-kitchen') {
                          return (
                            <path
                              key={`${day.id}-w-${dropRow}-${dropCol}`}
                              d={buildDropletPath(cx, cy)}
                              fill="none"
                              stroke={palette.waterStroke}
                              strokeWidth={0.75}
                            />
                          );
                        }

                        return (
                          <circle
                            key={`${day.id}-w-${dropRow}-${dropCol}`}
                            cx={cx}
                            cy={cy}
                            r={3.5}
                            fill="none"
                            stroke={palette.waterStroke}
                            strokeWidth={0.75}
                          />
                        );
                      })
                    )}
                  </g>
                ) : null}

                {/* Horizontal row divider */}
                <line
                  x1={innerX}
                  y1={rowBottomY}
                  x2={innerX + innerW}
                  y2={rowBottomY}
                  stroke={
                    rowIdx === 6 ? palette.primaryRuleStroke : palette.gridStroke
                  }
                  strokeWidth={rowIdx === 6 ? 0.85 : 0.55}
                />
              </g>
            );
          })}

          {/* Whisper-light vertical column hairlines (inner dividers only, no outer box walls) */}
          {mealColumns.map((col) => (
            <line
              key={`v-${col.key}`}
              x1={col.x}
              y1={contentTopY + tableHeaderH}
              x2={col.x}
              y2={contentTopY + matrixH}
              stroke={palette.subtleLineStroke}
              strokeWidth={0.55}
            />
          ))}

          {showWaterTracker ? (
            <line
              x1={waterColX}
              y1={contentTopY + tableHeaderH}
              x2={waterColX}
              y2={contentTopY + matrixH}
              stroke={palette.subtleLineStroke}
              strokeWidth={0.55}
            />
          ) : null}
        </g>

        {/* ========================= BOTTOM UTILITY ZONE ========================= */}
        {hasBottomZone ? (
          <g>
            {/* Grocery List (2-column checklist, 14 slots) */}
            {showGroceryList ? (
              <g>
                <text
                  x={innerX}
                  y={bottomY + 13}
                  fill={palette.headingFill}
                  fontFamily={palette.titleFont}
                  fontSize={10.5}
                  fontWeight={700}
                  dominantBaseline="alphabetic"
                >
                  Grocery List
                </text>
                <text
                  x={innerX + groceryW}
                  y={bottomY + 13}
                  fill={palette.mutedTextFill}
                  fontFamily={palette.bodyFont}
                  fontSize={7.4}
                  fontWeight={400}
                  textAnchor="end"
                  dominantBaseline="alphabetic"
                >
                  {groceryItems.length > 0
                    ? `${groceryItems.length} of ${MAX_GROCERY_ITEMS} items`
                    : 'Check off as you shop'}
                </text>
                <line
                  x1={innerX}
                  y1={bottomY + bottomHeaderH}
                  x2={innerX + groceryW}
                  y2={bottomY + bottomHeaderH}
                  stroke={palette.primaryRuleStroke}
                  strokeWidth={0.85}
                />

                {[0, 1].map((subColIdx) => {
                  const subColGap = 14;
                  const subColW = (groceryW - subColGap) / 2;
                  const subColX = innerX + subColIdx * (subColW + subColGap);

                  return Array.from({ length: bottomRowCount }, (_, rIdx) => {
                    const itemIndex = subColIdx * bottomRowCount + rIdx;
                    const itemText = groceryItems[itemIndex] ?? '';
                    const lineY = bottomBodyY + (rIdx + 1) * bottomRowH - 3;
                    const boxSize = 7.5;
                    const boxY = lineY - boxSize + 0.5;
                    const truncatedItem = itemText
                      ? truncateToWidthPt(
                          itemText,
                          subColW - boxSize - 10,
                          8.2,
                          palette.isBodySerif
                        )
                      : '';

                    return (
                      <g key={`g-${itemIndex}`}>
                        <rect
                          x={subColX + 1}
                          y={boxY}
                          width={boxSize}
                          height={boxSize}
                          rx={1.2}
                          fill="none"
                          stroke={palette.checkboxStroke}
                          strokeWidth={0.75}
                        />
                        {truncatedItem ? (
                          <text
                            x={subColX + boxSize + 7}
                            y={lineY - 1.2}
                            fill={palette.bodyTextFill}
                            fontFamily={palette.bodyFont}
                            fontSize={8.2}
                            fontWeight={400}
                            dominantBaseline="alphabetic"
                          >
                            {truncatedItem}
                          </text>
                        ) : null}
                        <line
                          x1={subColX + boxSize + 6}
                          y1={lineY + 1.5}
                          x2={subColX + subColW}
                          y2={lineY + 1.5}
                          stroke={palette.gridStroke}
                          strokeWidth={0.5}
                        />
                      </g>
                    );
                  });
                })}
              </g>
            ) : null}

            {/* Prep & Kitchen Notes (7 ruled lines aligned with Grocery List) */}
            {showPrepNotes ? (
              <g>
                <text
                  x={notesX}
                  y={bottomY + 13}
                  fill={palette.headingFill}
                  fontFamily={palette.titleFont}
                  fontSize={10.5}
                  fontWeight={700}
                  dominantBaseline="alphabetic"
                >
                  Prep &amp; Kitchen Notes
                </text>
                <line
                  x1={notesX}
                  y1={bottomY + bottomHeaderH}
                  x2={notesX + notesW}
                  y2={bottomY + bottomHeaderH}
                  stroke={palette.primaryRuleStroke}
                  strokeWidth={0.85}
                />

                {Array.from({ length: bottomRowCount }, (_, rIdx) => {
                  const lineY = bottomBodyY + (rIdx + 1) * bottomRowH - 3;
                  const noteLine = wrappedPrepNotes[rIdx] ?? '';

                  return (
                    <g key={`note-${rIdx}`}>
                      {noteLine ? (
                        <text
                          x={notesX + 2}
                          y={lineY - 1.5}
                          fill={palette.bodyTextFill}
                          fontFamily={palette.bodyFont}
                          fontSize={8.3}
                          fontWeight={400}
                          dominantBaseline="alphabetic"
                        >
                          {noteLine}
                        </text>
                      ) : null}
                      <line
                        x1={notesX}
                        y1={lineY + 1.5}
                        x2={notesX + notesW}
                        y2={lineY + 1.5}
                        stroke={palette.gridStroke}
                        strokeWidth={0.5}
                      />
                    </g>
                  );
                })}
              </g>
            ) : null}
          </g>
        ) : null}

        {/* ========================= FOOTER ZONE ========================= */}
        {themeId === 'classic-serif' ? (
          <line
            x1={innerX}
            y1={footerTopY - 2}
            x2={innerX + innerW}
            y2={footerTopY - 2}
            stroke={palette.secondaryRuleStroke}
            strokeWidth={0.6}
          />
        ) : null}

        <text
          x={innerX}
          y={footerBaselineY}
          fill={palette.mutedTextFill}
          fontFamily={palette.metaFont}
          fontSize={7.4}
          fontWeight={400}
          dominantBaseline="alphabetic"
        >
          {`${weekRangeLabel} · One-Week Meal Plan`}
        </text>

        {showFreeWatermark ? (
          <text
            x={centerX}
            y={footerBaselineY}
            fill="#9CA3AF"
            fontFamily={palette.bodyFont}
            fontSize={7.8}
            fontWeight={400}
            letterSpacing={0.35}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            PrintReadyTool.com
          </text>
        ) : null}

        <text
          x={innerX + innerW}
          y={footerBaselineY}
          fill={palette.mutedTextFill}
          fontFamily={palette.metaFont}
          fontSize={7.4}
          fontWeight={400}
          textAnchor="end"
          dominantBaseline="alphabetic"
        >
          {`${paper.shortLabel} (${widthPt} × ${heightPt} pt)`}
        </text>
      </svg>
    </div>
  );
}
