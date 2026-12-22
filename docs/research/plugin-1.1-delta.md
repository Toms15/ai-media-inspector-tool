# What changed in the plugin since the tool spec (1.0 → 1.1)

Input for refreshing the tool spec (#1) and its tickets (#2–#14). Facts only: decisions are left to the grilling. Written 2026-12-22 from the plugin repo, `Toms15/ai-media-inspector`, at `f5d93e1` (main, version 1.1.0, not yet published; 1.0.1 is in WordPress.org review from `release/1.0`).

Issue numbers without a repo prefix below are **plugin** issues and PRs; `tool#n` is this repo. ADRs are the plugin's (`docs/adr/` there).

## 1. The plugin now

- **Rules version 1.1** (`tests/corpus/RULES_VERSION`, `PhpDetector::RULES_VERSION`). The spec and tickets were written for 1.0.
- **34 commits** on `main` since tag `v1.0.0`. The detector and domain grew by about 3,300 lines (`git diff --stat v1.0.0..main -- src/Detection src/Domain`).
- **Corpus: 190 cases** (jpeg 69, png 91, webp 16, heic 9, avif 3, other 2), in `tests/corpus/` of the plugin repo, with its own `LICENSE`, `README.md` (the expected-result format) and `RULES_VERSION`.
- New ADRs since the spec: **0016** non-standard AI traces, **0017** provenance view and earlier rules, **0018** writing the Digital Source Type, **0019** How it works tab and Rule catalogue. ADR 0014 (this tool) is unchanged.

## 2. Detection rules added in 1.1 (all must be ported to pass the corpus)

| Area | What the plugin does now | Where (plugin) |
|---|---|---|
| AIGC label (GB 45438-2025, TC260) | XMP `TC260:AIGC`, EXIF `UserComment`, PNG text `AIGC` (tEXt/iTXt/zTXt), also AVIF and PNG `eXIf`. `Label` exactly `1` → `generated` (medium), else `review`. Past the 64 KiB cap: `Label` 1 only with a valid JSON prefix and one wrapper. | #51, PR #102; `AigcParser`, `AigcLabel` |
| Generation parameters | Also in EXIF (ComfyUI WebP/AVIF tags, `UserComment`), InvokeAI keywords, NovelAI `Software` + JSON `Comment`; 64 KiB allowance for two PNG keywords; past-the-cap acceptance rules. | #47, #85; `GenerationParameters`, `ExifParser`, `PngReader` |
| IPTC 2025.1 AI fields | `AISystemUsed`, `AISystemVersionUsed`, `AIPromptInformation`, `AIPromptWriterName` (prompt never stored). | #50, #86; `XmpParser`, `IptcOrigin` |
| Known generators | Longer list (incl. `OpenAI`, `SD.Next`, `Firefly` instead of `Adobe Firefly`); more software fields; **C2PA action `softwareAgent`** (v1 string and v2 object, max 64 actions); "one value, one AI tool": product wins over vendor. | #48, #93, #98, #99; `KnownGenerators`, `AiTools`, `C2paParser` |
| AI mentions in free text | Built-in list searched in captions/descriptions etc.; gives `review` at most; skipped fields reported as `skipped_text`. | #49, #94; `MentionSearch`, `AiMentions`, `SkippedText` |
| Declared C2PA watermark | `c2pa.watermarked*` actions and `c2pa.soft-binding` with a hard-coded copy of the C2PA algorithm list (35 watermarks, 20 fingerprints, 2026-12-14); information only, never changes the status. | #52, PR #103; `DeclaredWatermarks`; research `c2pa-declared-watermark.md` |
| `c2pa.ai-disclosure` | Now a Signal kind (`ai_disclosure`), information only. | #55, PR #104 |
| Status derivation | `StatusDerivation` and `Precedence` changed to rank the new Signals (ADR 0016's ladder). | `StatusDerivation`, `Precedence` |

## 3. The Detection result and corpus format changed

Expected-result keys now (plugin `tests/corpus/README.md` is the reference): `status`, `signals`, `tool`, `ai_tools`, `creation_date`, `c2pa` {`presence`, `readable`, `remote_manifest_uri`}, `signature_state`, `ingredient_failure`, `skipped_text`, `error`, plus the inputs `file`, `description`, `assume`.

- New Signal kinds: `aigc_label`, `iptc_ai_field`, `iptc_ai_information`, `ai_mention` (with a `field` key), `ai_disclosure`, `declared_watermark`; containers now include `png_text`, `jpeg_comment`.
- `ai_tools`: up to 32 normalised tool names (`DALL·E` → `DALL-E`, `gpt-image`/`GPT-4o` → `OpenAI`, …), separate from `tool`.
- `assume`: an **input** some cases set (an assumed Signature verifier outcome), so the runner can test signature rules without `c2patool`. The tool's v1 has no verifier: the runner must feed `assume` or skip those cases explicitly.
- Byte limits count UTF-8 bytes and never split a character; values are the plugin's stored vocabulary, not class names.

## 4. Things that are not detection but the tool spec mirrors

| Spec decision | Then (1.0) | Now (1.1) |
|---|---|---|
| 7: web page derived from `ScanPage` | Counts per Detected status, progress, filterable table, technical details, CSV | `ScanPage` now also has: "What needs attention" (#57), counts per Provenance combination (#54), the ten AI tools mentioned most (#96), a How it works tab built from a Rule catalogue (ADR 0019), earlier-rules rescan scope (#53, not relevant without persistence). Single image (`AnalysisPanel`): IPTC and C2PA rows, deciding Signal, Confirmations / Other AI traces / Other information (#55, ADR 0017). |
| 9: texts from `Wording.php` | 1.0 strings, Italian and English | About 411 strings, full Italian translation; many new wordings that must not overclaim (ADR 0017, ADR 0019). |
| 10: CLI CSV like `CsvLine` | 1.0 columns | New columns after the old ones: IPTC, C2PA, signature, AI tool, deciding Signal, confidence, Rules version (#58, #97, ADR 0017). |
| 4: no Manual choice, Effective status, Label | — | The glossary now also has **AIGC label** (distinct from the frontend Label), Provenance combination, deciding Signal, Rule catalogue, Marker writing, Marked copy, Write record. |
| — (not in spec) | — | **Marker writing** (ADR 0018, in 1.0.1): the plugin can add the IPTC Digital Source Type to a JPEG/PNG. The tool spec says nothing about writing. |
| — (not in spec) | — | **Filter hooks** for the lists (`aimi_known_generators`, `aimi_ai_mention_names`): the corpus assumes the default lists; the tool has no equivalent setting yet. |

## 5. Impact on each tool ticket

| Ticket | Still valid | Needs change |
|---|---|---|
| tool#2 scaffold | Monorepo, stack, agent docs, ADR 0001 | Corpus "as a git submodule": a submodule pins a whole repository, and the corpus is a sub-folder (`tests/corpus/`) of the plugin repo. Either the submodule is the whole plugin repo (runner points at `tests/corpus/`), or the corpus moves to its own repo. Glossary list of left-out terms (section 4). |
| tool#3 foundations | Bounded reading, sniffing, runner with a pending list | Domain types for the new Signal kinds and result keys (section 3); `Precedence`/`StatusDerivation` as in 1.1; `assume` handling; Rules version 1.1. |
| tool#4 JPEG/XMP/EXIF/IPTC | Container parsing as listed | Add AIGC (XMP, `UserComment`), IPTC 2025.1 AI fields, EXIF generation parameters, free-text mentions and `skipped_text`, longer known-generator list and `ai_tools`. Likely too big for one ticket now. |
| tool#5 PNG | As listed | Add AIGC text chunk (64 KiB, compressed variants), InvokeAI and NovelAI shapes, past-the-cap rules. |
| tool#6 WebP/ISOBMFF | As listed | AIGC in AVIF; ComfyUI EXIF tags in WebP/AVIF. |
| tool#7 C2PA | As listed | Add `softwareAgent`, declared watermark (algorithm list), `ai_disclosure` Signal, "one value, one AI tool". |
| tool#8 CLI | Walk, exit codes, `--json`, CSV escaping | CSV columns (section 4); whether the table shows Provenance / AI tools; whether the lists can be changed from the CLI. |
| tool#9 web page | Privacy, picker, progress, Playwright smoke | Which of the 1.1 views come along (section 4, decision 7). |
| tool#10 release | As listed | "Version 1.0.0 states its Rules version": now 1.1. |
| tool#11–#14 (T2–T5) | Unchanged in substance | tool#11: the verifier contract is ADR 0005 as amended by ADR 0015 (unchanged since). |

## 6. Questions for the grilling (not answered here)

1. Corpus delivery: submodule of the whole plugin repo, or a separate corpus repo (and who moves it)?
2. Port 1.1 straight away, or port 1.0 first and then 1.1? (The corpus at a pinned commit decides which; the 1.0 corpus is at plugin tag `v1.0.0`.)
3. How much of the provenance view (decision 7) goes into the web page and the CLI: rows per standard, Signal groups, What needs attention, AI tools summary, How it works?
4. CSV: same columns as the plugin 1.1?
5. Marker writing: out of scope for the tool, or a later phase?
6. Custom known-generator and mention lists: none, a CLI flag, or a config file?
7. Wording and translations: copy the plugin's strings by hand, or share them (e.g. from the plugin's `.po`)?
8. Does the T1 ticket split by Container still fit, or split by rule family (AIGC, generation parameters, mentions, C2PA) now that most new rules span several containers?
