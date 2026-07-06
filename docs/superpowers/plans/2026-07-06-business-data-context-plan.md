# Business Data Context Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build phase-one business data context so users can upload multi-table CSV datasets and use them to improve consulting scoping.

**Architecture:** Add dataset metadata tables and a focused data-context layer that profiles CSV files, recognizes fashion PLM table roles, and produces a safe `business_data_context` summary. The frontend adds a `业务数据` page and a home-page dataset selector; the harness consumes only the summary object, not raw files.

**Tech Stack:** FastAPI, SQLAlchemy async models, Python CSV parsing, React + TypeScript, Vite, existing unittest and node static tests.

## Global Constraints

- First phase supports multi-CSV upload only; no MySQL direct connection.
- No MCP in phase one.
- Do not expose personal fields such as `real_name`, `mobile_phone`, `addr`, or `head_img_url` to prompts.
- Do not run arbitrary SQL or generate calculated business metrics from multi-table joins in phase one.
- Existing single-CSV `DataSource` routes must keep working.
- `projects.data_source_id` may reference either a new Dataset id or a legacy DataSource id.

---

## File Structure

- Create `backend/app/data_context/profiling.py`: CSV table recognition, column samples, sensitive fields, semantic mappings, scenario support.
- Create `backend/app/data_context/service.py`: dataset serialization and project context helpers.
- Modify `backend/app/db/models.py`: add `Dataset` and `DatasetTable`.
- Create `backend/app/api/datasets.py`: upload/list/detail/delete APIs.
- Modify `backend/app/main.py`: register dataset router.
- Modify `backend/app/api/steps.py`: inject selected dataset context into consulting state.
- Modify `backend/app/agents/skills.py`: render business data context in scoping artifact.
- Modify `frontend/src/lib/api.ts`: add Dataset types and API helpers.
- Create `frontend/src/pages/BusinessDataPage.tsx`: business-facing dataset UI.
- Modify `frontend/src/App.tsx`: add `/business-data` route.
- Modify `frontend/src/components/AppShell.tsx`: add `业务数据` nav item.
- Modify `frontend/src/pages/HomePage.tsx`: add dataset selector and pass selected id to `createProject`.
- Create `backend/tests/test_business_data_context.py`: profiling and context tests.
- Create `frontend/tests/business-data-navigation.test.mjs`: static route/nav/API tests.

## Tasks

### Task 1: Backend Data Context Core

- [ ] Write failing tests for table recognition, sensitive-field exclusion, semantic mapping, and supported scenarios.
- [ ] Implement `backend/app/data_context/profiling.py`.
- [ ] Add Dataset and DatasetTable models.
- [ ] Run backend data-context tests.

### Task 2: Dataset API

- [ ] Write failing tests or smoke-level unit coverage for dataset serialization.
- [ ] Implement multi-file upload/list/detail/delete routes in `backend/app/api/datasets.py`.
- [ ] Register router in `backend/app/main.py`.
- [ ] Run backend tests.

### Task 3: Harness Scoping Integration

- [ ] Write failing test showing business data context can be rendered without raw sensitive values.
- [ ] Add dataset context loader in `backend/app/data_context/service.py`.
- [ ] Inject context in `backend/app/api/steps.py`.
- [ ] Render `本次可用业务数据` in `ScopingSkill`.
- [ ] Run focused harness/scoping tests.

### Task 4: Frontend Business Data Module

- [ ] Write failing static frontend test for `/business-data`, nav label, API helpers, and home selector.
- [ ] Add Dataset types/API helpers in `frontend/src/lib/api.ts`.
- [ ] Create `BusinessDataPage`.
- [ ] Add route and nav item.
- [ ] Add home dataset selector and pass selected dataset id to `createProject`.
- [ ] Run frontend static tests and build.

### Task 5: Verification

- [ ] Run backend focused tests.
- [ ] Run frontend static tests.
- [ ] Run `npm run build`.
- [ ] Verify `git diff --check`.

## Self-Review

This plan covers phase-one upload, metadata, frontend navigation, project selection, and scoping integration. It intentionally excludes MySQL, MCP, DuckDB metric queries, and multi-table BI calculations.
