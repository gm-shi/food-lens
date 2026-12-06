# 食记 · Food Lens

A small, calm food diary for a few people in New South Wales, Australia, with two modes that share one set of records: **pregnancy** (the original) and **health** (everyday health and fitness for adults). Pick a photo of your meal, or describe it in a sentence, and get an estimate of energy and 16 nutrients. If something was recognised wrongly, tap the name to correct it (nutrients are re-estimated for the new name), add a missing item, adjust the amount (grams, or millilitres for drinks), and edit a saved meal later. A meal can be logged to an earlier day and time, so yesterday's forgotten dinner can still be added. The home screen shows today's intake against Australian pregnancy targets, a daily "how I feel" note, your supplements (set up by photographing the label), any food-safety notes for what you ate, and three ideas for the meal coming up (breakfast, lunch, a snack or dinner, by the time of day) picked from your week's gaps and how you feel. History has a weekly summary (intake against targets, weight, mood, and a short written round-up with focus points for the next week) and a month calendar to jump to any day; any day there has a + to add a meal to it. A weight tab tracks gain against the recommended range. An optional gestational-diabetes mode shows carbohydrate per meal against the limits your dietitian gives you. Everything is stored on the phone; nothing is logged anywhere else. Chinese and English.

**Modes.** Settings → Mode switches between the two at any time (it is also the first question when the app is set up). Meals, weights, supplements and notes are the same diary in both; the mode only decides what is shown and suggested:

| | Pregnancy | Health |
|---|---|---|
| Profile | due date, age, height, pre-pregnancy weight, activity | sex, age, height, activity, goal (lose fat / maintain / build muscle); weight is the latest entry on the Weight tab |
| Daily energy | Schofield BMR on pre-pregnancy weight × activity, plus the trimester addition | Schofield BMR on current weight × activity (the NHMRC estimated energy requirement), adjusted for the goal |
| Nutrients shown | protein, fibre, calcium, iron, folate, iodine, omega-3, vitamins A, C, D, caffeine | the same, by sex and age band, plus saturated fat, sugars and sodium to stay under, and the share of energy from protein, carbohydrate and fat |
| Also | week and trimester, food-safety notes, weight-gain range, gestational-diabetes mode | BMI and the healthy weight range for your height |
| Suggestions and weekly summary | pregnancy helper | general health helper that follows the goal |

**Water.** Today has a water card in both modes, side by side with the “How I feel” card: tap +250 or +500 for plain water, or type any other amount in ml (Undo takes the last entry back), and every drink logged with a meal (milk, tea, coffee, juice, a soup served to be drunk) is added automatically, because the official figure is for all fluids. A liquid that is not drunk does not count: the analysis marks each item as a drink or not, so a hot pot soup base, a sauce or a dressing is left out, and the “Drink” switch on an item in the meal editor corrects a wrong call either way. The bar runs against the NHMRC adequate intake for fluids, which can be changed under Settings → Nutrition targets. The weekly card shows the daily average, counted from the first day the water button was used (earlier days could not record water, so they are left out, and the helper is told nothing about fluids until then).

**Several photos at once.** The photo picker takes up to 10 photos. One photo goes straight to the result screen as before; with several, the app asks what they are. *One meal*: all the photos are analysed together into one entry (dishes shot one by one, or the same table from several angles). *Separate meals*: each photo is analysed by itself and listed as it finishes; remove any you do not want and save the rest together. Each of those meals is placed at the time its photo was taken (read from the photo itself), or now when the photo carries no time.

Energy can be shown in kJ or kcal (Settings → Energy unit; kJ by default in health mode, kcal in pregnancy mode). Meals always store kcal, so switching never changes saved data. Pregnancy food-safety notes are worked out for every meal and kept with it, and shown in pregnancy mode only. Meals logged before saturated fat, sugars and sodium were added have no value for those three; the app says so instead of counting them as zero.

**Not medical advice.** Targets are population reference values (for pregnancy, or for healthy adults aged 19 and over who are not pregnant or breastfeeding); a doctor, midwife or dietitian may set different ones, and every target is editable in Settings. Micronutrients estimated from photos are rough; the weekly trend is what matters.

- **App**: Vite + React PWA, hosted on GitHub Pages. Data lives in the phone's IndexedDB with JSON export/import.
- **Worker**: a tiny Cloudflare Worker that holds the LLM API key and forwards one request at a time to the configured provider (DeepSeek by default; Claude or OpenAI with one config change or per request, see "Provider" below). Access is gated by a shared passcode.

## One-time setup

