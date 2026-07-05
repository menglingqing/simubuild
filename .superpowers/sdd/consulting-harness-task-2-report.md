# Consulting Harness Task 2 Report

## Summary

Implemented the demo customer source for research customer selection and interview event generation.

Changed files:
- `backend/app/agents/customer_source.py`
- `backend/tests/test_customer_source.py`
- `backend/app/agents/subagent.py`

`backend/app/agents/subagent.py` was changed only to lazy-import the LLM helper inside `_run_one_subagent`. This was required because the exact Task 2 test command uses a Python runtime without `langchain_openai`; importing `customer_source.py` imports `subagent.py`, so the eager LLM import prevented all Task 2 tests from loading. The dispatcher already handles per-subagent exceptions, so lazy import preserves behavior when dependencies exist and allows deterministic demo event generation when they do not.

## TDD Red

Command:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_customer_source
```

Output:

```text
EEE
======================================================================
ERROR: test_customer_groups_change_by_intent (backend.tests.test_customer_source.DemoCustomerSourceTests.test_customer_groups_change_by_intent)
----------------------------------------------------------------------
Traceback (most recent call last):
  File "/Users/apple/Desktop/simubuild-claude/backend/tests/test_customer_source.py", line 6, in test_customer_groups_change_by_intent
    from app.agents.customer_source import customer_groups_for_intent
ModuleNotFoundError: No module named 'app.agents.customer_source'

======================================================================
ERROR: test_interview_customers_returns_interviews_and_research_events (backend.tests.test_customer_source.DemoCustomerSourceTests.test_interview_customers_returns_interviews_and_research_events)
----------------------------------------------------------------------
Traceback (most recent call last):
  File "/Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/lib/python3.12/asyncio/runners.py", line 118, in run
    return self._loop.run_until_complete(task)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "/Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/lib/python3.12/asyncio/base_events.py", line 691, in run_until_complete
    return future.result()
           ^^^^^^^^^^^^^^^
  File "/Users/apple/Desktop/simubuild-claude/backend/tests/test_customer_source.py", line 28, in test_interview_customers_returns_interviews_and_research_events
    from app.agents.customer_source import DemoCustomerSource
ModuleNotFoundError: No module named 'app.agents.customer_source'

======================================================================
ERROR: test_select_customers_returns_eight_to_ten_customers_with_profiles (backend.tests.test_customer_source.DemoCustomerSourceTests.test_select_customers_returns_eight_to_ten_customers_with_profiles)
----------------------------------------------------------------------
Traceback (most recent call last):
  File "/Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/lib/python3.12/asyncio/runners.py", line 118, in run
    return self._loop.run_until_complete(task)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "/Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/lib/python3.12/asyncio/base_events.py", line 691, in run_until_complete
    return future.result()
           ^^^^^^^^^^^^^^^
  File "/Users/apple/Desktop/simubuild-claude/backend/tests/test_customer_source.py", line 13, in test_select_customers_returns_eight_to_ten_customers_with_profiles
    from app.agents.customer_source import DemoCustomerSource
ModuleNotFoundError: No module named 'app.agents.customer_source'

----------------------------------------------------------------------
Ran 3 tests in 0.005s

FAILED (errors=3)
```

## Intermediate Failure

After adding `customer_source.py`, the same command failed because `subagent.py` eagerly imported an unavailable optional LLM dependency in the required runtime.

Command:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_customer_source
```

Key output:

```text
ModuleNotFoundError: No module named 'langchain_openai'

----------------------------------------------------------------------
Ran 3 tests in 0.011s

FAILED (errors=3)
```

## TDD Green

Command:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_customer_source
```

Output:

```text
...
----------------------------------------------------------------------
Ran 3 tests in 0.010s

OK
```

## Task 2 Review Fix

Added a deterministic local fallback in `DemoCustomerSource` for failed, empty, or dependency-error interview payloads. The fallback keeps research events as `customer_interview` and generates Chinese first-person customer feedback from the selected persona, research context, and first question. Tests now assert demo interviews have non-empty responses and that event voices do not start with `访谈失败` or contain `No module named`.

Command:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_customer_source
```

Output:

```text
....
----------------------------------------------------------------------
Ran 4 tests in 0.010s

OK
```

## Task 2 route demo customer source fix

Command:
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_customer_source backend.tests.test_consulting_harness backend.tests.test_merchandise_scoping backend.tests.test_scoping_copy_static

Output:
..............
----------------------------------------------------------------------
Ran 14 tests in 0.040s

OK

Report:
- Changed run_skill persona_call to use DemoCustomerSource().interview_customers(...) so langchain_openai import failures are replaced by local fallback customer voices.
- Built research context from loaded state and requirement_spec/_consulting_harness, including intent, user_input, category, and target_customer when present.
- Added a focused route-level regression that patches raw dispatch failures and verifies clean Discovery interview answers.

