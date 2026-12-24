// Diagrams as AI chats really write them. good: valid. slip: a common mistake that stops Mermaid (and Obsidian) drawing it.
export const good={
 flow:`flowchart TD\n  A[Client uploads receipt] --> B{Readable?}\n  B -->|Yes| C[Extract fields]\n  B -->|No| D[Ask client]\n  C --> E[(Database)]`,
 subgraphs:`flowchart LR\n  subgraph edge["Edge (Cloudflare)"]\n    W[Worker] --> Q[[Queue]]\n  end\n  subgraph data["Data"]\n    PG[(Postgres)]\n    R2[(R2 bucket)]\n  end\n  Q --> PG & R2\n  classDef hot fill:#f96,stroke:#333\n  class W hot`,
 breaks:`graph TD\n  A["Line one<br/>line two"] -.-> B(["Start: 09:00"])\n  B ==> C{{"Prepare"}}`,
 sequence:`sequenceDiagram\n  autonumber\n  actor U as User\n  participant A as App\n  participant D as DB\n  U->>+A: Sign in\n  alt valid\n    A->>D: Read\n    D-->>A: Rows\n  else expired\n    A-->>U: Sign in again\n  end\n  A-->>-U: Done\n  Note over U,A: Session lasts 12 h`,
 state:`stateDiagram-v2\n  [*] --> Draft\n  Draft --> Review: submit\n  state Review {\n    [*] --> Checking\n    Checking --> [*]\n  }\n  Review --> Posted\n  Posted --> [*]`,
 er:`erDiagram\n  CLIENT ||--o{ INVOICE : has\n  INVOICE {\n    int id PK\n    decimal amount\n    date due\n  }`,
 cls:`classDiagram\n  class Ledger{\n    +String name\n    +post(entry) bool\n  }\n  Ledger <|-- Payables`,
 gantt:`gantt\n  title Rollout\n  dateFormat YYYY-MM-DD\n  section Build\n  Plan :a1, 2026-12-01, 5d\n  Code :after a1, 10d`,
 mind:`mindmap\n  root((System))\n    Clients\n      Portal\n    Books\n      Ledger`,
 pie:`pie title Spend\n  "Labor" : 60\n  "Materials" : 40`,
 timeline:`timeline\n  title History\n  2024 : Start\n  2025 : Grow : Hire`,
 journey:`journey\n  title Month end\n  section Collect\n    Request docs: 3: Owner\n    Upload: 5: Client`,
 git:`gitGraph\n  commit\n  branch dev\n  commit\n  checkout main\n  merge dev`,
 c4:`C4Context\n  title System context\n  Person(u, "Owner")\n  System(s, "Platform", "Books")\n  Rel(u, s, "Uses")`,
 arch:`architecture-beta\n  group api(cloud)[API]\n  service db(database)[Database] in api\n  service server(server)[Server] in api\n  db:L -- R:server`,
 quadrant:`quadrantChart\n  title Priorities\n  x-axis Low --> High\n  y-axis Small --> Big\n  A: [0.3, 0.6]`,
};
export const slip={
 parens:`flowchart TD\n  A[User (browser)] --> B[API Gateway (v2)]\n  B --> C[(Postgres (primary))]`,
 edgeParens:`flowchart LR\n  A[Start] -->|sends (async)| B[Queue]`,
 quotesInside:`flowchart TD\n  A[Run "npm test"] --> B[Done]`,
 smartQuotes:`flowchart TD\n  A[“Quoted label”] --> B[Next]`,
 longDash:`flowchart LR\n  A[One] —> B[Two]\n  B –> C[Three]`,
 entities:`flowchart LR\n  A[One] --&gt; B[Two]\n  B --&gt;|&quot;ok&quot;| C[R&amp;D]`,
 endNode:`flowchart TD\n  start[Start] --> end[End]`,
 subTitle:`flowchart TD\n  subgraph Client Side (React)\n    A[UI]\n  end\n  A --> B[API]`,
 slash:`flowchart TD\n  A[/api/v1/users/{id}] --> B[Handler: getUser(id)]`,
 wordFirst:`mermaid\nflowchart TD\n  A[One] --> B[Two]`,
 nbsp:`flowchart TD\n\u00a0\u00a0A[One]\u00a0--> B[Two]\u200b`,
 braces:`flowchart TD\n  A[Config {env}] --> B{Is it "ready" (yes/no)?}`,
 seqSemicolon:`sequenceDiagram\n  A->>B: open; read; close\n  B-->>A: ok`,
 fenced:"Here is the diagram:\n\n```mermaid\nflowchart TD\n  A[Load (CSV)] --> B[Check]\n```\n\nDone.",
};
/** Each of these must show these words. Some are accepted by Mermaid but drawn wrongly without saying so. */
export const words={
 stateSpaces:["stateDiagram-v2\n  [*] --> Needs Review\n  Needs Review --> Done (final): approve\n  Done (final) --> [*]",["Needs Review","Done (final)","approve"]],
 mindBrackets:["mindmap\n  root((Firm))\n    Clients (10)\n      Rate: $50/hr\n    Tools",["Firm","Clients (10)","Rate: $50/hr","Tools"]],
 commentAtEnd:["flowchart TD\n  A[One (1)] --> B[Two] %% note (x)",["One (1)","Two"]],
 dataLabels:["erDiagram\n  USER ||--o{ ORDER : has many\n  USER {\n    varchar(255) name\n    string email\n  }",["USER","ORDER","has many","email"]],
 spacedNames:["flowchart TD\n  User Interface --> API Gateway\n  API Gateway -->|reads (all)| Database",["User Interface","API Gateway","reads (all)","Database"]],
 noFirstLine:["A[Client (web)] --> B[Server]\nB --> C[(DB)]",["Client (web)","Server","DB"]],
 oddSequence:["sequenceDiagram\n  participant API as API Gateway (v2)\n  API->>DB: read id #1; then stop\n  Note right of DB: a; b",["API Gateway (v2)","then stop","a; b"]],
 emoji:["flowchart TD\n  A[\u{1F680} Launch (prod)] --> B[It's \"done\"]",["Launch (prod)","It's \"done\""]],
 arrowWords:["flowchart TD\n  A -. maybe (x) .-> B\n  B == go (now) ==> C\n  C -- sends (y) --> A",["maybe (x)","go (now)","sends (y)"]],
 threeOnLine:["flowchart TD\n  A[Load (a)] --> B[Mid (b)] --> C[End (c)]:::hot\n  classDef hot fill:#f96",["Load (a)","Mid (b)","End (c)"]],
 mixedShapes:["flowchart TD\n  A((Start)) --> B>Flag]\n  B --> C{{Hex (6)}} --> D[/Input (csv)/]",["Start","Flag","Hex (6)","Input (csv)"]],
 mixedQuotes:["flowchart TD\n  subgraph \"Zone (x)\"\n    A[\"Fine (ok)\"] --> B[Not (ok)]\n  end",["Zone (x)","Fine (ok)","Not (ok)"]],
};
export const ascii="┌────────────┐      ┌────────────┐\n│   Client   │ ───► │   Worker   │\n└────────────┘      └─────┬──────┘\n                          ▼\n                    ┌────────────┐\n                    │  Postgres  │\n                    └────────────┘";
/** Drawings whose labels stand outside the boxes: above, below, or after an empty line. Every line belongs to the drawing. */
export const labelled={
 onTop:` WEB VISITORS              STAFF
 Orders + photos           Corrections
         │                 New products
         └──────────┬──────────────┘
                    ▼
         ┌──────────────────────┐
         │      THE SHOP        │
         │                      │
         │  Orders              │
         │  Stock               │
         └──────────┬───────────┘
                    │
              Checked first
                    │
       ┌────────────┴────────────┐
       ▼                         ▼
   PACKING                  BILLING
   Prints labels            Sends invoices
   Books couriers           Records payments`,
 twoParts:`              AGREE ON THE PLAN
             Dates • Places • Costs
                      │
        ┌─────────┬───┴───┬─────────┐
        ▼         ▼       ▼         ▼
     Flights    Hotel   Museum     Food
      & rail    rooms   tickets    tours
        │         │       │         │
        └─────────┴───┬───┴─────────┘
                      │
                 Pack the bags

      Late bookings ──► Same list
      Refunds       ──► Same list`,
 boxesApart:`┌───────┐
│  One  │
└───────┘

        then

┌───────┐
│  Two  │
└───────┘`,
};
