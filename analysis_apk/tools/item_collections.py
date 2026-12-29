"""Join single-use rewards, timed effects and graded map drops for topology collections."""


def collection_chest_numbers(funds, rules, consumes, tables, pools, groups):
    """Use single-open rewards to distinguish chests from collectibles with the same tag."""
    tags = {fid: tag for fid, fund in funds.items() for tag in fund['tags'] if 381 <= tag <= 392}
    result = {}
    for rule in rules.values():
        if 775 not in rule['field_40']:
            continue
        costs = [cost for cid in rule['field_b0'] for cost in consumes[cid]['items']]
        if len(costs) != 1 or costs[0]['item_type'] != 0 or costs[0]['amount'] != 1:
            continue
        fid = costs[0]['values'][0]
        if fid not in tags:
            continue
        loot = [item for tid in rule['field_c8'] for entry in tables[tid]['items']
                for group in pools[entry['award_pool_id']]['groups'] for pick in group['items']
                if pick['enabled_flag'] for item in groups[pick['award_group_id']]['items']]
        if loot and all(item['item_type'] == 1 and tags.get(item['values'][0]) == tags[fid] for item in loot):
            result[fid] = tags[fid] - 380
    return result


def collections_catalog(rows, rules, tables, pools, groups, cooldowns, consumed, stages):
    items = {r['id']: r for r in rows}
    factor = items.get(30)
    if not factor or factor['name'] != '拓扑因子':
        return None

    def entries(rule):
        return [e for tid in rule['field_c8'] for e in tables[tid]['items']]

    def picks(entry):
        return [p for g in pools[entry['award_pool_id']]['groups'] for p in g['items'] if p['enabled_flag']]

    def single_pool(row):
        single, = row['source']['useRuleIds']
        entry, = entries(rules[single])
        assert entry['raw_selector'] == 10_000_000
        bulk, = [rules[r] for r in row['source']['consumeRuleIds'] if 776 in rules[r]['field_40']]
        assert consumed(bulk) == [{'item_type': 0, 'values': [row['id']], 'amount': 10}]
        assert entries(bulk) == [entry] * 10
        row['source']['bulkUseRuleId'] = bulk['rule_id']
        return entry

    rates = {cid: rate for cid, cd in cooldowns.items() for prop, rate in cd['properties'] if prop == 123}
    collectibles = {}
    for item in rows:
        for rid in item['source']['useRuleIds']:
            if 775 not in rules[rid]['field_40']:
                continue
            for e in entries(rules[rid]):
                for pick in picks(e):
                    for effect in groups[pick['award_group_id']]['items']:
                        cd = effect['values'][0]
                        if effect['item_type'] != 4 or cd not in rates:
                            continue
                        assert single_pool(item) == e and picks(e) == [pick] and not pick['demand_group_ids']
                        assert pick['enabled_flag'] == 10_000_000 and pools[e['award_pool_id']]['pool_flag'] == 1
                        seconds = 2**32 - effect['amount_or_weight']
                        assert seconds > 0 and seconds % 3600 == 0
                        collectibles[item['id']] = (cd, seconds // 3600)

    boxes = []
    for box in rows:
        if not any(r['key'].startswith('1:') and int(r['key'][2:]) in collectibles for r in box['possibleRewards']):
            continue
        entry = single_pool(box)
        assert pools[entry['award_pool_id']]['pool_flag'] == 0
        options, effects = [], set()
        for p in picks(entry):
            loot, = groups[p['award_group_id']]['items']
            assert not p['demand_group_ids'] and loot['item_type'] == 1 and loot['amount_or_weight'] == 1
            fid = loot['values'][0]
            cd, hours = collectibles[fid]
            effects.add(cd)
            options.append({'id': fid, 'hours': hours, 'weight': p['enabled_flag']})
        cd, = effects
        assert len(options) == 3 and sum(o['weight'] for o in options) == 10_000_000
        number = stages['rewards'][f"fund:{box['id']}"]['chestNumber']
        tag = 380 + number
        assert tag in box['source']['tags']
        sources = []
        key = 'fund:' + str(box['id'])
        for m in stages['maps']:
            if m['group'] != '主线战役':
                continue
            indices = []
            for i, lid in enumerate(m['nodes'], 1):
                ranges = stages['nodes'][str(lid)]['dropScores'].get(key)
                if ranges:
                    assert ranges == [[92, 100]], (key, ranges)
                    indices.append(i)
            if indices:
                sources.append({'code': m['code'], 'name': m['name'], 'battles': indices})
        assert sources
        boxes.append({'id': box['id'], 'number': number, 'effectId': cd, 'rate': rates[cd],
                      'sources': sources, 'options': sorted(options, key=lambda v: v['hours'])})
        box['kind'] = '宝箱'
        box['uses'] = [f"主线{'、'.join(m['code'] for m in sources)} 达到 S 评价后有概率获得。每次开出一件 {number} 号藏品。"]
        for o in options:
            item = items[o['id']]
            assert tag in item['source']['tags']
            item['kind'] = '藏品'
            item['uses'] = [f"来自 {number} 号{box['name']}。每小时回复 {rates[cd]} 拓扑因子，持续 {o['hours']} 小时。同号藏品延长时间。"]
    boxes.sort(key=lambda b: b['number'])
    assert len({b['effectId'] for b in boxes}) == len(boxes) == 12
    assert len(collectibles) == len({o['id'] for b in boxes for o in b['options']}) == 36
    factor['uses'] = ['用于升级四期车体科技、解锁信息化车体。平时不自动回复。使用主线 27 卷藏品可持续回复。']
    return {'factorId': factor['id'], 'boxes': boxes}
