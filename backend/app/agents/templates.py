"""
Professional report templates for the consulting pipeline.
Each template defines a structured outline that the Coder agent
uses to generate interactive HTML reports.
"""

import json

TEMPLATES = {
    "tpl_industry_trend": {
        "id": "tpl_industry_trend",
        "name": "行业趋势报告",
        "match_keywords": ["行业", "市场", "大盘", "趋势", "宏观", "整体"],
        "structure": [
            {"section": "执行摘要", "fields": ["行业核心结论", "关键趋势(3-5条)", "主要机会", "主要风险", "对品牌启示"]},
            {"section": "行业大盘", "fields": ["市场规模(亿元)", "增长率(%)", "行业集中度", "增长驱动因素"], "chart": "bar"},
            {"section": "消费者变化", "fields": ["人群结构变化", "购买频次", "价格敏感度", "风格偏好", "场景偏好"], "chart": "radar"},
            {"section": "品类趋势", "fields": ["高增长品类", "稳定品类", "下滑品类", "新兴品类"], "chart": "table"},
            {"section": "渠道趋势", "fields": ["线上占比", "线下占比", "直播增速", "私域渗透率"]},
            {"section": "竞争格局", "fields": ["头部品牌", "新兴品牌", "价格带分布"], "chart": "scatter"},
            {"section": "未来展望", "fields": ["1年趋势预判", "3年趋势预判", "机会判断", "风险判断"]},
        ],
    },
    "tpl_consumer_insight": {
        "id": "tpl_consumer_insight",
        "name": "消费者洞察报告",
        "match_keywords": ["消费者", "顾客", "人群", "洞察", "画像", "行为", "偏好"],
        "structure": [
            {"section": "核心结论", "fields": ["研究发现(一句话)", "主要消费人群", "关键购买动机", "主要决策阻碍"]},
            {"section": "研究方法", "fields": ["样本来源", "调研方式", "样本量", "覆盖城市", "覆盖年龄"]},
            {"section": "消费人群画像", "fields": ["年龄分布", "城市等级", "收入水平", "职业分布", "生活方式", "消费能力"], "chart": "pie"},
            {"section": "购买行为", "fields": ["购买频次", "渠道偏好", "客单价区间", "决策周期", "信息获取渠道"], "chart": "bar"},
            {"section": "购买动机", "fields": ["通勤需要(%)", "社交需要(%)", "舒适需要(%)", "悦己消费(%)", "身份表达(%)", "性价比(%)"], "chart": "radar"},
            {"section": "风格偏好", "fields": ["通勤风", "休闲风", "运动风", "简约风", "高级感", "新中式"], "chart": "bar"},
            {"section": "品类偏好", "fields": ["连衣裙", "外套", "衬衫", "T恤", "裤装", "针织", "运动服"], "chart": "bar"},
            {"section": "价格接受度", "fields": ["各品类价格带", "溢价接受理由", "价格敏感因素"], "chart": "table"},
            {"section": "消费痛点", "fields": ["尺码不准", "质量不稳定", "款式同质化", "不好搭配", "退换麻烦"], "chart": "bar"},
            {"section": "品牌启示", "fields": ["产品启示", "价格启示", "内容启示", "渠道启示"]},
        ],
    },
    "tpl_category_trend": {
        "id": "tpl_category_trend",
        "name": "品类趋势报告",
        "match_keywords": ["品类", "商品", "单品", "款式", "SKU", "类目"],
        "structure": [
            {"section": "品类结论", "fields": ["增长判断", "竞争状态", "机会点", "风险点"]},
            {"section": "市场规模", "fields": ["市场规模(亿元)", "增速(%)", "渗透率(%)", "季节性特征"], "chart": "line"},
            {"section": "人群分析", "fields": ["核心购买人群", "潜力人群", "高价值人群", "年龄偏好", "城市偏好"], "chart": "pie"},
            {"section": "价格带分析", "fields": ["入门价", "主流价", "中高价", "高端价", "各价格带表现"], "chart": "bar"},
            {"section": "风格分析", "fields": ["主流风格", "增长风格", "小众风格", "风格变化趋势"], "chart": "area"},
            {"section": "商品特征", "fields": ["颜色", "版型", "面料", "长度", "工艺", "图案", "细节"]},
            {"section": "渠道表现", "fields": ["货架电商", "内容电商", "直播电商", "线下门店", "私域"], "chart": "bar"},
            {"section": "典型品牌案例", "fields": ["代表品牌", "代表商品", "价格策略", "内容策略"]},
            {"section": "未来机会", "fields": ["新场景", "新人群", "新风格", "新价格带", "新渠道"]},
        ],
    },
    "tpl_platform_trend": {
        "id": "tpl_platform_trend",
        "name": "平台服饰趋势报告",
        "match_keywords": ["平台", "抖音", "天猫", "小红书", "电商", "直播间", "内容"],
        "structure": [
            {"section": "核心结论", "fields": ["平台增长情况", "消费趋势", "人群变化", "品类机会"]},
            {"section": "平台大盘", "fields": ["GMV变化", "订单量变化", "用户规模", "客单价", "搜索热度"], "chart": "line"},
            {"section": "人群趋势", "fields": ["年龄结构", "城市结构", "性别结构", "消费层级", "兴趣标签"], "chart": "pie"},
            {"section": "搜索趋势", "fields": ["热搜品类", "热搜风格", "热搜颜色", "热搜场景", "搜索词增长榜"], "chart": "table"},
            {"section": "内容趋势", "fields": ["热门话题", "热门笔记类型", "达人类型", "高互动特征"], "chart": "bar"},
            {"section": "品类趋势", "fields": ["高增长品类", "高转化品类", "高复购品类", "潜力新品类"], "chart": "bar"},
            {"section": "风格趋势", "fields": ["热门风格", "人群分布", "内容表达", "变化周期"]},
            {"section": "价格带趋势", "fields": ["主流成交价", "高增长价", "各人群价", "各品类价"], "chart": "table"},
            {"section": "商家机会", "fields": ["重点人群", "重点品类", "重点风格", "重点内容", "重点价格带"]},
        ],
    },
    "tpl_design_trend": {
        "id": "tpl_design_trend",
        "name": "设计趋势报告",
        "match_keywords": ["设计", "款式", "廓形", "剪裁", "图案", "细节", "搭配"],
        "structure": [
            {"section": "趋势总览", "fields": ["主题名称", "核心情绪", "生活方式背景", "适用品类"]},
            {"section": "色彩趋势", "fields": ["主色", "辅助色", "点缀色", "商业安全色", "趋势实验色"], "chart": "palette"},
            {"section": "面料趋势", "fields": ["天然面料", "功能面料", "舒适面料", "可持续面料"], "chart": "table"},
            {"section": "廓形趋势", "fields": ["宽松廓形", "收腰廓形", "短款廓形", "长款廓形", "Oversize"], "chart": "grid"},
            {"section": "图案趋势", "fields": ["花卉", "几何", "条纹", "格纹", "抽象", "民族", "品牌图案"]},
            {"section": "细节趋势", "fields": ["领型", "袖型", "口袋", "腰线", "拼接", "褶皱", "开衩"]},
            {"section": "搭配趋势", "fields": ["单品组合", "层次搭配", "色彩搭配", "场景搭配"]},
            {"section": "商业落地", "fields": ["适合大货的趋势", "适合测试的趋势", "高风险趋势", "可延展品类"]},
        ],
    },
    "tpl_color_trend": {
        "id": "tpl_color_trend",
        "name": "色彩趋势报告",
        "match_keywords": ["颜色", "色彩", "色调", "色系", "配色", "视觉"],
        "structure": [
            {"section": "色彩趋势总览", "fields": ["年度/季度方向", "主色调", "色彩情绪", "应用场景"]},
            {"section": "趋势背景", "fields": ["消费情绪", "生活方式变化", "文化趋势", "审美变化"]},
            {"section": "核心色彩", "fields": ["色彩名称", "色号", "情绪", "适用人群", "适用品类"], "chart": "palette"},
            {"section": "色彩组合", "fields": ["同色系", "对比色", "中性色", "高级感", "年轻化"], "chart": "grid"},
            {"section": "品类应用", "fields": ["外套", "连衣裙", "衬衫", "针织", "裤装", "配饰"], "chart": "table"},
            {"section": "渠道应用", "fields": ["线上视觉", "线下陈列", "种草内容", "商品详情页"]},
            {"section": "商业建议", "fields": ["安全色", "爆发色", "形象色", "测试色", "高风险色"]},
        ],
    },
    "tpl_fabric_trend": {
        "id": "tpl_fabric_trend",
        "name": "面料趋势报告",
        "match_keywords": ["面料", "材质", "触感", "功能", "成分", "纺织"],
        "structure": [
            {"section": "面料趋势总览", "fields": ["季度方向", "关键材质", "关键触感", "关键功能"]},
            {"section": "趋势背景", "fields": ["舒适需求", "功能需求", "环保需求", "高级感需求"]},
            {"section": "核心面料方向", "fields": ["棉麻", "羊毛", "针织", "牛仔", "真丝", "功能面料", "再生面料"], "chart": "grid"},
            {"section": "面料特征", "fields": ["触感", "垂感", "光泽", "透气性", "弹性", "肌理"], "chart": "radar"},
            {"section": "品类应用", "fields": ["外套", "衬衫", "连衣裙", "裤装", "针织", "运动服"], "chart": "table"},
            {"section": "风格应用", "fields": ["通勤", "休闲", "户外", "运动", "高级感", "新中式"]},
            {"section": "商业落地", "fields": ["适合大货", "适合形象款", "适合高端线", "高风险面料"]},
        ],
    },
    "tpl_competitive": {
        "id": "tpl_competitive",
        "name": "竞品分析报告",
        "match_keywords": ["竞品", "对手", "对标", "竞争", "比较", "对比"],
        "structure": [
            {"section": "研究范围", "fields": ["竞品品牌", "研究周期", "研究渠道", "研究品类"]},
            {"section": "竞品概览", "fields": ["品牌定位", "目标人群", "价格带", "主力品类", "品牌风格"], "chart": "table"},
            {"section": "商品结构", "fields": ["品类占比", "新品占比", "主推款占比", "折扣款占比"], "chart": "pie"},
            {"section": "价格带分析", "fields": ["整体价格带", "主销价", "高客单价", "引流价"], "chart": "bar"},
            {"section": "风格分析", "fields": ["核心风格", "季节风格", "新增风格", "内容传播风格"], "chart": "radar"},
            {"section": "爆款分析", "fields": ["爆款列表", "品类", "价格", "面料", "卖点", "评价"], "chart": "table"},
            {"section": "渠道分析", "fields": ["天猫", "抖音", "小红书", "线下门店", "直播"], "chart": "bar"},
            {"section": "内容分析", "fields": ["主推卖点", "视觉风格", "文案话术", "达人合作", "用户评价关键词"]},
            {"section": "竞品启示", "fields": ["可学习点", "可避开点", "差异化机会", "潜在风险"]},
        ],
    },
    "tpl_hot_product": {
        "id": "tpl_hot_product",
        "name": "爆款商品分析报告",
        "match_keywords": ["爆款", "畅销", "热卖", "主推", "选款", "TOP"],
        "structure": [
            {"section": "爆款定义", "fields": ["研究周期", "商品范围", "筛选标准"]},
            {"section": "爆款商品列表", "fields": ["商品名", "品类", "价格", "销量", "销售额", "售罄率", "评价数"], "chart": "table"},
            {"section": "爆款共性", "fields": ["品类共性", "价格共性", "颜色共性", "面料共性", "风格共性"], "chart": "radar"},
            {"section": "卖点分析", "fields": ["功能卖点", "风格卖点", "场景卖点", "情绪卖点", "搭配卖点"], "chart": "bar"},
            {"section": "用户评价", "fields": ["好评关键词", "差评关键词", "购买理由", "退货原因"], "chart": "wordcloud"},
            {"section": "内容表达", "fields": ["商品标题", "主图特征", "详情页结构", "短视频内容", "直播话术"]},
            {"section": "生命周期", "fields": ["上新期", "增长期", "爆发期", "稳定期", "衰退期"], "chart": "line"},
            {"section": "结论", "fields": ["核心原因", "可复制因素", "不可复制因素"]},
        ],
    },
    "tpl_brand_diagnosis": {
        "id": "tpl_brand_diagnosis",
        "name": "品牌诊断报告",
        "match_keywords": ["品牌", "诊断", "健康", "评估", "问题", "改善"],
        "structure": [
            {"section": "诊断结论", "fields": ["当前状态", "核心问题", "主要机会", "优先改善方向"]},
            {"section": "品牌定位", "fields": ["目标人群", "价格带", "风格定位", "品牌心智"], "chart": "radar"},
            {"section": "商品诊断", "fields": ["品类结构", "价格结构", "新品结构", "滞销结构", "风格一致性"], "chart": "pie"},
            {"section": "渠道诊断", "fields": ["线上表现", "线下表现", "直播表现", "私域表现"], "chart": "bar"},
            {"section": "用户诊断", "fields": ["新客占比", "老客占比", "会员贡献", "流失率", "用户反馈"], "chart": "pie"},
            {"section": "内容诊断", "fields": ["品牌视觉", "商品图", "短视频", "达人内容", "用户评价"]},
            {"section": "经营指标", "fields": ["销售额", "客单价", "转化率", "复购率", "售罄率", "退货率"], "chart": "table"},
            {"section": "改善建议", "fields": ["定位建议", "商品建议", "价格建议", "渠道建议", "内容建议"]},
        ],
    },
    "tpl_quarterly_review": {
        "id": "tpl_quarterly_review",
        "name": "季度复盘报告",
        "match_keywords": ["季度", "复盘", "回顾", "总结", "经营", "上月", "上季度"],
        "structure": [
            {"section": "季度总览", "fields": ["目标完成率", "核心指标", "亮点", "问题"]},
            {"section": "销售表现", "fields": ["销售额", "销量", "客单价", "毛利率", "售罄率", "折扣率", "退货率"], "chart": "table"},
            {"section": "品类表现", "fields": ["各品类销售额", "各品类售罄率", "增长品类", "下滑品类"], "chart": "bar"},
            {"section": "商品表现", "fields": ["TOP商品", "爆款", "滞销款", "高利润款", "高退货款"], "chart": "table"},
            {"section": "价格带表现", "fields": ["主销价", "高转化价", "高利润价", "低转化价"], "chart": "bar"},
            {"section": "渠道表现", "fields": ["线上", "线下", "直播", "私域"], "chart": "bar"},
            {"section": "用户表现", "fields": ["新客", "老客", "会员复购", "客群变化"], "chart": "pie"},
            {"section": "问题分析", "fields": ["商品问题", "价格问题", "渠道问题", "用户问题"]},
            {"section": "下季度建议", "fields": ["品类调整", "商品调整", "价格调整", "渠道调整"]},
        ],
    },
    "tpl_annual_strategy": {
        "id": "tpl_annual_strategy",
        "name": "年度战略报告",
        "match_keywords": ["年度", "战略", "规划", "目标", "全年", "明年"],
        "structure": [
            {"section": "年度核心结论", "fields": ["行业判断", "品牌判断", "增长机会", "关键挑战"]},
            {"section": "外部环境", "fields": ["宏观消费", "行业趋势", "品类趋势", "渠道趋势", "竞争变化"], "chart": "line"},
            {"section": "内部经营回顾", "fields": ["销售表现", "品类表现", "商品表现", "渠道表现", "用户表现"], "chart": "table"},
            {"section": "品牌定位分析", "fields": ["当前定位", "目标人群", "价格带", "风格资产", "竞品对比"], "chart": "radar"},
            {"section": "年度机会", "fields": ["人群机会", "品类机会", "价格带机会", "渠道机会", "内容机会"], "chart": "matrix"},
            {"section": "年度目标", "fields": ["销售目标", "品类目标", "渠道目标", "用户目标", "品牌目标"]},
            {"section": "年度策略", "fields": ["品牌策略", "商品策略", "价格策略", "渠道策略", "内容策略"]},
            {"section": "行动计划", "fields": ["Q1重点", "Q2重点", "Q3重点", "Q4重点"], "chart": "timeline"},
            {"section": "风险预案", "fields": ["市场风险", "商品风险", "渠道风险", "价格风险"]},
        ],
    },
}


