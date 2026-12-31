# How AI correspondence will work

These pictures explain the [full plan](document-linking-plan.md). They show the proposed system. Nothing here is built yet.

Colours: teal is AI or automatic work, claret is a decision or action by a person, white is eOffice itself, and dashed pink is a new part.

## One system connects every letter

Every letter enters the same way, whether it is scanned, uploaded or written in eOffice. AI reads it and suggests where it belongs. Staff decide, and the result appears in the right place.

```mermaid
flowchart TB
  A["Inward scan or upload"] --> D["Private document store"]
  B["Letter written in eOffice"] --> D
  C["Meeting minutes"] --> D
  D --> E["AI reads and suggests"]
  E --> F{"Staff check"}
  F --> G["Project timeline"]
  F --> H["Follow-up Desk"]
  F --> I["Other modules"]
  G --> J["AI drafts the next letter"]
  H --> J
  J --> K{"Approval"}
  K --> L["Outward register and dispatch"]
  L --> D
  class E,J ai
  class F,K human
  classDef ai fill:#0d7680,stroke:#0d7680,color:#ffffff
  classDef human fill:#990f3d,stroke:#990f3d,color:#ffffff
```

## Today the links are missing, and this adds them

Today a letter can point to one project, and letters do not know about each other. After the change, a project shows its whole history and a letter knows what it replies to.

```mermaid
flowchart LR
  subgraph Today
    direction TB
    T1["Inward letter"] -->|"one project only"| T2["Project"]
    T3["Outward letter"] -.->|"link lost when registered"| T2
    T4["Enclosure"] -.->|"typed text, no file"| T3
  end
  subgraph Planned
    direction TB
    P1["Inward letter"] -->|"main project"| P2["Project A"]
    P1 -->|"also relates to"| P5["Project B"]
    P3["Outward letter"] -->|"reply to"| P1
    P3 -->|"main project"| P2
    P4["Enclosure"] -->|"the real file"| P3
  end
  Today ~~~ Planned
```

## Uploading a document never makes staff wait

The upload finishes at once and reading happens in the background. A document marked Restricted is never sent to outside AI.

```mermaid
flowchart TB
  A["Staff upload a document"] --> B["Save in private storage"]
  B --> C{"Same file already there?"}
  C -->|"Yes"| D["Link to the existing file"]
  C -->|"No"| E{"Marked Restricted?"}
  E -->|"Yes"| F["Staff enter details and file it"]
  E -->|"No"| G["Wait in the background queue"]
  G --> H["Read text from the file or scan"]
  H --> I{"Clear enough?"}
  I -->|"No"| J["Staff correct the key details"]
  I -->|"Yes"| K["Extract number, date, sender, subject"]
  J --> L["Ready for sorting"]
  K --> L
  class G,H,K ai
  class F,J human
  classDef ai fill:#0d7680,stroke:#0d7680,color:#ffffff
  classDef human fill:#990f3d,stroke:#990f3d,color:#ffffff
```

## Sorting asks separate questions about each letter

Belonging to a project and needing follow-up are separate decisions. A letter can need both, one or neither.

```mermaid
flowchart TB
  A["Letter has been read"] --> P{"Belongs to a project?"}
  A --> Q{"Action needed?"}
  P -->|"Existing project"| P1["Suggest the project"]
  P -->|"Large new issue"| P2["Suggest a new project"]
  P -->|"No"| P3["Suggest another module"]
  Q -->|"None"| Q1["File and close"]
  Q -->|"One time"| Q2["Create one task"]
  Q -->|"Continuing"| Q3["Open in Follow-up Desk"]
  class P1,P2,P3,Q1,Q2,Q3 ai
  classDef ai fill:#0d7680,stroke:#0d7680,color:#ffffff
```

## Staff decide first, and automation is earned

At first every suggestion goes to a person. Automatic filing is switched on for one category at a time, after that category is right at least 95% of the time on a checked sample.

```mermaid
flowchart TB
  A["AI suggestion with its reason"] --> B{"Automatic filing on for this category?"}
  B -->|"No, the starting setting"| C["Review queue"]
  B -->|"Yes"| D{"High confidence?"}
  D -->|"No"| C
  D -->|"Yes"| E["Filed automatically, with undo"]
  C --> F{"Staff decision"}
  F -->|"Approve"| G["Saved as verified"]
  F -->|"Correct"| H["Correction saved"]
  F -->|"Reject"| I["Not suggested again"]
  H --> J["Measure accuracy by category"]
  G --> J
  I --> J
  E -->|"Sample checked"| J
  J -->|"95% reached and approved"| K["Switch on that category"]
  class A,E ai
  class C,F,K human
  classDef ai fill:#0d7680,stroke:#0d7680,color:#ffffff
  classDef human fill:#990f3d,stroke:#990f3d,color:#ffffff
```

## Matching checks strong evidence before similar wording

