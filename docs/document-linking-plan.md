# eOffice AI correspondence: full plan

Status: proposed, 1 January 2027. Nothing is built.

This is now the main plan for three client specifications. It replaces the earlier document-linking exploration.

| Short name | Client document |
|---|---|
| **Spec A** | eOffice – AI Draft Bot |
| **Spec B** | AI-Powered DO Letter Drafting Using Reference Letters |
| **Spec C** | AI-Based Correspondence Sorting, Project Filing & Follow-up Management |

**See it as pictures:** [workflow diagrams](ai-correspondence-diagrams.md) explain each part of this plan.

The [AI Draft Bot plan](ai-draft-bot-plan.md) still holds the detailed drafting design. Where the two differ, this document wins.

## 1. Summary

- **It is one system, not three.** All three specs need the same base: private files, readable text, links between records, a review queue and an approval trail. We build that once.
- **The project is the main grouping.** A letter has one primary project and any number of secondary ones. Matters without a project use the existing Follow-up Desk. The separate "File" record I suggested earlier is no longer needed.
- **Hosting stays as it is.** Vercel and Supabase can carry this. The additions are a background queue, vector search, private file storage and paid AI models.
- **OpenRouter is the only AI provider.** Reading scans, sorting, drafting, search and voice all go through one OpenRouter account. This was decided on 1 January 2027.
- **AI suggests first and files automatically later.** Automatic filing is switched on one category at a time, after its accuracy is measured on the office's own records.
- **Running cost should be modest.** An example month of 500 documents and 100 letters comes to roughly $135 in AI charges, plus hosting. Section 7 shows the assumptions.
- **Security work comes first.** Some current settings are not safe enough for a system that makes every document easier to find.

## 2. What the specs assume, and what exists

| Spec expects | Today | Result |
|---|---|---|
| Inward and Outward registers | Exist | Extend |
| Projects | Exist, one project per letter, no sub-projects | Extend |
| Follow-up management | Follow-up Desk with matters, logs and next dates | Reuse as the follow-up engine |
| Beneficiary Services, Daily Programme | Exist | Link to them |
| Letter Composer, Address Master | Exist | Extend, do not rewrite |
| Approval | Draft, pending verification, approved, submitted. Any composer user can call `submit` and skip approval | Enforce on the server |
| Minutes, Circulation, Grievance, Appointments, Legislative Records, Knowledge Repository, Media, Office Administration | **No such modules in the code** | Minutes is new. The rest start as categories, as Spec C section 4 allows |
| OCR engine | **None** | Read scans with an AI model through OpenRouter |
| Search by meaning | `rag-search.ts` is a stub that returns nothing | New |
| Links between letters | None. A letter is matched to its outward entry by number text only | New |
| Enclosures | Printed text only, with no file behind it | New |

### Problems to fix before building on top