async def select_template(requirement_spec: dict) -> dict:
    """Select the best matching template. Uses LLM for semantic matching,
    falls back to keyword matching if LLM unavailable."""
    if not requirement_spec:
        return TEMPLATES["tpl_consumer_insight"]

    # Try LLM-based selection first
    try:
        from app.agents.llm import invoke_structured, parse_json_response
        tpl_list = "\n".join(
            f"- {t['id']}: {t['name']} — 适用于: {', '.join(t['match_keywords'][:3])}"
            for t in TEMPLATES.values()
        )
        raw = await invoke_structured(
            system_prompt=f"你是报告模板选择专家。根据用户需求，从以下模板中选择最合适的一个。只返回模板ID。\n{tpl_list}",
            user_prompt=f"用户需求: {json.dumps(str(requirement_spec)[:2000], ensure_ascii=False)}",
            temperature=0.1,
        )
        tid = raw.strip().strip('"').strip("'")
        if tid in TEMPLATES:
            return TEMPLATES[tid]
    except Exception:
        pass

    # Fallback: keyword matching with tie-breaking
    text = str(requirement_spec).lower()
    scores = {}
    for tid, tpl in TEMPLATES.items():
        score = sum(1 for kw in tpl["match_keywords"] if kw in text)
        if score > 0:
            scores[tid] = score

    if scores:
        best_score = max(scores.values())
        # Tie-break: prefer templates with fewer total keywords (more specific)
        candidates = [(tid, len(TEMPLATES[tid]["match_keywords"])) for tid, s in scores.items() if s == best_score]
        best = min(candidates, key=lambda x: x[1])[0]
        return TEMPLATES[best]

    return TEMPLATES["tpl_consumer_insight"]
