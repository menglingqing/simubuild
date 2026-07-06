import tempfile
import unittest
from pathlib import Path


class BusinessDataProfilingTests(unittest.TestCase):
    def _csv(self, directory: Path, name: str, content: str) -> Path:
        path = directory / name
        path.write_text(content, encoding="utf-8")
        return path

    def test_profile_recognizes_fashion_tables_and_semantics(self):
        from app.data_context.profiling import profile_csv_file

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            spu = self._csv(
                root,
                "plmc_biz_clothing_spu.csv",
                "spu_id,title,sale_price,market_time,season,style,main_fabric\n"
                "s1,通勤针织衫,399,2024-03-01,春季,通勤,羊毛\n",
            )
            order = self._csv(
                root,
                "plmc_biz_clothing_order.csv",
                "order_id,custom_id,sku_id,spu_id,sum_sale_price,sum_amount,pay_time,mobile_phone\n"
                "o1,c1,k1,s1,399,1,2024-03-05,13800000000\n",
            )

            spu_profile = profile_csv_file(spu)
            order_profile = profile_csv_file(order)

        self.assertEqual(spu_profile["logical_name"], "spu")
        self.assertEqual(order_profile["logical_name"], "order")
        self.assertIn({"column": "sale_price", "business_name": "标价"}, spu_profile["semantic_columns"])
        self.assertIn({"column": "sum_sale_price", "business_name": "销售金额"}, order_profile["semantic_columns"])
        self.assertIn("mobile_phone", order_profile["sensitive_columns"])
        self.assertEqual(order_profile["row_count"], 1)

    def test_build_dataset_summary_reports_supported_scenarios_and_limits(self):
        from app.data_context.profiling import build_dataset_summary

        summary = build_dataset_summary([
            {"logical_name": "spu", "row_count": 10, "sensitive_columns": [], "semantic_columns": []},
            {"logical_name": "sku", "row_count": 20, "sensitive_columns": [], "semantic_columns": []},
            {"logical_name": "order", "row_count": 30, "sensitive_columns": ["mobile_phone"], "semantic_columns": []},
            {"logical_name": "customer", "row_count": 40, "sensitive_columns": ["real_name"], "semantic_columns": []},
        ])

        self.assertEqual(summary["table_count"], 4)
        self.assertEqual(summary["total_rows"], 100)
        self.assertIn("爆款复盘", summary["supported_scenarios"])
        self.assertIn("价格带判断", summary["supported_scenarios"])
        self.assertIn("客群购买分析", summary["supported_scenarios"])
        self.assertIn("mobile_phone", summary["sensitive_fields_excluded"])
        self.assertIn("不包含竞品实时表现", summary["missing_context"])

    def test_render_business_data_context_excludes_sensitive_values(self):
        from app.data_context.service import build_business_data_context

        context = build_business_data_context(
            dataset_id="dataset_demo",
            dataset_name="2024 销售数据",
            table_profiles=[
                {
                    "logical_name": "customer",
                    "business_name": "顾客表",
                    "row_count": 2,
                    "sensitive_columns": ["real_name", "mobile_phone"],
                    "semantic_columns": [{"column": "custom_id", "business_name": "顾客ID"}],
                }
            ],
            summary={
                "supported_scenarios": ["客群购买分析"],
                "coverage_notes": ["可支持会员购买分析"],
                "missing_context": ["不包含未购买顾客真实阻碍"],
                "sensitive_fields_excluded": ["real_name", "mobile_phone"],
            },
        )

        self.assertEqual(context["dataset_id"], "dataset_demo")
        self.assertEqual(context["tables"][0]["business_name"], "顾客表")
        self.assertIn("real_name", context["sensitive_fields_excluded"])
        self.assertNotIn("13800000000", str(context))