1. **Public files.** Register, project, ADM, daily programme, beneficiary service and follow-up files are in a public bucket. Anyone with the link can open them.
2. **Database access.** The migrations give Supabase's public `anon` role full rights on tables such as `RegisterEntry` and `User`. The August 2026 backup shows row-level security on only four tables. The app does not send that key to browsers, but the tables rely on the key staying private. **I have not checked the live database.**
3. **Upload size.** The app allows files of 10 to 25 MB, but Vercel accepts only [4.5 MB per request](https://vercel.com/docs/functions/limitations) by default. Larger scans will fail unless the project has the beta option for bigger requests.
4. **Lost links.** Registering a letter from the composer does not save its project or follow-up matter.
5. **Number replacement bug.** When a reference number changes on save, the same digits are replaced everywhere in the letter. Changing 15 to 16 could turn 150 machines into 160.
6. **Retired AI model.** The code uses `gemini-3.5-flash`. Google has [deprecated it and sends requests to 3.6 Flash](https://aistudio.google.com/docs/deprecations), with some behaviour changes. OpenRouter lists 3.6 Flash as expiring on 28 January 2027, so the replacement should be a newer model.
7. **Broad register permission.** Access to any one of Inward, Outward or I/O Register grants all three.

## 3. Conflicts in the specs, and the proposed answer

| Topic | Conflict | Proposal |
|---|---|---|
| Automatic filing | Spec C files automatically at 90% confidence. A model's own confidence is not a measured accuracy | Start with suggestions only. Turn on automatic filing for a category after it is right at least 95% of the time on a reviewed sample |
| Scans | Spec A puts advanced Marathi OCR in Phase II. Specs B and C need scans from the start | Bring OCR forward |
| Similar letter retrieval | Spec A says Phase II. Specs B and C depend on it | Bring it forward, with the reference library |
| Confidential letters | AI must classify them, but they must not go to outside AI | Staff tick **Restricted** at upload. Restricted files are never sent out and are filed by hand |
| Statuses | Spec A has 9, Spec C has 17 and the app has 4 for letters and 6 for matters | Keep separate statuses for draft, correspondence and matter, and work out Spec C's label from them |
| "AI learns from corrections" | Could mean training a model | No model training. Corrections improve rules, examples and accuracy checks |
| Urdu | Only Spec C asks for it | Read and classify Urdu. No Urdu letters |
| Hindi letters | Spec A Phase I, but no Hindi templates or addresses exist | Deliver after Marathi and English |
| Constituency spelling | Spec A fixes अणुशक्ती नगर. Existing letters also use अणुशक्तीनगर | Confirm once, then store it as a setting |

## 4. Software architecture

```text
 Upload / scan / composer / follow-up desk
                 |
        Private document store ----------- Restricted? -> manual filing
                 |
          Background queue
                 |
   Read text -> extract details -> classify -> match project and letters
                 |
          Suggestions with reasons
            |                  |
   Automatic filing       Review queue -> staff decision
   (approved categories)       |
            |__________________|
                 |
   Projects · Registers · Follow-up · Minutes · Timeline
                 |
   Drafting: references, enclosures, style examples
                 |
   Draft -> fact check -> human approval -> outward number -> dispatch -> follow-up
```

### New shared parts

| Part | Job |
|---|---|
| **Document service** | Upload, private storage, file hash, duplicates, versions, short-lived links |
| **Processing worker** | Runs reading, extraction and matching in the background, with retries |
| **AI gateway** | The only route to OpenRouter. Applies the restricted check, masking, model choice, spending cap and usage log |
| **Matching engine** | Finds related letters and projects. Uses rules first and meaning second |
| **Suggestion service** | Stores each proposal with its reason and applies or rejects it |
| **Drafting service** | Builds letters as separate fields, checks facts and keeps versions |
| **Access service** | One check, used by lists, search, suggestions, AI and downloads |

### Matching order

1. Cited reference number, confirmed by document type and date
2. Existing reply chain or follow-up matter
3. CTS, survey, proposal or work code
4. Same project name or known alternative name
5. Same office or applicant, place and similar subject
6. Similar meaning

Exact citations may be preselected. Similar wording alone never files a letter.

### Drafting rules enforced in code

- The model returns subject, references, body, enclosures and copy-to as separate fields.
- Address, date, outward number, signature and layout always come from eOffice.
- Every number, date and amount is compared with the instructions and sources. Unsupported items go to **Verification Required**.
- Each selected document is marked reference, enclosure, both or background only. References are in date order and can be rearranged.
- Important statements link to their source page in the editor. These links never print.
- Text inside documents is treated as content, never as instructions.
- An AI draft cannot be registered until a person approves that exact version.

### Screens

| Screen | Change |
|---|---|
| Inward and outward | New fields, suggested filing, related letters, restricted tick box |
| Project | Full timeline, sub-projects, related letters, pending actions |
| Letter Composer | AI Draft panel, document picker, source view, versions |
| Follow-up Desk | Suggested dates, reminders, escalation |
| **Review queue** (new) | Approve, correct, reject and bulk actions |
| **Minutes** (new) | Upload minutes, record decisions and commitments |
| Dashboard | Counts from Spec C section 19, with real pending work kept separate |
| Admin settings (new) | Categories, thresholds, follow-up periods, salutations, drafting rules |
| Ask AI | Answers with links to the original records |

`components/letter-generation.tsx` has 11,589 lines. The AI panel is built as separate components with one connection point.

## 5. Database changes

### Existing tables

| Table | Change |
|---|---|
| `RegisterEntry` | Category, nature, filing destination, lifecycle status, priority, restricted flag, initial action, response expected, follow-up required, deadline and its source, closure trigger. `project_id` stays as the **primary** project |
| `MlaProject` | Parent project |
| `Letter` | Link to its outward entry by id, and to its approved draft version |
| `GovFollowUpMatter` | Expected response date, whether the date is official or suggested, escalation level |
| `AddressMaster` | Recipient category |
| Attachment tables | Link to the master document. Old file links stay until the move is checked |

Only category and status get defaults. Project, follow-up date and staff stay optional, as Spec C requires.

### New tables

| Group | Table | Holds |
|---|---|---|
| Documents | `OfficeDocument` | One row per file: private path, hash, type, pages, restricted flag |
| | `OfficeDocumentLink` | Where the file is used, and as what: original, draft, approved, signed or dispatched copy |
| | `DocumentExtraction` | Text by page, extracted details, method and confidence |
| | `DocumentChunk` | Text pieces with word and meaning indexes |
| Links | `RegisterEntryProject` | Secondary projects only |
| | `CorrespondenceLink` | Reply to, reminder of, refers to. Keeps the wording when the cited letter is not found |
| | `ProjectAlias` | Alternative names in Marathi and English |
| | `RecordIdentifier` | CTS, survey, proposal and work numbers |
| Decisions | `CorrespondenceClassification` | Every AI or staff decision, with reason, confidence and verifier |
| | `AiSuggestion` | Review queue items, including new projects, merges and duplicates |
| | `CorrespondenceAction` | One-time tasks with staff and deadline |
| Meetings | `MeetingMinute`, `MeetingDecision` | Minutes, decisions, commitments and who must act |
| Drafting | `LetterDraft`, `LetterDraftVersion`, `LetterDraftMessage`, `LetterDraftEvent` | Instructions, versions, chat and approval history |
| | `LetterDocument` | Files used by a draft or letter, their role, order and printed text |
| | `RecipientCategory`, `AddressSalutation` | Powers, approach and forms of address |
| | `DraftingReference` | Approved letters marked as style examples |
| Control | `AiRun` | Purpose, model, documents used, cost and user |
| | `AiSetting` | Rules, thresholds and prompt versions |
| | `AuditEvent` | Who changed, opened or approved what |

- The name `Document` is already used by the chat feature, so the new table is `OfficeDocument`.
- GRs and circulars are office documents with their own type and a search page. They need no separate register.
- One-time work goes in `CorrespondenceAction`. Continuing work goes in the existing Follow-up Desk. This prevents false pending items.
- Unlinking a project never deletes the letter. A document enclosed in an issued letter cannot be deleted.

### Extensions and rules

- Add `vector` for meaning search and `pgmq` for the queue. `pg_cron` and `pg_net` are already in use. `pg_trgm` was present in the August backup and should be added to the migrations.
- Combine word search and meaning search, as [Supabase recommends](https://supabase.com/docs/guides/ai/hybrid-search).
- Turn on row-level security for every new table, and remove `anon` rights from existing ones after testing.

### Moving existing data

1. Add new tables and optional columns. Nothing changes for users.
2. Copy files to a private bucket and compare hashes.
3. Change every screen to short-lived private links. About 32 code files use file links today.
4. Stop public access only after a full check, and keep a rollback copy for an agreed period.
5. Run suggestions on old records. Never overwrite a decision made by staff.

## 6. Infrastructure changes

| Area | Today | Change |
|---|---|---|
| App hosting | Vercel | Keep. Confirm the plan and that functions run near the Mumbai database |
| Database | Supabase, Mumbai | Keep. Add extensions and check compute size under load |
| Files | Mostly one public bucket | New private bucket, with direct upload from the browser for large scans |
| Background work | One daily scheduled job | [Supabase Queues](https://supabase.com/docs/guides/queues), started every minute by `pg_cron` through a protected app route |
| AI provider | OpenRouter for chat, Google directly for small tasks | OpenRouter for everything. Remove the direct Google connection and its key |
| AI models | GLM and Gemini | One fast model for reading and sorting, one stronger model for letters, one embedding model |
| Test environment | `e-office-staging` (Supabase, Mumbai), copied from the main database on 1 January 2027 and used by every Vercel Preview | It holds real citizen data, so limit access as for the main system |
| Monitoring | Basic logs | Failed jobs, queue delay, AI spend and accuracy alerts |
| Backups | Not confirmed | Confirm daily database backups. Add a separate copy of files, which database backups do not include |

**Why no separate server yet:** each job handles a few pages and saves its progress, which fits Vercel's [5-minute default limit](https://vercel.com/docs/functions/limitations). A separate worker is worth adding only if tests show the queue falling behind.

### OpenRouter setup

| Job | First model to test | Listed price per million tokens, in / out |
|---|---|---|
| Read scans, extract details, classify | `google/gemini-3.8-flash` | $1.50 / $7.50 (see note) |
| Draft and edit letters | `anthropic/claude-sonnet-5.6`. OpenRouter blocks `google/gemini-4-neon` for our key | $2 / $10 |
| Fact check | `google/gemini-3.8-flash` | $1.50 / $7.50 (see note) |
| Search by meaning | `google/gemini-embedding-2` | $0.20 in |
| Voice, phase 6 | An OpenRouter transcription model | Chosen in that phase |

**Price note:** OpenRouter still showed $0.75 / $3.75 for 3.8 Flash on 1 January 2027. [Google's price list](https://aistudio.google.com/docs/pricing) doubles it from that date, so I used the higher price.

The models are starting points. Phase 0 picks the final ones using the office's own Marathi letters and scans. Each has a no-retention route on [OpenRouter's current list](https://openrouter.ai/docs/features/zdr), except voice, which I have not checked.

**Settings to apply before any real document is sent**

| Setting | Why |
|---|---|
| Zero data retention required on every request, with "ZDR only" chosen | Self-serve accounts otherwise [also allow providers that keep data for abuse checks](https://openrouter.ai/docs/features/zdr) |
| `data_collection: deny` | Excludes providers that collect user data |
| Prompt logging left off | [It is off by default](https://openrouter.ai/docs/features/privacy-and-logging) |
| Allowed models and providers list | Stops a request moving to an unapproved provider |
| Monthly spending limit on the key | Requests stop at the limit |
| Separate keys for live and test | Test use cannot spend the live budget |
| `require_parameters: true` | Uses only providers that support the structured reply eOffice needs |

**Limits to know**

- **No India-only processing.** OpenRouter offers [EU or US regions, on its Business plan](https://openrouter.ai/docs/features/provider-routing). If documents must stay in India, OpenRouter cannot be used for them.
- **PDF add-ons are outside the no-retention setting.** OpenRouter's own [PDF readers](https://openrouter.ai/docs/features/multimodal/pdfs) are plugins, and its policy covers only the model request. So eOffice turns pages into images and sends those directly to the model.
- **Models retire often.** Model names stay in admin settings, and the test set is run again before each change.
- **Dedicated OCR as a fallback.** If the models misread too many Marathi scans, a specialist OCR service would need your separate approval.

## 7. Resources needed

### People

| Role | Needed for | Involvement |
|---|---|---|
| Full-stack developer (Next.js, Postgres) | All phases | Full time. A second lets sorting and drafting run in parallel |
| AI engineer | Extraction, matching, drafting, accuracy tests | Full time in phases 2, 3 and 5 |
| QA tester who reads Marathi | Every phase | Part time, more before releases |
| UI designer | Review queue, AI panel, timeline | Part time in phases 1 to 3 |
| Security and DevOps support | Storage move, access rules, backups | Phase 0, then reviews |
| **Office drafting expert** | Judges letters and wording | Regular review sessions |
| **Office records lead** | Categories, project names, review queue | Regular, most during old-record cleanup |
| **Approving authority** | Policy decisions and letter approval | At each decision point |

One person can hold more than one role. The office roles cannot be replaced by developers.

### Material from the office

- 100 to 200 approved DO letters, covering different authorities and subjects
- About 150 inward and outward letters with the correct category, project and follow-up marked by staff
- 100 scanned pages: clear, poor, handwritten, Marathi, Hindi, English and Urdu
- 10 complete project histories, to test the timeline
- Recipient powers, approved salutations and project alternative names
- Filing categories, closure rules and normal follow-up periods

### Services and running cost

| Item | Listed price | Note |
|---|---|---|
| [Supabase Pro](https://supabase.com/pricing) | From $25 a month | Includes 100 GB of files and 7 days of daily backups |
| Supabase point-in-time recovery | $100 a month per 7 days | Optional, recommended once approvals live here |
| [Vercel Pro](https://vercel.com/pricing) | $20 a month per developer seat | Includes $20 of usage credit |
| OpenRouter | By usage, plus a [5.5% fee when buying credit](https://openrouter.ai/pricing) | No markup on model prices. The Business plan charges 8% |

You may already pay for some of these. I could not see the current plans.

**Example AI cost for one month:** 500 documents of 5 pages, 100 letters with 5 AI steps each, and 300 questions.

| Work | Assumption | About |
|---|---|---|
| Read scans | 2,500 pages, 1,500 tokens in and 1,500 out per page, Gemini 3.8 Flash | $34 |
| Read and classify | 10,000 tokens in, 1,500 out per document, Gemini 3.8 Flash | $13 |
| Draft and edit | 500 steps, 20,000 in, 2,000 out, Gemini 4 Neon | $45 |
| Fact check | 500 checks, 20,000 in, 1,000 out, Gemini 3.8 Flash | $19 |
| Ask AI | 300 questions, 30,000 in, 1,000 out, Gemini 3.8 Flash | $16 |
| Meaning search index | 3.75 million tokens | $1 |
| OpenRouter fee | 5.5% | $7 |
| **Total** | | **About $135** |

- These are estimates from listed prices, before tax. The tokens per scanned page are my assumption. Marathi text may use more. Real token counts must be measured in Phase 0.
- 500 documents is a planning figure. The outward records average about 25 letters a month, and I do not have the inward volume.
- Processing about 600 old letters once should cost roughly $45. Allow $150 for repeat runs while tuning.
- The AI gateway needs a monthly spending cap.

## 8. Delivery phases

After Phase 0, two tracks can run in parallel: **sorting** (1, 2, 4) and **drafting** (3).

| Phase | Size | Delivers | Finished when |
|---|---|---|---|
| **0. Safe base** | Medium | Fix the seven problems in section 2. Private files, queue, OpenRouter gateway and settings, audit log, test sets, model choice | Files open only for permitted users, and models are chosen from measured results |
| **1. Links and timeline** | Medium | Multiple projects, sub-projects, letter links, minutes, duplicate files, project timeline | A project shows its full history from every module |
| **2. Read and sort** | Large | OCR, extraction, classification, project matching, new fields, review queue. **Suggestions only** | Accuracy on the marked letters is reported by category |
| **3a. AI drafting** | Large | Instructions to letter in Marathi and English, tone, editing, chat, versions, approval, style library | The MGR Road and Shatabdi Hospital examples pass office review, with no invented facts |
| **3b. Drafting from documents** | Large | Document picker, reference and enclosure roles, source view, project history, replies and reminders. Needs phase 2 reading | A reminder cites and encloses the right earlier letters |
| **4. Actions and follow-up** | Medium | One-time tasks, deadlines, reminders, escalation, dashboard | Greetings and information letters never appear as pending |
| **5. Old records and automatic filing** | Medium | Bulk review, recurring issues, project merges, automatic filing by category | Each automatic category meets the agreed accuracy |
| **6. Extensions** | Large | Ask AI, voice, several authorities, Hindi letters, GR repository, legislative drafting, meeting briefs | Agreed separately for each item |

- I have not given dates, because they depend on team size and how quickly the office can supply and review samples.
- **Best first release:** phases 0, 1 and 3a. The office gets safer files, linked projects and AI letters without waiting for every scan to be read.

## 9. Spec coverage

| Spec sections | Phase |
|---|---|
| **A** 1–3, 5–11, 18 drafting, style, recipients and composer | 3a |
| **A** 4 languages | Marathi and English 3a, Hindi letters 6 |
| **A** 12 documents | Reading 2, use in letters 3b |
| **A** 13 drafting workflows | Instructions and existing drafts 3a, documents 3b, voice 6 |
| **A** 14 style learning, 15–17 editing and fact checks | 3a, document facts 3b |
| **A** 19 several authorities | 6 |
| **A** 20 approval and versions, 21 confidentiality | 0 and 3a, follow-up 4 |
| **A** 22–26 layout, prompt, example, architecture, phases | 3a and section 3 of this plan |
| **B** 1, 4–7, 11–13 | 3a |
| **B** 2, 3, 8–10 document selection, analysis, references, projects, sources | 3b |
| **B** 14 technical | 0 to 2 |
| **C** 1–3, 5–7, 9, 16, 18 reading, sorting, matching, review | 2 |
| **C** 4 filing destinations | 2, with missing modules as categories |
| **C** 8, 13, 14, 17, 19 one-time letters, actions, follow-up, status, dashboard | 4 |
| **C** 10, 12 multiple projects and timeline | 1 |
| **C** 11, 20 recurring issues and old records | 5 |
| **C** 15 Draft Bot | 3b |
| **C** 21 Ask AI | 6 |
| **C** 22 technical | 0 to 2 |
| **C** 23, 24 workflow and deliverable | All |

## 10. Quality and safety checks

| Check | Target to confirm |
|---|---|
| Automatic filing | At least 95% correct in that category on a reviewed sample |
| Invented numbers, dates or orders | None reach an approved letter |
| Selected-paragraph editing | All other text is identical |
| Access | Users never see a title, suggestion or AI answer from a record they cannot open |
| Marathi PDF | The existing export checks pass |

**Never automatic:** approval, signing, outward number, dispatch, escalation, project creation, project merge, project closure or deletion.

### What the office's records already show

- Of 150 letters checked, 15 had a reference list and 8 cited another office letter by number. Seven of those eight had a match. The sample came from letters held back for review, so it may not be typical.
- संदर्भ is also used to label a letter's own number, so simple searching would link letters to themselves.
- 15 of 444 numbers belong to more than one letter. Matching needs the date as well.
- Grouping 458 subjects by wording alone put 39 letters in one group at a loose setting. This is why reasons and review are needed.
- 164 of 463 letters in the import plan were held back, mostly for missing dates or conflicting subjects.

## 11. Main risks

| Risk | Response |
|---|---|
| Citizen data sent to outside AI | Restricted flag, no-retention settings, masking and the AI gateway. The reading model sees a scan before its text can be masked |
| OpenRouter or a model is unavailable | Jobs wait and retry. An approved second model takes over. Manual entry always works |
| Wrong project or enclosure | Reasons, confirmation and easy undo |
| Poor scans and handwriting | Show confidence and ask staff to correct important fields |
| AI invents a fact | Code checks, source view and human approval |
| Review queue grows too large | Release by category, bulk actions, watch the backlog |
| Private file move breaks old links | Copy first, compare, then switch |
| Scope grows into eight new modules | Use categories until a module is separately approved |

## 12. Decisions needed

**Before Phase 0**

1. OpenRouter is chosen. Is it acceptable that ordinary letters are processed outside India, under no-retention settings?
2. Who may mark, open and file restricted letters?
3. Who approves AI letters, and may someone approve their own? Recommended: a separate approver.
4. Is the first release of phases 0, 1 and 3a acceptable?
5. What are the budget and team size?

**Before Phase 2**

6. How many inward letters arrive each month?
7. Are the filing categories in Spec C final, and who owns them?
8. Is 95% the right level for automatic filing?

**Before Phase 3**

9. Who supplies and approves the 100 to 200 sample letters?
10. Which constituency spelling is official?
11. Should enclosures be a printed list, one combined PDF, or both? Recommended: both, with the combined PDF optional.
