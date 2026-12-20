# Тур для новичков, вариант В: план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** новичок узнаёт устройство приложения подсказками по ходу, а справку можно открыть в любой момент.

**Architecture:** только приложение: правила показа и отметки в `lib/hints.ts`, карточка `Hint`, лист `Guide` на готовом `Overlay`; сервер и база не меняются, кроме имени события в общем списке.

**Tech Stack:** React + TypeScript + Tailwind, vitest, сквозные тесты Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-newcomer-tour-design.md`

## Global Constraints

- Подсказка не сдвигает кнопки первого упражнения и ничего не перекрывает.
- Каждая подсказка один раз на устройство (`milav:hint:<id>`); без хранилища подсказок нет.
- Числа в текстах только из общих констант (`QUIZ_SIZE`, `PASS_SCORE`, очки, `REPEAT_INTERVALS`).
- Цвета токенами, кнопки через `Button`.

## Review Focus

- Опытный ученик (очков 60 и больше): подсказки на главной нет (e2e-guide).
- Хранилище недоступно: подсказок нет, ничего не падает (hints.test.ts).
- Первое слово засчитано не в приложении (очки уже есть): «Очки и статус» не показывается (hints.test.ts, `pointsBefore`).
- 360 px: главная с подсказкой и справка без прокрутки вбок (e2e-guide).
- Повторение или таблица лидеров выключены: справка не упоминает выключенное (`features`).

---

### Task 1: правила и отметки

**Files:** Create `apps/web/src/lib/hints.ts`, `apps/web/src/lib/hints.test.ts`.

**Interfaces:** `HintId = "stages" | "points" | "home"`; `hintSeen(id)`, `markHintSeen(id)`; `showStagesHint({ points, seen })`; `showPointsHint({ pointsBefore, awarded, seen })`; `showHomeHint({ newcomer, points, seen })`; `HOME_HINT_MAX_POINTS = 60`.

- [x] Тесты условий показа и отметок, затем реализация.

### Task 2: карточка, справка и размещение

**Files:** Create `apps/web/src/components/Hint.tsx`, `apps/web/src/components/Guide.tsx`; Modify `screens/Study.tsx`, `screens/Home.tsx`, `screens/Settings.tsx`, `packages/shared/src/telemetry.ts` (`guide_open`).

**Interfaces:** `Hint({ id, title, children, onClose, more? })`, `data-testid="hint-<id>"`, кнопки `hint-<id>-ok` и `hint-<id>-more`; `Guide({ features, onClose })`, `data-testid="guide"`, `guide-close`; кнопка `open-guide` первой в «Настройках».

- [x] Урок: `stages` под кнопками этапа, `points` на экране «Слово пройдено».
- [x] Главная: `home` первой карточкой, «Подробнее» открывает справку.
- [x] «Настройки»: кнопка «Как устроено приложение».

### Task 3: проверки, документы, выпуск

- [x] `tools/e2e-guide.mjs` в группе `features`; проверка в `e2e-lesson`, что подсказка стоит под кнопками этапа.
- [x] Документы, новинка `2026-12-20-guide` со снимком, пуш, ожидание выкладки и сквозного теста.
