import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Eraser, Loader2, Lock, Sparkles } from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { MealPlanCanvas } from './components/MealPlanCanvas';
import type { HostContext, HostTier, PaperSize, ToastNotice } from './types/print';
import {
  DEFAULT_HOST_CONTEXT,
  EXPORT_FALLBACK_TIMEOUT_MS,
  PAPER_CONFIGS,
  createExportRequestId,
  exportSvgStream,
  formatBytes,
  hasReceivedHostInit,
  isStandaloneWindow,
  subscribeExportComplete,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';
import {
  DAY_META_BY_ID,
  DEFAULT_FORM_STATE,
  GROCERY_TEXT_MAX_LEN,
  MAX_GROCERY_ITEMS,
  MEAL_CELL_MAX_LEN,
  PREP_NOTES_MAX_LEN,
  SAMPLE_GROCERY_ITEMS_TEXT,
  SAMPLE_PREP_NOTES,
  SUBTITLE_MAX_LEN,
  THEME_OPTIONS,
  TITLE_MAX_LEN,
  TOOL_SLUG,
  TOOL_SUBTITLE,
  TOOL_TITLE,
  WEEK_OF_MAX_LEN,
  countFilledMealSlots,
  createEmptyWeeklyMeals,
  createSampleWeeklyMeals,
  dayHasEntries,
  getOrderedDays,
  parseGroceryItems,
  sanitizeMealPlanFormState,
  type DayId,
  type EditorTab,
  type MealPlanFormState,
  type MealSlotKey,
  type WeekStart,
} from './data/mealPlanPresets';

const FORM_STORAGE_KEY = buildStorageKey(TOOL_SLUG, 1);
const SHEET_PAGE_COUNT = 1;

function toSafeFilename(rawTitle: string): string {
  const slug = rawTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || TOOL_SLUG}.pdf`;
}

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeMealPlanFormState
  );
  const {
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
    paperSize,
    themeId,
  } = formState;

  const pageCount = SHEET_PAGE_COUNT;

  const [activeEditorTab, setActiveEditorTab] = useState<EditorTab>('meals');
  const [activeDayId, setActiveDayId] = useState<DayId>('mon');

  const updateFormField = useCallback(
    <K extends keyof MealPlanFormState>(field: K, value: MealPlanFormState[K]) => {
      setFormState((prev) =>
        prev[field] === value ? prev : { ...prev, [field]: value }
      );
    },
    [setFormState]
  );

  const updateMealSlot = useCallback(
    (dayId: DayId, slot: MealSlotKey, value: string) => {
      setFormState((prev) => {
        if (prev.meals[dayId][slot] === value) {
          return prev;
        }
        return {
          ...prev,
          meals: {
            ...prev.meals,
            [dayId]: {
              ...prev.meals[dayId],
              [slot]: value,
            },
          },
        };
      });
    },
    [setFormState]
  );

  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const isExportingRef = useRef(false);
  const activeExportRef = useRef<{
    requestId: string;
    filename: string;
    pageCount: number;
    paperLabel: string;
  } | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const exportRafRef = useRef<number | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const clearExportPending = useCallback(() => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    if (exportRafRef.current !== null) {
      window.cancelAnimationFrame(exportRafRef.current);
      exportRafRef.current = null;
    }
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    return () => {
      clearExportPending();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearExportPending]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const finishExport = useCallback(
    (notice?: Omit<ToastNotice, 'id'>) => {
      clearExportPending();
      activeExportRef.current = null;
      isExportingRef.current = false;
      setIsExporting(false);
      if (notice) {
        showToast(notice);
      }
    },
    [clearExportPending, showToast]
  );

  useEffect(() => {
    return subscribeExportComplete((event) => {
      if (!isExportingRef.current) {
        return;
      }
      const active = activeExportRef.current;
      if (event.requestId && active?.requestId && event.requestId !== active.requestId) {
        return;
      }

      if (event.status === 'error') {
        finishExport({
          tone: 'error',
          title: 'PDF export failed',
          detail:
            event.message ?? 'Unable to generate your vector PDF. Please try again.',
        });
        return;
      }

      if (event.status === 'cancelled') {
        finishExport(
          event.message
            ? {
                tone: 'info',
                title: 'Export cancelled',
                detail: event.message,
              }
            : undefined
        );
        return;
      }

      const pageWord = active?.pageCount === 1 ? 'page' : 'pages';
      finishExport({
        tone: 'success',
        title: 'Vector PDF downloaded',
        detail:
          event.message ??
          (active
            ? `${active.filename} · ${active.pageCount} ${pageWord} · ${active.paperLabel}`
            : 'Your vector PDF is ready.'),
      });
    });
  }, [finishExport]);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const handleReset = useCallback(() => {
    setFormState(DEFAULT_FORM_STATE);
    setActiveDayId('mon');
    setActiveEditorTab('meals');
    showToast({
      tone: 'info',
      title: 'Workspace reset',
      detail: 'Restored default sample week, US Letter paper size, and Ink Saver theme.',
    });
  }, [setFormState, showToast]);

  const handleFillSample = useCallback(() => {
    setFormState((prev) => ({
      ...prev,
      meals: createSampleWeeklyMeals(),
      groceryItemsText: SAMPLE_GROCERY_ITEMS_TEXT,
      prepNotes: SAMPLE_PREP_NOTES,
    }));
    showToast({
      tone: 'info',
      title: 'Sample week loaded',
      detail: 'Filled 7 days of balanced meals, 12 grocery items, and Sunday prep notes.',
    });
  }, [setFormState, showToast]);

  const handleClearForHandwriting = useCallback(() => {
    setFormState((prev) => ({
      ...prev,
      weekOf: '',
      meals: createEmptyWeeklyMeals(),
      groceryItemsText: '',
      prepNotes: '',
    }));
    showToast({
      tone: 'info',
      title: 'Cleared for handwriting',
      detail: 'Emptied all meal slots, grocery lines, and notes for a clean blank printout.',
    });
  }, [setFormState, showToast]);

  const handleClearSingleDay = useCallback(
    (dayId: DayId) => {
      setFormState((prev) => ({
        ...prev,
        meals: {
          ...prev.meals,
          [dayId]: { breakfast: '', lunch: '', dinner: '', snacks: '' },
        },
      }));
    },
    [setFormState]
  );

  const orderedDays = useMemo(() => getOrderedDays(weekStart), [weekStart]);
  const groceryCount = useMemo(
    () => parseGroceryItems(groceryItemsText).length,
    [groceryItemsText]
  );
  const filledMealCount = useMemo(
    () => countFilledMealSlots(meals, showSnacks),
    [meals, showSnacks]
  );
  const totalMealSlots = showSnacks ? 28 : 21;

  const paper = PAPER_CONFIGS[paperSize];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';

  const handleExport = () => {
    if (isExportingRef.current) {
      return;
    }

    const requestId = createExportRequestId();
    const filename = toSafeFilename(title);
    const activePaper = paper;
    const isProTheme = activeTheme.isPro;

    isExportingRef.current = true;
    setIsExporting(true);
    activeExportRef.current = {
      requestId,
      filename,
      pageCount,
      paperLabel: activePaper.shortLabel,
    };

    exportRafRef.current = window.requestAnimationFrame(() => {
      exportRafRef.current = window.requestAnimationFrame(() => {
        exportRafRef.current = null;
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        let result;
        try {
          const activeRefs = svgRefs.current.slice(0, pageCount);
          result = exportSvgStream(activeRefs, {
            pageSize: activePaper.id,
            widthPt: activePaper.widthPt,
            heightPt: activePaper.heightPt,
            filename,
            isProTheme,
            requestId,
          });
        } catch {
          finishExport({
            tone: 'error',
            title: 'PDF export failed',
            detail: 'Unable to serialize vector sheets for export. Please try again.',
          });
          return;
        }

        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        if (result.pageCount === 0) {
          finishExport({
            tone: 'error',
            title: 'No printable vector sheets found',
            detail: 'Unable to serialize SVG stream from the preview stage.',
          });
          return;
        }

        const sizeLabel = formatBytes(result.totalBytes);
        const proFlag = isProTheme ? 'Pro theme' : 'Free theme';
        const pageWord = result.pageCount === 1 ? 'page' : 'pages';

        const shouldUseDevPdfDownload =
          import.meta.env.DEV &&
          (result.mode === 'standalone' ||
            (result.mode === 'iframe' && !hasReceivedHostInit()));

        if (import.meta.env.DEV && shouldUseDevPdfDownload) {
          void (async () => {
            try {
              const { exportDevVectorPdf } = await import('./utils/devPdfExport');
              const pdfResult = await exportDevVectorPdf(result.payload);
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'success',
                title: 'Vector PDF downloaded',
                detail: `${pdfResult.filename} · ${pdfResult.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${formatBytes(pdfResult.pdfBytes)}`,
              });
            } catch {
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'error',
                title: 'PDF export failed',
                detail: 'Unable to compile your vector PDF in dev mode. Please try again.',
              });
            }
          })();
          return;
        }

        if (result.mode === 'standalone') {
          const completeStandalone = () => {
            finishExport({
              tone: 'success',
              title: 'Vector SVG stream generated',
              detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${proFlag} · ${sizeLabel}`,
            });
          };

          const handleAfterPrint = () => {
            completeStandalone();
          };
          window.addEventListener('afterprint', handleAfterPrint, { once: true });
          afterPrintCleanupRef.current = () => {
            window.removeEventListener('afterprint', handleAfterPrint);
          };

          if (typeof window.print === 'function') {
            window.print();
          }

          exportTimerRef.current = window.setTimeout(() => {
            completeStandalone();
          }, 500);
          return;
        }

        const bridgeTitle =
          result.mode === 'iframe'
            ? 'Sent to PrintReady host'
            : result.mode === 'android'
              ? 'Sent to Android print bridge'
              : 'Sent to iOS print bridge';

        exportTimerRef.current = window.setTimeout(() => {
          finishExport({
            tone: 'info',
            title: bridgeTitle,
            detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${sizeLabel}`,
          });
        }, EXPORT_FALLBACK_TIMEOUT_MS);
      });
    });
  };

  const headerActions = (
    <>
      <span className="text-xs font-medium text-slate-500 sm:hidden">Paper Size</span>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {showDevTierToggle ? (
          <div
            role="group"
            aria-label="Simulate host tier"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
          >
            {(['free', 'pro'] as const).map((tierValue) => {
              const active = effectiveTier === tierValue;
              return (
                <button
                  key={tierValue}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDevTierOverride(tierValue)}
                  className={`min-h-[28px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tierValue}
                </button>
              );
            })}
          </div>
        ) : null}

        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
        >
          {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
            const cfg = PAPER_CONFIGS[sizeKey];
            const isSelected = paperSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFormField('paperSize', sizeKey)}
                className={`min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      aria-busy={isExporting}
      className="w-full lg:w-auto lg:min-w-[204px] min-h-[42px] lg:min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-900/75 disabled:text-white/90 disabled:hover:bg-slate-900/75 disabled:cursor-not-allowed shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 text-slate-200 shrink-0 animate-spin" aria-hidden="true" />
      ) : showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">
        {isExporting ? 'Generating PDF...' : 'Download Vector PDF'}
      </span>
    </button>
  );

  const activeDayMeta = DAY_META_BY_ID[activeDayId];
  const activeDayMeals = meals[activeDayId];

  const sectionToggleOptions: Array<{
    key: 'showSnacks' | 'showWaterTracker' | 'showGroceryList' | 'showPrepNotes';
    label: string;
    detail: string;
    checked: boolean;
  }> = [
    {
      key: 'showSnacks',
      label: 'Snacks column',
      detail: '4th meal slot',
      checked: showSnacks,
    },
    {
      key: 'showWaterTracker',
      label: 'Water tracker',
      detail: '8 cups per day',
      checked: showWaterTracker,
    },
    {
      key: 'showGroceryList',
      label: 'Grocery list',
      detail: '14 checkboxes',
      checked: showGroceryList,
    },
    {
      key: 'showPrepNotes',
      label: 'Prep notes',
      detail: 'Ruled lines',
      checked: showPrepNotes,
    },
  ];

  const mealInputFields: Array<{
    slot: MealSlotKey;
    label: string;
    placeholder: string;
  }> = [
    { slot: 'breakfast', label: 'Breakfast', placeholder: 'e.g. Oatmeal with berries & walnuts' },
    { slot: 'lunch', label: 'Lunch', placeholder: 'e.g. Turkey avocado wrap & apple' },
    { slot: 'dinner', label: 'Dinner', placeholder: 'e.g. Roast chicken & steamed broccoli' },
    ...(showSnacks
      ? [{ slot: 'snacks' as const, label: 'Snacks', placeholder: 'e.g. Almonds & pear' }]
      : []),
  ];

  const controls = (
    <>
      {/* 1. Plan Header & Week */}
      <section aria-labelledby="section-header" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-header" className="text-xs font-semibold text-slate-900">
            1. Plan Header &amp; Week
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sheet-title" className="text-xs font-medium text-slate-700">
              Sheet Title
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {title.length}/{TITLE_MAX_LEN}
            </span>
          </div>
          <input
            id="sheet-title"
            type="text"
            value={title}
            maxLength={TITLE_MAX_LEN}
            onChange={(e) => updateFormField('title', e.target.value)}
            placeholder="One-Week Meal Plan"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sheet-subtitle" className="text-xs font-medium text-slate-700">
              Subtitle
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {subtitle.length}/{SUBTITLE_MAX_LEN}
            </span>
          </div>
          <input
            id="sheet-subtitle"
            type="text"
            value={subtitle}
            maxLength={SUBTITLE_MAX_LEN}
            onChange={(e) => updateFormField('subtitle', e.target.value)}
            placeholder="Balanced home-cooked meals & prep"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="week-of" className="text-xs font-medium text-slate-700">
                Week Of
              </label>
              <span className="text-[11px] text-slate-400 font-mono font-tabular">
                {weekOf.length}/{WEEK_OF_MAX_LEN}
              </span>
            </div>
            <input
              id="week-of"
              type="text"
              value={weekOf}
              maxLength={WEEK_OF_MAX_LEN}
              onChange={(e) => updateFormField('weekOf', e.target.value)}
              placeholder="Blank line for pen"
              className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <span id="week-start-label" className="block text-xs font-medium text-slate-700">
              Week Starts On
            </span>
            <div
              role="group"
              aria-labelledby="week-start-label"
              className="grid grid-cols-2 gap-1 p-1 min-h-[40px] bg-slate-100 border border-slate-200 rounded-xl"
            >
              {(
                [
                  { id: 'monday', label: 'Monday' },
                  { id: 'sunday', label: 'Sunday' },
                ] as Array<{ id: WeekStart; label: string }>
              ).map((option) => {
                const isSelected = weekStart === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateFormField('weekStart', option.id)}
                    className={`rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                      isSelected
                        ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 2. Layout Sections */}
      <section aria-labelledby="section-layout" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-layout" className="text-xs font-semibold text-slate-900">
            2. Layout Sections
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Auto-reflow grid
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {sectionToggleOptions.map((item) => (
            <button
              key={item.key}
              type="button"
              role="switch"
              aria-checked={item.checked}
              onClick={() => updateFormField(item.key, !item.checked)}
              className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                item.checked
                  ? 'border-slate-900 bg-slate-50/90'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
              }`}
            >
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-slate-900 truncate">
                  {item.label}
                </span>
                <span className="block text-[11px] text-slate-500 truncate">
                  {item.detail}
                </span>
              </div>
              <span
                aria-hidden="true"
                className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors ${
                  item.checked
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-300 text-transparent'
                }`}
              >
                <Check className="w-3 h-3" strokeWidth={2.75} />
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 3. Meals, Groceries & Notes */}
      <section aria-labelledby="section-entries" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-entries" className="text-xs font-semibold text-slate-900">
            3. Meals, Groceries &amp; Notes
          </h2>
          <span className="text-[11px] text-slate-500 font-tabular whitespace-nowrap">
            {filledMealCount}/{totalMealSlots} meals
          </span>
        </div>

        {/* Dual-mode quick preset buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleFillSample}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <Sparkles className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            <span>Fill Sample Week</span>
          </button>
          <button
            type="button"
            onClick={handleClearForHandwriting}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <Eraser className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            <span>Clear for Pen</span>
          </button>
        </div>

        {/* Content sub-tabs */}
        <div
          role="tablist"
          aria-label="Meal plan content editor"
          className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl"
        >
          {(
            [
              { id: 'meals', label: 'Meals' },
              { id: 'groceries', label: `Groceries (${groceryCount})` },
              { id: 'notes', label: 'Notes' },
            ] as Array<{ id: EditorTab; label: string }>
          ).map((tab) => {
            const isSelected = activeEditorTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveEditorTab(tab.id)}
                className={`min-h-[32px] px-2 py-1 rounded-lg text-xs font-medium font-tabular whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Meals Tab */}
        {activeEditorTab === 'meals' ? (
          <div className="space-y-3">
            {/* 7-day selector */}
            <div
              role="group"
              aria-label="Select day to edit"
              className="grid grid-cols-7 gap-1"
            >
              {orderedDays.map((day) => {
                const isSelected = activeDayId === day.id;
                const hasData = dayHasEntries(meals[day.id], showSnacks);
                return (
                  <button
                    key={day.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveDayId(day.id)}
                    className={`min-h-[36px] px-1 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex flex-col items-center justify-center gap-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <span>{day.shortLabel}</span>
                    <span
                      aria-hidden="true"
                      className={`h-0.5 w-3.5 rounded-full transition-opacity ${
                        hasData
                          ? isSelected
                            ? 'bg-white/80 opacity-100'
                            : 'bg-slate-400 opacity-100'
                          : 'opacity-0'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-xs font-semibold text-slate-800">
                {activeDayMeta.fullLabel} Meals
              </span>
              <button
                type="button"
                onClick={() => handleClearSingleDay(activeDayId)}
                className="text-[11px] font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
              >
                Clear {activeDayMeta.shortLabel}
              </button>
            </div>

            <div className="space-y-2.5">
              {mealInputFields.map((field) => {
                const val = activeDayMeals[field.slot];
                const inputId = `meal-${activeDayId}-${field.slot}`;
                return (
                  <div key={field.slot} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={inputId} className="text-xs font-medium text-slate-700">
                        {field.label}
                      </label>
                      <span className="text-[11px] text-slate-400 font-mono font-tabular">
                        {val.length}/{MEAL_CELL_MAX_LEN}
                      </span>
                    </div>
                    <input
                      id={inputId}
                      type="text"
                      value={val}
                      maxLength={MEAL_CELL_MAX_LEN}
                      onChange={(e) => updateMealSlot(activeDayId, field.slot, e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full min-h-[38px] px-3 py-1.5 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Groceries Tab */}
        {activeEditorTab === 'groceries' ? (
          <div className="space-y-2">
            {!showGroceryList ? (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-600 leading-snug">
                  Grocery list is currently hidden on the sheet.
                </p>
                <button
                  type="button"
                  onClick={() => updateFormField('showGroceryList', true)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium whitespace-nowrap shrink-0 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Show Section
                </button>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="grocery-items" className="text-xs font-medium text-slate-700">
                Items (one per line)
              </label>
              <span className="text-[11px] text-slate-400 font-mono font-tabular">
                {groceryCount}/{MAX_GROCERY_ITEMS} items
              </span>
            </div>
            <textarea
              id="grocery-items"
              rows={7}
              value={groceryItemsText}
              maxLength={GROCERY_TEXT_MAX_LEN}
              onChange={(e) => updateFormField('groceryItemsText', e.target.value)}
              placeholder={'Chicken breasts & salmon\nSpinach, broccoli & carrots\nLeave blank for handwritten checkboxes'}
              className="w-full px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors resize-y leading-relaxed"
            />
            <p className="text-[11px] text-slate-500 leading-snug">
              Up to {MAX_GROCERY_ITEMS} items print across two columns; unused slots stay blank with checkboxes for pen additions.
            </p>
          </div>
        ) : null}

        {/* Notes Tab */}
        {activeEditorTab === 'notes' ? (
          <div className="space-y-2">
            {!showPrepNotes ? (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-600 leading-snug">
                  Prep &amp; kitchen notes are currently hidden on the sheet.
                </p>
                <button
                  type="button"
                  onClick={() => updateFormField('showPrepNotes', true)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium whitespace-nowrap shrink-0 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Show Section
                </button>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="prep-notes" className="text-xs font-medium text-slate-700">
                Prep &amp; Kitchen Notes
              </label>
              <span className="text-[11px] text-slate-400 font-mono font-tabular">
                {prepNotes.length}/{PREP_NOTES_MAX_LEN}
              </span>
            </div>
            <textarea
              id="prep-notes"
              rows={5}
              value={prepNotes}
              maxLength={PREP_NOTES_MAX_LEN}
              onChange={(e) => updateFormField('prepNotes', e.target.value)}
              placeholder="Sunday batch prep, defrost reminders, or pantry items to use first..."
              className="w-full px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors resize-y leading-relaxed"
            />
            <p className="text-[11px] text-slate-500 leading-snug">
              Automatically wraps across the 7 ruled lines; leave blank to write kitchen reminders by hand.
            </p>
          </div>
        ) : null}
      </section>

      <div className="border-t border-slate-100" />

      {/* 4. Print Themes */}
      <section aria-labelledby="section-theme" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
            4. Print Themes
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Live preview
          </span>
        </div>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2.5">
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateFormField('themeId', option.id)}
                className={`w-full p-3 rounded-xl border-2 text-left transition-colors flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <div className="flex items-center gap-1">
                    {option.swatchClasses.map((bgClass, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-5 rounded-xs border border-slate-900/10 block ${bgClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const proNotice = showProLock ? (
    <div className="bg-amber-50/90 border-b border-amber-200/90 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
      <p className="leading-snug min-w-0">
        <span className="font-semibold">Pro Theme</span>
        <span aria-hidden="true" className="mx-1.5 text-amber-400">
          ·
        </span>
        <span>Free to preview, Pro required to download.</span>
      </p>
    </div>
  ) : undefined;

  const printGuide = (
    <section
      aria-labelledby="print-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <h2 id="print-guide-heading" className="text-sm font-semibold text-slate-900">
          Print &amp; Paper Guide
        </h2>
        <span className="text-[11px] text-slate-500 font-tabular">
          Recommended · 24–32 lb (90–120 gsm) matte paper
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 leading-relaxed">
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            1. Print at 100% / Actual Size
          </strong>
          Disable &ldquo;Fit to Page&rdquo; or &ldquo;Shrink to Fit&rdquo; in your PDF viewer so
          the 36 pt margins, checkboxes, and water droplets stay crisp and evenly aligned.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            2. Fridge &amp; Binder Ready
          </strong>
          Print blank sheets for handwriting with a gel pen, or laminate and mount on your fridge
          with a dry-erase marker to reuse every week.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            3. Crisp Vector Output
          </strong>
          Every rule, droplet, checkbox, and meal line exports as pure scalable vector paths so
          text stays sharp at any home inkjet or laser printer DPI.
        </div>
      </div>
    </section>
  );

  return (
    <WorkspaceLayout
      toolTitle={TOOL_TITLE}
      toolSubtitle={TOOL_SUBTITLE}
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      headerActions={headerActions}
      primaryAction={primaryAction}
      proNotice={proNotice}
      printGuide={printGuide}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <MealPlanCanvas
          title={title}
          subtitle={subtitle}
          weekOf={weekOf}
          weekStart={weekStart}
          showSnacks={showSnacks}
          showWaterTracker={showWaterTracker}
          showGroceryList={showGroceryList}
          showPrepNotes={showPrepNotes}
          meals={meals}
          groceryItemsText={groceryItemsText}
          prepNotes={prepNotes}
          paper={paper}
          themeId={themeId}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
