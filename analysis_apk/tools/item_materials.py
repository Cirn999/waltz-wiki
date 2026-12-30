"""Index per-plan costs, keeping alternative recipes separate from cumulative costs."""
from collections import defaultdict
import json


def material_index(data_dir, item_ids, rules, consumed):
    by_item = defaultdict(lambda: defaultdict(dict))

    def add(action, target, name, costs, rule_ids, limited=False):
        for cost in costs:
            fid, amount = cost['fundId'], cost['amount']
            if fid not in item_ids:
                continue
            # Guard against mixing a previous tree with a newer game configuration.
            for rid in rule_ids:
                assert [x['amount'] for x in consumed(rules[rid])
                        if x['item_type'] == 0 and x['values'] == [fid]] == [amount], (rid, fid)
            row = by_item[fid][action].setdefault(target, {'name': name, 'amounts': []})
            if limited and not row['amounts']:
                row['limited'] = True
            if not limited:
                row.pop('limited', None)
            if amount not in row['amounts']:
                row['amounts'].append(amount)

    research = json.loads((data_dir/'research-tree.json').read_text(encoding='utf-8'))
    for recipe in research['recipes']:
        for plan in recipe['resourcePlans']:
            add('研发', recipe['targetId'], recipe['target']['tank'], plan['resources'],
                plan['ruleIds'], plan['hasLimitedVariant'] and not plan['hasPermanentVariant'])
    technology = json.loads((data_dir/'technology-catalog.json').read_text(encoding='utf-8'))
    for block in technology['blocks']:
        for node in block['nodes']:
            add('解锁科技', node['researchRuleId'], f"{block['title']} · {node['name']}",
                node['cost'], [node['researchRuleId']])
        for level in block['levels']:
            add('升级科技', level['ruleId'], f"{block['title']} · 升至 {level['level']} 级",
                level['cost'], [level['ruleId']])
    return {fid: {action: list(targets.values()) for action, targets in groups.items()}
            for fid, groups in by_item.items()}


def material_summary(groups):
    lines = []
    for action, targets in groups.items():
        if len(targets) == 1:
            row = targets[0]
            amount = ' 或 '.join(f'{n:,}' for n in row['amounts'])
            note = '\n限时配方，开放时间以游戏内为准。' if row.get('limited') else ''
            lines.append(f"用于{action}「{row['name']}」，需要 {amount} 个。{note}")
    return lines


def activity_uses(fid, spending, consumed, use_rewards):
    # Activity names come from the client text. Quantities come from the
    # matching recipe, never the quantities of the resulting awards.
    def amounts(tag):
        return sorted({i['amount'] for r in spending if tag in r['field_40']
                       for i in consumed(r) if i['item_type'] == 0 and i['values'] == [fid]})

    if fid == 4143 and amounts(3771):
        n, = amounts(3771)
        return [f'每次使用 {n} 个，立即结束埃普西隆的消化等待，可继续投喂密码子。']
    if fid in (4410, 4411) and amounts(3770):
        n, = amounts(3770)
        return [f'用于「掌中饕客」活动，每次投喂埃普西隆消耗 {n} 个。']
    if fid == 4389 and amounts(3604):
        costs = ' 或 '.join(map(str, amounts(3604)))
        return [f'用于战斗精灵作战。按关卡不同，每次消耗 {costs} 个，另需燃油。']
    if fid == 4185 and amounts(5011) and amounts(5012):
        lines = []
        for tag, label in ((5011, '超距打击'), (5012, '另一种活动配方')):
            rule, = (r for r in spending if tag in r['field_40'])
            cost = {i['values'][0]: i['amount'] for i in consumed(rule) if i['item_type'] == 0}
            fixed, possible, effects = use_rewards(rule)
            assert len(fixed) == 1 and fixed[0]['name'] == '能量槽' and not possible and not effects
            extra = f"，占用 {cost[4188]} 次打击机会" if 4188 in cost else ''
            lines.append(f"{label}每次消耗 {cost[fid]} 发{extra}，对应 {fixed[0]['amount']} 点能量槽。")
        return lines
    return []