The system looks for proof first, such as a cited letter number with its date. Similar wording can only produce a suggestion, because it joined unrelated letters in our test.

```mermaid
flowchart TB
  A["New letter"] --> B{"Cites a known number and date?"}
  B -->|"Yes"| S["Strong match"]
  B -->|"No"| C{"Same reply chain or follow-up?"}
  C -->|"Yes"| S
  C -->|"No"| D{"Same CTS, survey or work number?"}
  D -->|"Yes"| M["Likely match"]
  D -->|"No"| E{"Same project name or office and place?"}
  E -->|"Yes"| M
  E -->|"No"| F{"Similar meaning?"}
  F -->|"Yes"| W["Possible match, shown as a choice"]
  F -->|"No"| N["No match"]
  S --> R["Staff see the match and the reason"]
  M --> R
  W --> R
  class S,M,W ai
  class R human
  classDef ai fill:#0d7680,stroke:#0d7680,color:#ffffff
  classDef human fill:#990f3d,stroke:#990f3d,color:#ffffff
```

## AI fills the letter, and eOffice controls the format

AI writes the subject and body as separate fields. The address, date, outward number, signature and layout always come from eOffice.

```mermaid
sequenceDiagram
  actor S as Staff
  participant C as Letter Composer
  participant D as Drafting service
  participant O as OpenRouter
  actor A as Approver
  S->>C: Choose recipient and give instructions
  S->>C: Pick related letters and documents
  C->>D: Request a draft
  D->>D: Collect project history and style examples
  D->>O: Send only the permitted text
  O-->>D: Subject, references and body
  D->>D: Check numbers, dates and amounts
  D-->>C: Fill the fields and list items to verify
  S->>C: Edit, or ask AI to change one paragraph
  S->>A: Send for approval
  A-->>C: Approve this exact version
  S->>C: Register the approved letter
  C->>C: Give the outward number and make the PDF
```

## Each selected document has one clear role

Staff choose how each document is used. This decides whether it is printed under संदर्भ, attached under सोबत, both, or only read by AI.

```mermaid
flowchart LR
  A["Suggested or searched document"] --> B{"Staff choose its role"}
  B -->|"Reference"| C["Listed under संदर्भ"]
  B -->|"Both"| E["Listed in both and file attached"]
  B -->|"Enclosure"| D["Listed under सोबत and file attached"]
  B -->|"Background"| F["Read by AI, never printed"]
  C --> G["References in date order"]
  E --> G
  E --> H["Optional combined PDF"]
  D --> H
  class A ai
  class B human
  classDef ai fill:#0d7680,stroke:#0d7680,color:#ffffff
  classDef human fill:#990f3d,stroke:#990f3d,color:#ffffff
```

## No AI letter leaves without human approval

The server enforces these steps. Editing an approved AI draft sends it back for approval.

```mermaid
stateDiagram-v2
  state "AI generated" as AI
  state "Draft saved" as Draft
  state "Under review" as Review
  state "Approved" as Approved
  state "Outward registered" as Registered
  state "Signed" as Signed
  state "Dispatched" as Sent
  state "Follow-up" as Follow
  state "Closed" as Closed
  [*] --> AI
  AI --> Draft: Staff save
  Draft --> Review: Send for approval
  Review --> Draft: Changes requested
  Review --> Approved: Approver accepts
  Approved --> Draft: Any edit
  Approved --> Registered: Staff register it
  Registered --> Signed: Recorded by staff
  Signed --> Sent: Recorded by staff
  Sent --> Follow: Reply expected
  Sent --> Closed: No reply needed
  Follow --> Closed: Resolved
```

## Only real pending work stays on the pending list

Greetings and information letters close by themselves. Letters that need an answer stay open until there is a reply or a person closes them.

```mermaid
flowchart TB
  A["Letter filed or dispatched"] --> B{"What is needed?"}
  B -->|"Nothing"| C["Completed"]
  B -->|"One task"| D["Assign staff and a date"]
  D --> E["Task done"] --> C
  B -->|"A reply or result"| F["Awaiting response"]
  F --> G{"Reply by the date?"}
  G -->|"Yes, resolved"| H["Staff confirm closure"] --> C
  G -->|"Yes, partly"| F
  G -->|"No"| I["Overdue"]
  I --> J["AI prepares a reminder"]
  J --> K{"Approve?"}
  K -->|"Yes, send"| F
  K -->|"Escalate"| L["AI prepares a letter to a higher authority"]
  L --> K
  class J,L ai
  class D,H,K human
  classDef ai fill:#0d7680,stroke:#0d7680,color:#ffffff
  classDef human fill:#990f3d,stroke:#990f3d,color:#ffffff
```

## Every AI request passes one gate to OpenRouter

No screen talks to AI directly. One gateway checks permission, removes private details where possible, limits spending and records each request.

