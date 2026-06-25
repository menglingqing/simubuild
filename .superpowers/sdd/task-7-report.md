# Task 7 Report

## Fix for health check timeout

**Problem:** The health check loop in `build_and_run()` used `for _ in range(30):` with `requests.get(timeout=2)` + `time.sleep(1)`, allowing the wall-clock timeout to reach ~90s instead of the intended 30s.

**Fix:** Replaced the fixed-iteration `for` loop with a wall-clock guard using `time.monotonic()`:

```python
deadline = time.monotonic() + 30
while time.monotonic() < deadline:
    try:
        resp = requests.get(preview_url, timeout=2)
        if resp.status_code == 200:
            break
    except requests.RequestException:
        pass
    time.sleep(1)
else:
    self.stop(project_id)
    raise SandboxError("Preview container failed to start within 30s", "SANDBOX_TIMEOUT")
```

**File changed:** `/Users/apple/simubuild/backend/app/sandbox/manager.py`

**Tests:** 2/2 passed (test_allocate_port_is_in_range, test_allocate_port_no_duplicate)
