# Research this plugin's numbers rest on

Checked 2026-11-30. Short quotes only; the full texts stay with their authors at the links.

| Source | Author | Quote | Backs |
|---|---|---|---|
| [Context Rot: How Increasing Input Tokens Impacts LLM Performance](https://research.trychroma.com/context-rot), Chroma technical report, 14 July 2025 | Kelly Hong, Anton Troynikov, Jeff Huber | "their performance grows increasingly unreliable as input length grows." | decision 0002: compact well before full |
| [Context Window Management: 50 Sessions of Data](https://blakecrosley.com/en/blog/context-window-management), 8 Feb 2026 | Blake Crosley | "In my measurements across 50 sessions, quality degradation begins at approximately 60% context utilization" | decision 0002: the 50–65% range (one person's measurements, not a study) |
| [Context Engineering - Short-Term Memory Management with Sessions](https://developers.openai.com/cookbook/examples/agents_sdk/session_memory), OpenAI Cookbook | OpenAI | "Context Trimming – dropping older turns while keeping the last N turns." | decision 0003: keep the last exchanges word for word |
| [Compaction](https://learn.microsoft.com/en-us/agent-framework/agents/conversations/compaction), Microsoft Agent Framework docs | Microsoft | "A MessageGroup represents logically related messages that must be kept or removed together." | decision 0003: count whole exchanges, not single messages |
