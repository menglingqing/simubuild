# Business Data Context Design

> Date: 2026-07-06
> Status: Approved for phase-one implementation
> Scope: Add a business-facing data center that lets merchandise planners upload multi-table CSV exports and use data summaries to bound consulting questions.

## 1. Product Goal

SimuBuild should let a fashion merchandise planner attach real business data to a consulting project without turning the product into a database console. The data should help the first consulting step answer: what facts are available, what can be judged from those facts, and what still requires simulated customer research or external market evidence.

## 2. First-Phase Scope

Build a `业务数据` navigation module and a dataset upload flow for MySQL-exported CSV folders. The first phase supports multiple CSV files per dataset, automatic table recognition, lightweight profiling, semantic field mapping, and project-level dataset selection.

First phase does:

- Add a `业务数据` page to the main navigation.
- Upload multiple CSV files as one dataset.
- Recognize common fashion PLM tables: product SPU, SKU, order, and customer.
- Store file metadata, row counts, field samples, sensitive-field flags, and semantic summaries.
- Let the home consultation screen select a dataset before creating a project.
- Inject selected dataset context into the scoping step so the first artifact can state data coverage and boundaries.

First phase does not:

- Connect directly to MySQL.
- Add MCP.
- Run arbitrary LLM-generated SQL.
- Build a full BI dashboard.
- Persist full normalized warehouse tables.
- Use raw personal fields in prompts.

## 3. User Experience

### Navigation

Add a top-level module named `业务数据` in the left navigation near `项目`. The label should be business-facing, not technical; avoid `数据库`, `数据源管理`, or `SQL`.

### Business Data Page

The page has three zones:

- Dataset list: name, table count, total row count, date range, status, supported consulting scenarios.
- Upload panel: dataset name plus multiple CSV files or a folder selection where supported by the browser.
- Dataset detail: recognized tables, key columns, semantic mappings, data quality notes, and excluded sensitive fields.

### Consultation Entry

The home prompt area adds a compact selector:

```text
业务数据：未选择
```

When selected:

```text
业务数据：2024-2025 服装销售数据
```

The user can still start a consultation without data. Data is advisory context, not a required input.

## 4. Data Model

Use `Dataset` as the product-level concept. A dataset contains multiple `DatasetTable` records.

```text
datasets
  id
  name
  status
  table_count
  total_rows
  date_range_json
  supported_scenarios_json
  semantic_summary_json
  quality_notes_json
  created_at

dataset_tables
  id
  dataset_id
  logical_name
  original_filename
  file_path
  file_size
  row_count
  columns_json
  sensitive_columns_json
  semantic_columns_json
  sample_data
  created_at
```

The existing `projects.data_source_id` field can store either a legacy single-CSV `DataSource` id or a new `Dataset` id. The loader should try `Dataset` first, then fall back to legacy `DataSource`.

## 5. Table Recognition

Recognize table roles by filename and column hints:

| Logical table | Filename hints | Column hints |
|---|---|---|
| `spu` | `spu`, `product` | `spu_id`, `title`, `market_time`, `season`, `style` |
| `sku` | `sku` | `sku_id`, `spu_id`, `color_name`, `size_name`, `sale_price` |
| `order` | `order`, `sale` | `order_id`, `custom_id`, `sku_id`, `spu_id`, `sum_sale_price`, `pay_time` |
| `customer` | `custom`, `customer`, `member` | `custom_id`, `sex`, `province_name`, `total_consumption`, `consume_count` |

Unknown files can be stored as `other`, but they should not be used in consulting context until mapped.

## 6. Semantic Mapping

Map technical columns into merchandise-planning language. Examples:

- `spu_id` -> 商品款ID
- `sku_id` -> SKU ID
- `custom_id` -> 顾客ID
- `sale_price` -> 标价
- `sum_sale_price` -> 销售金额
- `sum_amount` -> 销售件数
- `market_time` -> 上市时间
- `season` -> 季节
- `style` -> 风格
- `main_fabric` -> 主面料

Sensitive columns such as `real_name`, `mobile_phone`, `addr`, and `head_img_url` are stored only as excluded-field metadata. They must not be injected into LLM prompts.

## 7. Harness Integration

When a project has a selected dataset, `ScopingSkill` receives a `business_data_context` object under `requirement_spec`.

```json
{
  "dataset_id": "dataset_x",
  "dataset_name": "2024-2025 服装销售数据",
  "tables": [
    {"logical_name": "spu", "row_count": 20927, "business_name": "商品款表"},
    {"logical_name": "sku", "row_count": 199458, "business_name": "SKU表"}
  ],
  "supported_scenarios": ["爆款复盘", "价格带判断", "客群购买分析"],
  "coverage_notes": ["可支持历史销售、价格带、商品结构和会员购买分析"],
  "missing_context": ["不包含竞品实时表现", "不包含社媒趋势", "不包含未购买顾客真实阻碍"],
  "sensitive_fields_excluded": ["real_name", "mobile_phone", "addr"]
}
```

The scoping artifact should include a concise `本次可用业务数据` section explaining available facts and limits.

## 8. Architecture

```text
Frontend
  BusinessDataPage
  HomePage dataset selector
        |
Backend API
  /api/datasets
        |
Data Context Layer
  csv_ingestion.py
  profiling.py
  semantics.py
  context_service.py
        |
Storage
  uploaded CSV files
  Dataset metadata tables
        |
Harness
  ScopingSkill reads business_data_context
```

No MCP is required in phase one. MySQL and MCP can be added later behind a connector boundary after the product value is validated.

## 9. Error Handling

- Non-CSV files are skipped with a quality note.
- Empty CSV files are rejected for that table.
- Files over the upload limit are rejected before parsing.
- If no known table is recognized, the dataset is stored with status `needs_mapping`.
- If a selected dataset is missing, project creation still works but scoping proceeds without data context.

## 10. Success Criteria

- A user can upload the four CSV files currently in `raw-data/` as one dataset.
- The app recognizes SPU, SKU, order, and customer tables.
- The business data page shows table counts, semantic mappings, quality notes, and supported consulting scenarios.
- The home page can create a project with a selected dataset.
- The first consulting artifact names available data, what it can support, and what it cannot support.

## 11. Adversarial Review

Risk: users think this is a BI product.
Mitigation: keep the UI centered on consultation readiness, not dashboards or SQL.

Risk: LLM sees personal information.
Mitigation: sensitive columns are excluded from context and only listed as redacted metadata.

Risk: metrics are wrong because joins are not modeled yet.
Mitigation: phase one only uses schema/profile summaries, not multi-table metric calculations.

Risk: CSV exports are mistaken for live data.
Mitigation: show upload time and available time ranges; avoid language implying real-time sync.

Risk: dynamic data context makes harness brittle.
Mitigation: inject one stable `business_data_context` object and keep consulting skills free of file parsing logic.
