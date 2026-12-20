# Путь новичка: план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** больше новичков доходит до первого выученного слова: пять правок заставки, главной, «Говори» и порядка тем.

**Architecture:** только приложение (`apps/web`) и общий список событий (`packages/shared`); сервер, база и правила очков не меняются. Заставка живёт вне `App`, поэтому выбор пути передаётся через маленький модуль-хранилище, который читает главная.

**Tech Stack:** React + TypeScript + Tailwind, vitest, сквозные тесты Playwright (`tools/e2e-*.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-20-newcomer-path-design.md`

## Global Constraints

- Правило «слово без „Говори“ не засчитывается» и очки от 16.12 не меняются.
- Цвета только токенами из `apps/web/src/index.css`; новые кнопки через `Button` (метки схем `key`, `skin-*`).
- Импорт `@milav/content` в `apps/web/src` запрещён; порядок тем задаётся в приложении по `topicId`.
- Каждая правка проходит `npm run check` и сквозные тесты до пуша; пуш в `main`, код и документы одним пушем.
- Тексты кнопок и плашек — дословно из дизайна.

## Review Focus

- Вернувшийся ученик на новом устройстве выбирает путь на заставке: открывается главная, урок не открывается (тест `pendingFirstStep` + Task 3).
- Ученик с начатым уроком «Время» после перестановки тем: «Продолжить» ведёт в начатый урок, а не в «Привет и пока» (тест в `resume.test.ts`, Task 5).
- Хранилище устройства недоступно: плашка первого шага не показывается каждый раз и ничего не падает (тест `firstStep.test.ts`, Task 2).
- «Уменьшить движение»: последний слайд с кнопками виден и нажимается (e2e-splash, Task 3).
- Викторина без микрофона: на приглашении кнопка с подписью «Пропустить (засчитается как ошибка)» (Task 1, e2e-lesson или юнит).

---

### Task 1: «Говори» можно отложить сразу

**Files:** Modify `apps/web/src/components/MicNotice.tsx`, `apps/web/src/components/SpeakRecorder.tsx`, `packages/shared/src/telemetry.ts`; Test: `tools/e2e-lesson.mjs` (или новый шаг в нём).

**Interfaces:** `MicAsk({ onAllow, busy, onSkip, skipLabel, skipHint? })`; событие `speak_later` в `CLIENT_EVENTS` (detail `study` | `quiz`).

- [x] `MicAsk`: под «Разрешить микрофон» кнопка `variant="ghost"`, `data-testid="speak-later"`, подпись `skipLabel`; под ней `skipHint`, если задан.
- [x] `SpeakRecorder`: в уроке `skipLabel` для приглашения «Не сейчас, к следующему шагу», `skipHint` «Слово засчитается, когда вернётесь к „Говори“»; в викторине прежняя подпись без подсказки. По нажатию `reportEvent("speak_later", mode)` и `onGiveUp()`.
- [x] Сквозная проверка: новичок, первое слово, «Слушай» → на приглашении нажать `speak-later` → открыт этап «Пиши», вкладка «Говори» не отмечена.
- [x] `npm run check`, коммит.

### Task 2: первый шаг виден

**Files:** Create `apps/web/src/lib/firstStep.ts`, `apps/web/src/lib/firstStep.test.ts`, `apps/web/src/components/FirstStepToast.tsx`; Modify `apps/web/src/screens/Study.tsx`.

**Interfaces:** `shouldCelebrateFirstStep(input: { points: number; stagesBefore: number; seen: boolean }): boolean`; `firstStepSeen(): boolean` (без хранилища `true`); `markFirstStepSeen(): void`; `firstStepText(letter: boolean): string`.

- [x] Тесты: показываем только при `points === 0 && stagesBefore === 0 && !seen`; без хранилища `firstStepSeen()` возвращает `true`; тексты «Первый шаг сделан! Ещё три шага, и слово ваше» / «…Ещё два шага, и буква ваша».
- [x] `Study.saveStage`: до запроса посчитать пройденные этапы по всему уроку; после успешного первого этапа показать `FirstStepToast` (конфетти `lib/confetti.ts`, вид как у `PlayToast`, `data-testid="first-step"`), отметить на устройстве.
- [x] `npm run check`, коммит.

### Task 3: выбор пути на последнем слайде, заставка 4 слайда

**Files:** Create `apps/web/src/lib/firstChoice.ts` (+ тест); Modify `apps/web/src/lib/splash.ts` (+ тест), `apps/web/src/components/Splash.tsx`, `apps/web/src/index.css`, `apps/web/src/screens/Home.tsx`, `tools/e2e-splash.mjs`, `tools/news-shots/scenarios.ts` (если сценарий заставки ждёт её ухода).

**Interfaces:** `setFirstChoice(kind: "alphabet" | "words"): void`; `takeFirstChoice(): "alphabet" | "words" | null` (читает и стирает); `FULL_DURATIONS = [3000, 3200, 3400]` (времена слайдов до последнего), `FULL_SLIDES = 4`.

- [x] Убрать слайд «От пешки до короля» и его стили; точек 4.
- [x] Последний слайд: кнопки `data-testid="splash-alphabet"` («Начать с алфавита») и `splash-words` («Уже знаю буквы — к словам»); нажатие: `setFirstChoice`, раскрытие приложения; таймера у последнего слайда нет; нажатие мимо и «Пропустить» — как раньше.
- [x] `Home`: когда прогресс загружен, `takeFirstChoice()`; если есть `steps` — `reportEvent("first_steps", kind)`, `reveal`, `onOpen(steps[kind])`; иначе ничего.
- [x] e2e-splash: 4 слайда, последний не уходит сам 4 с; `splash-words` у новичка открывает урок; у ученика с прогрессом — главную.
- [x] `npm run check`, коммит.

### Task 4: «шалом» первым

**Files:** Modify `apps/web/src/lib/resume.ts` (+ тест), `apps/web/src/screens/Home.tsx`; сквозные тесты, которые ждут первым уроком слов `adverbs-1`.

**Interfaces:** `FIRST_TOPICS: Record<string, readonly string[]> = { basics: ["phrases"] }`; `orderTopics<T extends { topicId: string }>(section: string, topics: readonly T[]): T[]`; `ResumeLesson` получает `topicId`.

- [x] Тесты: в «Основе» `phrases` перед `adverbs`; `firstSteps(...).words === "phrases-1"` на манифесте; начатый `adverbs-1` остаётся местом «Продолжить».
- [x] `orderLessons` и `Home.topicsOf` используют `orderTopics`.
- [x] `E2E_LESSON=phrases-1 node tools/e2e-lesson.mjs`, `e2e-alphabet`, `e2e-home`; `npm run check`, коммит.

### Task 5: документы, новинка, выпуск

- [x] `docs/SPEC.md` (заставка, новичок на главной, «Говори»), `docs/CHANGELOG.md`, `CLAUDE.md` («Сейчас», сводка вопросов), `docs/QUESTIONS.md` (уточнение к 148; новые: проверка на телефоне, очки за первый шаг, тур), `docs/QA-PHONE.md`.
- [x] Новинка в `NEWS` + сценарий съёмки + `npm run news:shots -- <id>`.
- [x] Пуш, `node tools/wait-deploy.mjs`, затем `--e2e`.
