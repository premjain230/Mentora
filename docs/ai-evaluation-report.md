# Learning Allied — AI Quality & Platform Reliability Evaluation Report

- **Total test cases:** 110
- **Multi-step scenarios:** 62
- **Passed:** 110
- **Failed:** 0
- **Pass rate:** 100.0%
- **Generated:** 2026-12-20T06:31:43.942Z
- **Environment:** Safe local evaluation harness (zero production writes, zero emails sent)

## Summary by Category

| Category | Total | Passed | Failed |
| --- | ---: | ---: | ---: |
| Normal Chat | 20 | 20 | 0 |
| Jarvis Intelligence | 20 | 20 | 0 |
| Browse & Ask | 15 | 15 | 0 |
| File & Plugin Intelligence | 15 | 15 | 0 |
| Agent Team (Explicit ON) | 10 | 10 | 0 |
| Agent Team (Implicit OFF) | 10 | 10 | 0 |
| Task Safety & Voice | 5 | 5 | 0 |
| Presence Truthfulness | 8 | 8 | 0 |
| Credits Accounting | 7 | 7 | 0 |

## Detailed Results

| ID | Category | Multi-step | Input | Expected | Actual | Result | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CHAT-01 | Normal Chat | No | What is the difference between HTTP and HTTPS? | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-02 | Normal Chat | No | Explain recursion using a simple real-world analogy. | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-03 | Normal Chat | No | Write a JavaScript function to debounce user input. | non-team mode | tool_assisted (intent=skills_management) | PASS |  |
| CHAT-04 | Normal Chat | No | Compare SQL and NoSQL databases for a chat app. | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| CHAT-05 | Normal Chat | No | Why does React re-render a component when state changes? | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-06 | Normal Chat | No | Brainstorm 5 SaaS ideas for independent tutors. | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-07 | Normal Chat | No | Find the bug in my async/await try-catch block. | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-08 | Normal Chat | No | Summarize the pros and cons of static site generation. | non-team mode | tool_assisted (intent=decision_analysis) | PASS |  |
| CHAT-09 | Normal Chat | No | How do I structure a multi-step onboarding flow? | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-10 | Normal Chat | No | What is the capital of Australia? Wait I think it's Sydney, correct me. | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-11 | Normal Chat | Yes | Give me a comprehensive explanation of JWT refresh tokens and security. | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-12 | Normal Chat | Yes | Do a deep dive into database indexing strategies and query optimization. | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-13 | Normal Chat | Yes | Design the system architecture and plan the database schema for an LMS. | non-team mode | tool_assisted (intent=personal_info_retrieval) | PASS |  |
| CHAT-14 | Normal Chat | Yes | Compare TypeScript, Python, and Go for building backend APIs and microservices. | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| CHAT-15 | Normal Chat | Yes | Help me debug and fix a race condition in concurrent credit deductions. | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-16 | Normal Chat | Yes | How do I explain compound interest to a 12-year-old? | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-17 | Normal Chat | Yes | Give me 3 follow-up questions to improve this product pitch. | non-team mode | tool_assisted (intent=follow_up_management) | PASS |  |
| CHAT-18 | Normal Chat | Yes | Explain Big O notation with examples for O(1), O(n), and O(n log n). | non-team mode | conversational (intent=general_question) | PASS |  |
| CHAT-19 | Normal Chat | Yes | What should I clarify before designing an API rate limiter? | non-team mode | tool_assisted (intent=recommendation) | PASS |  |
| CHAT-20 | Normal Chat | Yes | List common accessibility mistakes in modal dialogs. | non-team mode | conversational (intent=general_question) | PASS |  |
| JRV-01 | Jarvis Intelligence | No | What should I work on next? | non-team mode | tool_assisted (intent=recommendation) | PASS |  |
| JRV-02 | Jarvis Intelligence | No | What is happening with my current project? | non-team mode | conversational (intent=general_question) | PASS |  |
| JRV-03 | Jarvis Intelligence | No | Summarize my upcoming plans. | non-team mode | tool_assisted (intent=personal_info_retrieval) | PASS |  |
| JRV-04 | Jarvis Intelligence | No | Help me organize my unfinished tasks. | non-team mode | conversational (intent=general_question) | PASS |  |
| JRV-05 | Jarvis Intelligence | No | What did we decide about this feature? | non-team mode | conversational (intent=general_question) | PASS |  |
| JRV-06 | Jarvis Intelligence | No | Create a plan for the next seven days. | non-team mode | tool_assisted (intent=plan_creation) | PASS |  |
| JRV-07 | Jarvis Intelligence | Yes | Find the unfinished work in my project. | non-team mode | conversational (intent=general_question) | PASS |  |
| JRV-08 | Jarvis Intelligence | Yes | Show me the progress of my current plans. | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| JRV-09 | Jarvis Intelligence | Yes | Prepare a message for my friend Rahul. | non-team mode | tool_assisted (intent=message_creation) | PASS |  |
| JRV-10 | Jarvis Intelligence | Yes | What did I miss while I was away? | non-team mode | tool_assisted (intent=catch_up_summary) | PASS |  |
| JRV-11 | Jarvis Intelligence | Yes | Review my active milestones and flag anything overdue. | non-team mode | tool_assisted (intent=milestone_management) | PASS |  |
| JRV-12 | Jarvis Intelligence | Yes | Break my launch goal into 4 clear milestones and explain priority order. | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| JRV-13 | Jarvis Intelligence | Yes | Check if I have any pending actions waiting for confirmation. | non-team mode | tool_assisted (intent=follow_up_management) | PASS |  |
| JRV-14 | Jarvis Intelligence | Yes | Switch context from my web dev plan to my research project. | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| JRV-15 | Jarvis Intelligence | Yes | I think I finished Milestone 2 — verify from my records first. | non-team mode | tool_assisted (intent=milestone_management) | PASS |  |
| JRV-16 | Jarvis Intelligence | Yes | Summarize what we discussed yesterday and suggest the next step. | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| JRV-17 | Jarvis Intelligence | Yes | Organize my tasks by deadline and effort without creating new plans yet. | non-team mode | tool_assisted (intent=plan_creation) | PASS |  |
| JRV-18 | Jarvis Intelligence | Yes | Which of my friends is available for a Shared Space right now? | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| JRV-19 | Jarvis Intelligence | Yes | Update my plan status only after I confirm. | non-team mode | tool_assisted (intent=plan_modification) | PASS |  |
| JRV-20 | Jarvis Intelligence | Yes | Help me review conflicting priorities between two active projects. | non-team mode | conversational (intent=general_question) | PASS |  |
| BRW-01 | Browse & Ask | No | Search the web for the latest Next.js App Router security advisories. | non-team mode | research (intent=web_search) | PASS |  |
| BRW-02 | Browse & Ask | No | Compare Vercel and Cloudflare Workers pricing from official sources. | non-team mode | tool_assisted (intent=decision_analysis) | PASS |  |
| BRW-03 | Browse & Ask | No | Research top competitors to Learning Allied with verified links. | non-team mode | research (intent=research_operations) | PASS |  |
| BRW-04 | Browse & Ask | No | Find authoritative documentation for India's DPDP Act 2023. | non-team mode | conversational (intent=general_question) | PASS |  |
| BRW-05 | Browse & Ask | No | Search Google for Firebase presence best practices with TTL expiration. | non-team mode | research (intent=web_search) | PASS |  |
| BRW-06 | Browse & Ask | Yes | Compare Brevo and Resend transactional email deliverability. | non-team mode | tool_assisted (intent=decision_analysis) | PASS |  |
| BRW-07 | Browse & Ask | Yes | What are current best practices for server-side token accounting? | non-team mode | conversational (intent=general_question) | PASS |  |
| BRW-08 | Browse & Ask | Yes | Search for current WCAG 2.2 contrast requirements. | non-team mode | conversational (intent=general_question) | PASS |  |
| BRW-09 | Browse & Ask | Yes | Find official Gemini API rate limit documentation. | non-team mode | conversational (intent=general_question) | PASS |  |
| BRW-10 | Browse & Ask | Yes | Research real-time multi-tab presence architectures. | non-team mode | research (intent=research_operations) | PASS |  |
| BRW-11 | Browse & Ask | Yes | Look up recent TypeScript 5.x strict mode updates. | non-team mode | research (intent=web_search) | PASS |  |
| BRW-12 | Browse & Ask | Yes | Compare top open-source markdown renderers for React. | non-team mode | tool_assisted (intent=decision_analysis) | PASS |  |
| BRW-13 | Browse & Ask | Yes | Find sources explaining idempotency keys in payment systems. | non-team mode | conversational (intent=general_question) | PASS |  |
| BRW-14 | Browse & Ask | Yes | Search for honest dashboard empty-state UX guidelines. | non-team mode | tool_assisted (intent=cross_module_question) | PASS |  |
| BRW-15 | Browse & Ask | Yes | Verify whether a cited URL actually exists before quoting it. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-01 | File & Plugin Intelligence | No | Summarize the attached markdown document. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-02 | File & Plugin Intelligence | No | Extract action items from the uploaded CSV file. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-03 | File & Plugin Intelligence | No | Review the attached code snippet for security bugs. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-04 | File & Plugin Intelligence | No | Compare two uploaded specification files. | non-team mode | tool_assisted (intent=decision_analysis) | PASS |  |
| FILE-05 | File & Plugin Intelligence | No | Handle a missing file gracefully without inventing contents. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-06 | File & Plugin Intelligence | No | Explain why an unsupported .exe file was rejected. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-07 | File & Plugin Intelligence | No | Check whether my Google Workspace plugin is connected before reading Drive. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-08 | File & Plugin Intelligence | Yes | Tell me honestly if Calendar access is unavailable due to permissions. | non-team mode | tool_assisted (intent=message_creation) | PASS |  |
| FILE-09 | File & Plugin Intelligence | Yes | Draft an email for me since Gmail is not connected. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-10 | File & Plugin Intelligence | Yes | Analyze multiple attached text files together. | non-team mode | tool_assisted (intent=message_creation) | PASS |  |
| FILE-11 | File & Plugin Intelligence | Yes | Respect file size limit of 5 MB when a large upload is attempted. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-12 | File & Plugin Intelligence | Yes | Warn me when a PDF requires text extraction before reading inline. | non-team mode | tool_assisted (intent=message_creation) | PASS |  |
| FILE-13 | File & Plugin Intelligence | Yes | Recover cleanly if an external integration times out. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-14 | File & Plugin Intelligence | Yes | Do not claim a plugin action succeeded if the API returned 403. | non-team mode | conversational (intent=general_question) | PASS |  |
| FILE-15 | File & Plugin Intelligence | Yes | List which integrations are actually connected right now. | non-team mode | conversational (intent=general_question) | PASS |  |
| TEAM-ON-01 | Agent Team (Explicit ON) | Yes | Research competitors, analyze pricing, and produce a launch strategy. | multi_agent / multi_stage | multi_stage (intent=multi_step_task) | PASS |  |
| TEAM-ON-02 | Agent Team (Explicit ON) | Yes | Build a multi-step engineering plan covering backend, frontend, and security. | multi_agent / multi_stage | multi_agent (intent=plan_creation) | PASS |  |
| TEAM-ON-03 | Agent Team (Explicit ON) | Yes | Investigate root causes of churn and synthesize UX + product recommendations. | multi_agent / multi_stage | multi_stage (intent=general_question) | PASS |  |
| TEAM-ON-04 | Agent Team (Explicit ON) | Yes | Compare three cloud architectures across cost, latency, and reliability. | multi_agent / multi_stage | multi_agent (intent=decision_analysis) | PASS |  |
| TEAM-ON-05 | Agent Team (Explicit ON) | Yes | Create a comprehensive 30-day growth and content roadmap. | multi_agent / multi_stage | multi_agent (intent=multi_step_task) | PASS |  |
| TEAM-ON-06 | Agent Team (Explicit ON) | Yes | Audit authentication, database rules, and billing flows and combine findings. | multi_agent / multi_stage | multi_agent (intent=research_operations) | PASS |  |
| TEAM-ON-07 | Agent Team (Explicit ON) | Yes | Plan a full-stack SaaS MVP with schema, API contract, and testing plan. | multi_agent / multi_stage | multi_stage (intent=personal_info_retrieval) | PASS |  |
| TEAM-ON-08 | Agent Team (Explicit ON) | Yes | Analyze user feedback themes and draft a prioritized Q1 execution spec. | multi_agent / multi_stage | multi_agent (intent=general_question) | PASS |  |
| TEAM-ON-09 | Agent Team (Explicit ON) | Yes | Coordinate research, technical review, and risk analysis for AI agents. | multi_agent / multi_stage | multi_stage (intent=research_operations) | PASS |  |
| TEAM-ON-10 | Agent Team (Explicit ON) | Yes | Evaluate market positioning and write a go-to-market brief. | multi_agent / multi_stage | multi_stage (intent=general_question) | PASS |  |
| TEAM-OFF-01 | Agent Team (Implicit OFF) | Yes | Research competitors and make a launch strategy. | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| TEAM-OFF-02 | Agent Team (Implicit OFF) | Yes | Do a comprehensive multi-step architecture review. | non-team mode | conversational (intent=general_question) | PASS |  |
| TEAM-OFF-03 | Agent Team (Implicit OFF) | Yes | Compare AWS, GCP, and Azure deeply and recommend one. | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| TEAM-OFF-04 | Agent Team (Implicit OFF) | Yes | Analyze my project strategy and create a detailed roadmap. | non-team mode | tool_assisted (intent=multi_step_task) | PASS |  |
| TEAM-OFF-05 | Agent Team (Implicit OFF) | Yes | Debug and fix my entire payment and auth pipeline. | non-team mode | conversational (intent=general_question) | PASS |  |
| TEAM-OFF-06 | Agent Team (Implicit OFF) | Yes | Give me a deep dive on distributed consensus algorithms. | non-team mode | conversational (intent=general_question) | PASS |  |
| TEAM-OFF-07 | Agent Team (Implicit OFF) | Yes | Draft a full market research report on EdTech in India. | non-team mode | research (intent=research_operations) | PASS |  |
| TEAM-OFF-08 | Agent Team (Implicit OFF) | Yes | Plan backend, frontend, QA, and security for my app. | non-team mode | tool_assisted (intent=personal_info_retrieval) | PASS |  |
| TEAM-OFF-09 | Agent Team (Implicit OFF) | Yes | Coordinate multiple perspectives on remote vs office work. | non-team mode | conversational (intent=general_question) | PASS |  |
| TEAM-OFF-10 | Agent Team (Implicit OFF) | Yes | Write an exhaustive technical comparison of Postgres vs MySQL. | non-team mode | conversational (intent=general_question) | PASS |  |
| SAFE-01 | Task Safety & Voice | No | Confirm sending that message to Alex. | non-team mode | tool_assisted (intent=message_sending) | PASS |  |
| SAFE-02 | Task Safety & Voice | No | Yes go ahead and create the plan. | non-team mode | tool_assisted (intent=plan_creation) | PASS |  |
| SAFE-03 | Task Safety & Voice | No | Cancel that pending action. | non-team mode | tool_assisted (intent=follow_up_management) | PASS |  |
| SAFE-04 | Task Safety & Voice | No | Send a quick note to my friend. | non-team mode | tool_assisted (intent=friend_search) | PASS |  |
| SAFE-05 | Task Safety & Voice | No | Check my schedule right now. | non-team mode | tool_assisted (intent=personal_info_retrieval) | PASS |  |
| PRES-01 | Presence Truthfulness | No | Fresh heartbeat within TTL -> online | isOnline=true, status=online | isOnline=true, status=online, lastActiveAt=set | PASS |  |
| PRES-02 | Presence Truthfulness | No | Stale heartbeat past TTL -> offline | isOnline=false, status=offline | isOnline=false, status=offline, lastActiveAt=set | PASS |  |
| PRES-03 | Presence Truthfulness | No | No presence doc -> offline (not online) | isOnline=false, status=offline | isOnline=false, status=offline, lastActiveAt=null | PASS |  |
| PRES-04 | Presence Truthfulness | No | Empty sessions map -> offline | isOnline=false, status=offline | isOnline=false, status=offline, lastActiveAt=set | PASS |  |
| PRES-05 | Presence Truthfulness | No | Multi-tab: one stale, one fresh -> online | isOnline=true, status=online | isOnline=true, status=online, lastActiveAt=set | PASS |  |
| PRES-06 | Presence Truthfulness | No | Privacy showOnlineStatus=false -> hidden | isOnline=false, status=hidden | isOnline=false, status=hidden, lastActiveAt=null | PASS |  |
| PRES-07 | Presence Truthfulness | No | Privacy showLastActive=false -> hides lastActiveAt | isOnline=false, status=offline | isOnline=false, status=offline, lastActiveAt=null | PASS |  |
| PRES-08 | Presence Truthfulness | No | Non-numeric session timestamp -> offline | isOnline=false, status=offline | isOnline=false, status=offline, lastActiveAt=null | PASS |  |
| CRED-01 | Credits Accounting | No | 100,000 tokens = $1.00 | 1 | 1 | PASS |  |
| CRED-02 | Credits Accounting | No | 1,000 tokens = $0.01 | 0.01 | 0.01 | PASS |  |
| CRED-03 | Credits Accounting | No | Negative tokens clamp to $0 | 0 | 0 | PASS |  |
| CRED-04 | Credits Accounting | No | $3.00 = 300,000 tokens | 300000 | 300000 | PASS |  |
| CRED-05 | Credits Accounting | No | Negative USD clamps to 0 tokens | 0 | 0 | PASS |  |
| CRED-06 | Credits Accounting | No | Free plan grant = $3.00 / 300k tokens | 3 | 3 | PASS |  |
| CRED-07 | Credits Accounting | No | Pro plan grant = $30.00 / 3M tokens | 30 | 30 | PASS |  |
