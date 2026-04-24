# Setup Guide

This guide explains how to run `state-policy-rag-ui` against the `state-policy-rag-starter` backend.

## Before You Start

You need:

- Git
- Node.js `18+`
- npm
- a browser
- the `state-policy-rag-starter` backend already installed and running

If you are a beginner, start with the backend first, then come back to this repo.

## 1. Start The Backend First

The UI depends on the backend project:

- [`state-policy-rag-starter`](https://github.com/nprasann/state-policy-rag-starter)

Before launching the UI, confirm the backend is ready:

```bash
curl http://127.0.0.1:8080/ready
curl http://127.0.0.1:8081/ready
```

If those do not return `{"status":"ready"}`, fix the backend first.

## 2. Install UI Dependencies

```bash
cd /Volumes/HappyFam/genai-projects/state-policy-rag-ui
npm install
```

## 3. Start The UI

```bash
npm run web
```

## 4. Confirm The In-App API Settings

Use these values in the config panel:

- `RAG Service URL`: `http://127.0.0.1:8081`
- `MCP Service URL`: `http://127.0.0.1:8080`
- `User Header`: `test.user@state.gov`

Then click `Apply settings`.

## 5. Ask A Test Question

A good first test is:

`What does the policy require the State Agency to display on the website home page?`

Expected result:

- the conversation panel shows an answer
- the sources panel shows retrieved policy chunks

## 6. Troubleshooting

### The UI says the backend has errors

Check:

```bash
curl http://127.0.0.1:8080/health
curl http://127.0.0.1:8081/health
```

### The UI keeps saying “querying the starter backend”

This usually means the backend is still processing a request, often due to local Ollama latency.

Check backend readiness again:

```bash
curl http://127.0.0.1:8080/ready
curl http://127.0.0.1:8081/ready
```

### `localhost` works inconsistently

On this setup, `127.0.0.1` was more reliable than `localhost`, so prefer `127.0.0.1` in the UI settings.

### Mobile device testing

On a physical phone, replace `127.0.0.1` with your computer’s LAN IP because loopback points to the device itself, not your Mac.

## License Notes

This UI repo itself is a frontend codebase, but your full working stack also depends on:

- Node.js packages
- Expo / React Native packages
- Docker Desktop if you use the backend locally
- model licenses and usage terms in `state-policy-rag-starter`

For enterprise or government use, follow your normal open-source and software approval process.