1. **API key** — create one for the provider you will use (console.anthropic.com, platform.openai.com or platform.deepseek.com) and set a monthly spend limit where the console offers one.
2. **Secrets file** — put the key and a passcode of your choice in `worker/.dev.vars` (gitignored). Use plain ASCII letters and digits for the passcode; it travels in an HTTP header. Only the key of the provider named by `PROVIDER` is needed; the other lines can be left out.
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   OPENAI_API_KEY=sk-...
   DEEPSEEK_API_KEY=sk-...
   APP_PASSCODE=your-passcode
   ```
3. **Cloudflare** — in `worker/`: `npx wrangler login`, then `npm run deploy` and `npm run secrets` (uploads every line of `.dev.vars` as an encrypted secret). Note the printed `*.workers.dev` URL.
4. **Worker URL** — paste that URL into `.env.production` as `VITE_WORKER_URL=...` and make sure `ALLOWED_ORIGINS` in `worker/wrangler.toml` contains your GitHub Pages origin.
5. **GitHub Pages** — create the public repo, open Settings → Pages and set Source to "GitHub Actions", then push to `main`. The workflow in `.github/workflows/deploy.yml` builds and publishes on every push (or run it from the Actions tab).

Share the site URL and the passcode with your users. On the phone, open the site in Safari or Chrome and use "Add to Home Screen"; on iPhone this also keeps the data safe from Safari's periodic cleanup.

## Development

```bash
npm install && (cd worker && npm install)
(cd worker && npm run dev)   # Worker on http://localhost:8787, reads worker/.dev.vars
npm run dev                  # App on http://localhost:5174/food-lens/
```

`npm run build` type-checks and builds the app. `cd worker && npm run typecheck` checks the Worker.

Upgrading: deploy the Worker first (`cd worker && npm run deploy`), then push to `main`. The Worker keeps a `calories` alias in its response so an older app build keeps working during the switch, and an app build that meets an older Worker simply gets no saturated fat, sugars or sodium for those meals.

## Provider

The Worker's default LLM provider is `PROVIDER` in `worker/wrangler.toml` (`[vars]`), and a request may name one of the three itself (`provider` in the JSON body; this is what an in-app model switch sends). Every route answers in the same shape whichever is active. A named provider whose key has not been uploaded answers `misconfigured` rather than quietly using another one.

In the app, Settings → AI model picks the provider for that phone (DeepSeek, Claude or GPT-6.1 Sol; DeepSeek until changed) and sends it as `provider` with every request, so `PROVIDER` only applies to requests without that field (older app builds, curl).

| `PROVIDER` | Model var (default) | Secret | How the schema-shaped answer is produced |
|---|---|---|---|
| `anthropic` | `MODEL` (`claude-sonnet-5-5`) | `ANTHROPIC_API_KEY` | Structured outputs (`output_config.format`), with the region retry that `[placement]` is there for |
| `openai` | `OPENAI_MODEL` (`gpt-6.1-sol`) | `OPENAI_API_KEY` | Responses API with a strict JSON schema (`text.format`); `store: false`, so nothing is kept on OpenAI's side |
| `deepseek` | `DEEPSEEK_MODEL` (`deepseek-flash`) | `DEEPSEEK_API_KEY` | Anthropic-compatible endpoint; the schema is offered as the only tool and the forced tool call is validated (one retry) |

`EFFORT` (`low`, `medium`, `high`) applies to photo, text and label analysis on all three (DeepSeek has no medium tier and treats `medium` as `high`); the other routes always use `low`. To make a provider available: put its key in `worker/.dev.vars`, run `npm run secrets` (change its model var if you like), then `npm run deploy`; switching between available providers happens in the app's Settings, and changing `PROVIDER` only moves the fallback. Locally, `npx wrangler dev --var PROVIDER:openai` tries another fallback without editing the file. DeepSeek processes the photos and text it receives on servers in mainland China, so choose it with that in mind.

## Reference values

Targets come from the Australian sources below and live in `src/lib/nrv.ts`; the Worker's food-safety notes follow NSW Health and FSANZ pregnancy advice.

- NHMRC Nutrient Reference Values for Australia and New Zealand, pregnancy 19-50 y (eatforhealth.gov.au/nutrient-reference-values/nutrients/…): protein 60 g (46 g in trimester 1), fibre 28 g, calcium 1000 mg, iron 27 mg, folate 600 µg DFE, vitamin C 60 mg, vitamin A 800 µg RE, iodine 220 µg, vitamin D 5 µg, long-chain omega-3 115 mg; energy from Schofield BMR on pre-pregnancy weight (the 18-30 equation up to age 30, as the NRV table's 19-30 band, then the 30-60 one) × physical activity level, plus 1.4 MJ/day in trimester 2 and 1.9 MJ/day in trimester 3.
- Australian Pregnancy Care Guidelines (weight and BMI chapter, after IOM 2009) and NSW Health: gestational weight gain by pre-pregnancy BMI, 0.5-2 kg in the first trimester.
- NSW Health and Eat for Health "Healthy eating during your pregnancy": caffeine 200 mg/day or less, food-group advice.
- NHMRC NRV "Water" (eatforhealth.gov.au/nutrient-reference-values/nutrients/water): fluids in pregnancy, 19-50 y, AI 2.3 L/day (about 9 cups), "including plain water, milk and other drinks". Read on the page 2026-12-06.
- Food Standards Australia New Zealand (foodstandards.gov.au/consumer/safety/listeria and the mercury-in-fish advice) and the NSW Health listeriosis fact sheet: the foods behind the safety notes.

All values were checked against those pages on 2026-10-14.

### Health mode

Values for adults who are not pregnant or breastfeeding live in `src/lib/nrvHealth.ts` (the arithmetic is in `src/lib/targets.ts`). Each figure was read on the official page and re-checked by a second reader on 2026-12-03.

- **Energy** — NHMRC NRV "Dietary energy" (eatforhealth.gov.au/nutrient-reference-values/nutrients/dietary-energy): estimated energy requirement = Schofield BMR for sex, age and weight × physical activity level (1.4, 1.6, 1.8, 2.0). The chapter names the Schofield equations without printing them; the coefficients used (men 18-30 y 0.063W + 2.896, 30-60 y 0.048W + 3.653, 60+ y 0.049W + 2.459; women 0.062W + 2.036, 0.034W + 3.538, 0.038W + 2.755; MJ/day) reproduce every adult cell of its Table 3. As in that table, 51-70 y is the average of the 31-50 and over-70 results. Until sex, age and a weight are known the target is 8700 kJ, the average adult diet behind label "% daily intake" figures.
- **Goal** — "Maintain" is the figure above. "Lose fat" takes 2500 kJ a day off it: the only Australian number there is, from NHMRC's 2013 clinical guideline for overweight and obesity (recommendation 10), which NHMRC rescinded in 2019 and has not yet replaced. The app says so, never goes below BMR, and applies the deficit only once the height shows BMI is 18.5 or more (those guards are the app's own). Nobody under 18 gets a personal energy target or goal: the adult reference figures are shown instead. "Build muscle" adds 1500 kJ a day: no Australian government figure exists, so this is the app's own modest starting point. Both goals raise protein to 1.6 g/kg (Australian Institute of Sport: 1.2-1.6 g/kg in heavy training, 1.6-2.4 g/kg when losing weight while keeping muscle), held to 25% of energy, the NRVs' prudent upper level.
- **NHMRC NRVs by sex and age band** (19-30, 31-50, 51-70, over 70; eatforhealth.gov.au/nutrient-reference-values/nutrients/…): protein RDI 0.84 g/kg for men and 0.75 g/kg for women (1.07 and 0.94 over 70; 64/46 g and 81/57 g for the reference adult while no weight is logged); fibre AI 30 g men, 25 g women; calcium RDI 1000 mg, 1300 mg for women from 51 and men over 70 (UL 2500); iron RDI 8 mg men, 18 mg women to 50 then 8 mg (UL 45); folate RDI 400 µg DFE; vitamin C RDI 45 mg; vitamin A RDI 900 µg RE men, 700 women; long-chain omega-3 AI 160 mg men, 90 mg women (UL 3000); iodine RDI 150 µg (UL 1100); vitamin D AI 5 µg to 50, 10 µg at 51-70, 15 µg over 70 (UL 80).
- **Amounts to stay under** — sodium 2000 mg (NRV suggested dietary target, 2017 update); saturated fat 10% of the energy target (NRV chronic-disease chapter: saturated and trans fats together no more than 10% of energy; 37 kJ/g); caffeine 400 mg (FSANZ P1056 safety assessment for adults who are not pregnant). **Sugars** has no official Australian daily limit (the Dietary Guidelines say only "limit added sugars"), so the bar uses the label reference value for total sugars, 90 g on an 8700 kJ diet (Food Standards Code, Standard 1.2.8), scaled to the energy target and labelled "reference".
- **Fluids** — NHMRC NRV "Water" (eatforhealth.gov.au/nutrient-reference-values/nutrients/water): AI for fluids, "including plain water, milk and other drinks", 2.6 L/day for men (about 10 cups) and 2.1 L/day for women (about 8 cups) in every adult age band; 2.6 L is shown until the sex is known. Water in food comes on top and is not counted. Read on the page 2026-12-06.
- **Macronutrient balance** — acceptable ranges of 15-25% of energy from protein, 45-65% from carbohydrate and 20-35% from fat (NRV chronic-disease chapter), worked out with the Food Standards Code energy factors (17, 17 and 37 kJ/g).
- **Weight** — healthy weight is BMI 18.5-24.9 (Department of Health, health.gov.au/topics/overweight-and-obesity/bmi-and-waist), which also notes the range is generally lower for people of Asian background and higher for older people.
- **Advice in the suggestions** — Australian Dietary Guidelines (eatforhealth.gov.au), the AIS's 15-30 g of protein at each meal or snack, and the 24-hour movement guidelines for adults (health.gov.au).

## Worker routes

- `POST /analyze` — a photo (`image`, `mediaType`), several photos of one meal (`images`: up to 10 of `{ image, mediaType }`, analysed together) or a text description (`text`), plus `lang`, `note`, `trimester` → items with energy and 16 nutrients, a summary and pregnancy safety notes. The same in both modes: the app decides what to show.
- `POST /label` — a photo of a supplement or food label → per-daily-dose amounts, name and dose.
- `POST /item` — one food name and a weight → that item's nutrients (used when correcting or adding an item).
- `POST /recommend` — the meal slot (`breakfast`, `lunch`, `snack`, `dinner`; derived from `hour` when absent), 7-day averages, today's totals, targets, meals, mood and gestational-diabetes limits → three ideas for that meal with reasons. Fetched once per slot and mode per phone and cached. With `mode: "health"` and `health: { sex, age, goal }` the general health helper answers instead of the pregnancy one; `energyUnit` (`kJ` or `kcal`) is the unit the prompt quotes energy in. An optional `fluids: { ml, target }` tells the helper how much has been drunk today.
- `POST /weekly` — one Monday-to-Sunday week: averages over the logged days against targets, the previous week's averages, weight at the start and end, mood, safety notes → a headline, a two-to-three-sentence summary and two or three focus points. Written once per finished week per phone (on request for the current week) and cached. Takes the same `mode`, `health` and `energyUnit` fields as `/recommend`, and an optional `fluids: { avg, target }`.

All routes need the `x-app-passcode` header and an allowed `Origin`. An optional `provider` field in the body (`anthropic`, `openai` or `deepseek`) overrides the Worker's default `PROVIDER` for that request.

## Costs

Token counts (input / output) measured on the Worker's routes on 2026-10-25; output includes the model's reasoning where the provider counts it. The photo was a 640 px test image: the app's 1,024 px photos add roughly 750 input tokens on OpenAI, and DeepSeek caps an image at 1,024 tokens. Prices are from developers.openai.com/api/docs/pricing and api-docs.deepseek.com/quick_start/pricing on the same day.

| `PROVIDER` / model | Price per 1M tokens (in / out) | Photo (`/analyze`) | Text (`/analyze`) | Item, meal ideas, weekly summary, label |
|---|---|---|---|---|
| `anthropic` / Claude Sonnet 5.5 | see platform.claude.com | about 2,800 / 800, around $0.01 | similar | about 1,100 / 130, 1,500 / 230 and 1,600 / 300; a few cents a day |
| `openai` / `gpt-6.1-sol` | $2 / $10 | 1,676 / 477 measured, about 2,400 / 500 at 1,024 px: around $0.01 | 1,222 / 736, around $0.01 | 900–1,250 / 100–230 each, around $0.003–0.005 |
| `openai` / `gpt-6-luna` (set `OPENAI_MODEL`) | $0.10 / $0.50 | not measured; at the same token counts around $0.0005 | | |
| `deepseek` / `deepseek-flash` | $0.15 / $0.60 off-peak, double at peak | 1,882 / 1,296 (thinking included), around $0.001 off-peak | 1,400 (mostly cache hits) / 840, around $0.0006 | 1,300–1,500 / 300–600 each, around $0.0005 |

DeepSeek bills the repeated system prompt as a cache hit ($0.003 per 1M), and its peak hours are 01:00–04:00 and 06:00–10:00 UTC on weekdays (lunch and dinner time in Sydney); weekends, Chinese public holidays and all other hours are off-peak. `EFFORT` and the models are set in `worker/wrangler.toml`.
