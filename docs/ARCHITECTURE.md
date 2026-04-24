# UI Architecture

This document explains how `state-policy-rag-ui` fits into the broader `state-policy-rag-starter` system.

## Role Of This Repo

`state-policy-rag-ui` is the frontend client for the backend stack provided by [`state-policy-rag-starter`](https://github.com/nprasann/state-policy-rag-starter).

It does not implement retrieval, vector search, or generation itself.

Instead, it:

- calls backend health endpoints
- sends user questions to the RAG API
- calls MCP policy search for source inspection
- renders answer and source evidence in a chat-style workflow

## High-Level View

```mermaid
flowchart LR
    User["Web / Mobile User"] --> UI["state-policy-rag-ui<br/>Expo / React Native"]
    UI --> MCP["mcp_server<br/>:8080"]
    UI --> RAG["rag_service<br/>:8081"]
    MCP --> Qdrant["Qdrant"]
    RAG --> MCP
    RAG --> Ollama["Ollama"]
```

## Current Request Flow

1. The UI checks backend health
2. The user submits a question
3. The UI calls `POST /search_policies` on `mcp_server`
4. The UI calls `POST /ask` on `rag_service`
5. The answer is shown in the conversation pane
6. Supporting chunks are shown in the sources panel

## Current UI Responsibilities

- maintain local API configuration
- manage loading and error states
- render messages and citations
- render retrieved source chunks
- keep the backend integration explicit and inspectable

## Current Backend Assumptions

The UI assumes:

- `mcp_server` is reachable at `127.0.0.1:8080`
- `rag_service` is reachable at `127.0.0.1:8081`
- both services expose `/health`
- both services expose `/ready`
- the backend is already ingested and ready for policy search

## Design Notes

- `127.0.0.1` is the preferred local path on this setup because `localhost` was inconsistent during testing
- the UI keeps MCP and RAG URLs separate so the backend topology remains visible
- the UI currently uses direct fetch calls rather than a more abstract client layer to keep early-stage debugging simple

## Near-Term Improvements

- move API calls into a dedicated client module
- add settings persistence
- add response streaming
- add conversation persistence
- add source expansion and better citation UX