```mermaid
flowchart TB
  A["Reading and sorting"] --> G
  B["Drafting and fact check"] --> G
  C["Search and Ask AI"] --> G
  subgraph G["AI gateway inside eOffice"]
    direction TB
    G1["Is the user allowed?"] --> G2["Is the document Restricted?"]
    G2 --> G3["Mask Aadhaar and bank details in text"]
    G3 --> G4["Within the monthly limit?"]
    G4 --> G5["Record purpose, cost and user"]
  end
  G --> O["OpenRouter, no-retention routes only"]
  O --> M1["Fast model: read, sort, check"]
  O --> M2["Stronger model: write letters"]
  O --> M3["Search model: find similar text"]
  class A,B,C,M1,M2,M3 ai
  classDef ai fill:#0d7680,stroke:#0d7680,color:#ffffff
```

A scan is an image, so its text cannot be masked before the first reading. That is why staff mark Restricted at upload. OpenRouter has no India-only option, so ordinary letters may be processed abroad.

## The database keeps one file and many links

A document is stored once. Letters, projects and drafts link to it, so removing a link never deletes the original.

```mermaid
flowchart LR
  R["Register entry<br/>RegisterEntry"]
  L["Letter<br/>Letter"]
  R -->|"main project"| P["Project<br/>MlaProject"]
  R -->|"other projects"| RP["Extra project links<br/>RegisterEntryProject"]
  RP --> P
  R -->|"continuing work"| M["Follow-up matter<br/>GovFollowUpMatter"]
  R -->|"one-time work"| A["Tasks<br/>CorrespondenceAction"]
  R -->|"replies, refers"| K["Letter links<br/>CorrespondenceLink"]
  R -->|"sorting history"| C["Decisions<br/>CorrespondenceClassification"]
  R -->|"has files"| DL["File links<br/>OfficeDocumentLink"]
  DL --> D["Master file<br/>OfficeDocument"]
  L -->|"registered as"| R
  L -->|"comes from"| DR["Draft and versions<br/>LetterDraft"]
  DR -->|"references, enclosures"| LD["Documents used<br/>LetterDocument"]
  LD --> D
  D -->|"text and details"| X["Read text<br/>DocumentExtraction"]
  class RP,A,K,C,DL,D,DR,LD,X added
  classDef added fill:#ffe3dc,stroke:#1a1817,color:#1a1817,stroke-dasharray:4 3
```

White boxes exist today. Dashed pink boxes are new. Settings, logs and minutes tables are left out to keep the picture readable.

## The hosting stays, with three additions

eOffice stays on Vercel and Supabase. The new parts are a private file store, a background queue and a worker that processes it. OpenRouter is already used for chat and will now handle all AI work.

```mermaid
flowchart TB
  U["Staff browser"] -->|"uses"| V["eOffice app on Vercel"]
  V -->|"adds jobs"| Q["NEW: background queue"]
  T["Timer, every minute"] -->|"starts"| W["NEW: processing worker on Vercel"]
  Q -->|"gives jobs"| W
  V -->|"reads and writes"| DB["Supabase database, Mumbai"]
  W -->|"saves results"| DB
  V -->|"AI requests"| O["OpenRouter"]
  W -->|"AI requests"| O
  U -->|"uploads large files"| S["NEW: private file store"]
  W -->|"opens files"| S
  class S,Q,W added
  classDef added fill:#ffe3dc,stroke:#1a1817,color:#1a1817,stroke-dasharray:4 3
```

## Existing files move safely before old links close

Files are copied and compared first. The public links close only after every screen works with the private copy.

```mermaid
flowchart TB
  A["Copy files to private store"] --> B{"Every copy matches?"}
  B -->|"No"| C["Fix and copy again"] --> B
  B -->|"Yes"| D["Switch screens to private links"]
  D --> E{"All screens tested?"}
  E -->|"No"| F["Correct the screen"] --> E
  E -->|"Yes"| G["Close public access"]
  G --> H["Keep rollback copy for an agreed time"]
  class G human
  classDef human fill:#990f3d,stroke:#990f3d,color:#ffffff
```

## The first release does not wait for scan reading

After the safe base, linking and basic AI drafting can go ahead together. Drafting from documents needs the reading work first.

```mermaid
flowchart TB
  P0["Phase 0: safe base"] --> P3A["Phase 3a: AI drafting from instructions"]
  P0 --> P1["Phase 1: links and timeline"]
  P3A --> R(["First release"])
  P1 --> R
  P3A --> P3B["Phase 3b: drafting from documents"]
  P1 --> P2["Phase 2: read and sort"]
  P2 --> P3B
  P2 --> P4["Phase 4: actions and follow-up"]
  P2 --> P5["Phase 5: old records and automatic filing"]
  P3B --> P6["Phase 6: voice, Hindi, Ask AI and more"]
  P4 --> P6
  P5 --> P6
```
