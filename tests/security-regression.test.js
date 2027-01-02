const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { env, load, read, ROOT } = require('./_audit-harness');
const trust = require('../src/adapters/platform-trust.js');

function storeEnv() {
    const e = env(), store = {};
    e.sb.GM_getValue = (key, fallback) => store[key] ?? fallback;
    e.sb.GM_setValue = (key, value) => { store[key] = value; };
    e.sb.GM_deleteValue = key => { delete store[key]; };
    load(e, 'src/core/ai-engine.js');
    load(e, 'src/core/preset.js');
    return { e, store };
}

function configPayload(preset) {
    return {
        presets: { active: '自定义方案', list: { '自定义方案': preset } },
    };
}

test('XSS-1：完整配置导入约束模型 id/label/tags 并保留合法自定义模型', () => {
    const { e } = storeEnv();
    const providers = vm.runInContext('JSON.parse(JSON.stringify(ProviderManager.data))', e.sb);
    providers.providers.Custom = {
        endpoint: 'https://api.example.test/v1/chat/completions', apiKey: 'fixture-key',
        models: {
            'custom/org.model:v1@test': { label: '自定义模型（视觉）', tags: ['推荐', '视觉'] },
            'agent-model': { label: ' <img src=x onerror="alert(1)"> ', tags: ['<svg onload="alert(2)">', '推荐'] },
        },
    };
    const provider = providers.providers.Custom.models;
    provider['custom/org.model:v1@test'].label = '自定义模型（视觉）';
    const data = { ...configPayload({ answer: { text: 'A' }, rubric: { text: 'R' }, scoring: { units: [] } }), providers };
    const prepared = e.sb.prepareConfigurationImport(data);
    const models = prepared.providers.providers.Custom.models;
    assert.ok(models['custom/org.model:v1@test'], '合法自定义模型保留');
    assert.equal(models['custom/org.model:v1@test'].label, '自定义模型（视觉）');
    assert.deepEqual(Array.from(models['custom/org.model:v1@test'].tags), ['推荐', '视觉']);
    assert.equal(models['agent-model'].label, 'img src=x onerror="alert(1)"');
    assert.deepEqual(Array.from(models['agent-model'].tags), ['svg onload="alert(2)"', '推荐']);
    for (const value of [models['agent-model'].label, ...models['agent-model'].tags]) {
        assert.equal(/[<>]/.test(value), false, '模型文本不得携带标签字符');
    }
});

test('XSS-1：恶意模型 id 或非法 label/tags 类型会阻止整组导入', () => {
    const { e } = storeEnv();
    for (const mutate of [
        models => { models["x');alert(1)//"] = { label: 'x' }; },
        models => { models['valid-model'] = { label: { text: 'x' } }; },
        models => { models['valid-model'] = { label: 'x', tags: 'not-array' }; },
        models => { models['valid-model'] = { label: 'x', tags: [123] }; },
    ]) {
        const providers = vm.runInContext('JSON.parse(JSON.stringify(ProviderManager.data))', e.sb);
        providers.providers.Custom = { endpoint: 'https://api.example.test', apiKey: '', models: {} };
        mutate(providers.providers.Custom.models);
        const data = { ...configPayload({ answer: { text: 'A' }, rubric: { text: 'R' }, scoring: { units: [] } }), providers };
        assert.throws(() => e.sb.prepareConfigurationImport(data), /无效模型/);
    }
});

test('XSS-1：模型列表使用 DOM textContent 与事件监听，不使用 innerHTML/内联 onclick', () => {
    function makeNode(tag = 'div') {
        const node = {
            tagName: tag, style: {}, className: '', textContent: '', children: [], listeners: {},
            appendChild(child) { this.children.push(child); return child; },
            addEventListener(type, listener) { this.listeners[type] = listener; },
            querySelector() { return makeNode(); }, querySelectorAll() { return []; },
            setAttribute() {}, getAttribute() { return null; },
        };
        return node;
    }
    const container = makeNode();
    let innerHTMLWrites = 0;
    Object.defineProperty(container, 'innerHTML', {
        configurable: true,
        get() { return ''; },
        set() { innerHTMLWrites++; },
    });
    const providerSelect = { value: 'Custom' };
    const sb = {
        console: { log() {}, warn() {}, error() {} },
        window: null, globalThis: null,
        document: {
            getElementById(id) { return id === 'model-list' ? container : id === 'ai-provider' ? providerSelect : null; },
            createElement: tag => makeNode(tag), querySelector() { return null; }, querySelectorAll() { return []; },
            addEventListener() {}, body: makeNode(), documentElement: makeNode(),
        },
        ProviderManager: {
            data: { providers: {} },
            getProvider() {
                return { models: {
                    'safe-model': { label: '<img src=x onerror="window.__xss=1">', tags: ['<svg onload="window.__xss=2">', '推荐'] },
                    "legacy');alert(1)//": { label: '' },
                } };
            },
        },
        setTimeout, clearTimeout, encodeURIComponent, URL, JSON, Math, Date, Error, RegExp, String, Number, Array, Object,
    };
    sb.window = sb; sb.globalThis = sb;
    vm.createContext(sb);
    vm.runInContext(read('src/core/ui-settings.js'), sb, { filename: 'ui-settings.js' });
    vm.runInContext('renderModelList()', sb);
    assert.equal(innerHTMLWrites, 0, '模型列表不得写 innerHTML');
    const text = node => (node.textContent || '') + ' ' + node.children.map(text).join(' ');
    const rendered = text(container);
    assert.match(rendered, /<img src=x onerror=/);
    assert.match(rendered, /<svg onload=/);
    assert.match(rendered, /legacy'\);alert\(1\)\/\//);
    const buttons = [];
    const collect = node => { if (node.tagName === 'button') buttons.push(node); node.children.forEach(collect); };
    collect(container);
    assert.ok(buttons.length >= 2, '非内置模型提供删除按钮');
    for (const button of buttons) {
        assert.equal(button.onclick, undefined, '删除按钮不得使用内联 onclick');
        assert.equal(typeof button.listeners.click, 'function', '删除按钮通过 addEventListener 绑定');
    }
    const source = read('src/core/ui-settings.js');
    assert.equal(source.includes('_unsafeWin.deleteModel'), false);
    const body = source.slice(source.indexOf('function renderModelList()'), source.indexOf('\nasync function deleteModel'));
    assert.equal(/innerHTML|onclick\s*=/.test(body), false);
});

test('XSS-2：纠错面板转义 sq.label/sq.comment 中的 img/svg 注入', () => {
    function node() {
        return {
            style: { setProperty() {}, removeProperty() {} },
            classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, children: [],
            textContent: '', innerHTML: '', value: '', onclick: null,
            appendChild(child) { this.children.push(child); return child; },
            querySelector() { return node(); }, querySelectorAll() { return []; }, addEventListener() {},
        };
    }
    const body = node(), footer = node(), title = node(), steps = node();
    const input = node(); input.value = '';
    body.querySelector = selector => {
        if (selector === '.cor-answer-block' || selector === '#cor-sub-total' || selector === '#cor-reason-preview') return node();
        return node();
    };
    body.querySelectorAll = selector => selector === '.cor-sub-score-input' ? [input] : [input];
    footer.querySelector = () => node();
    steps.querySelectorAll = selector => selector === '.cor-step-item'
        ? [{ dataset: { step: '1' }, classList: { add() {}, remove() {} } }, { dataset: { step: '2' }, classList: { add() {}, remove() {} } }]
        : [node()];
    const byId = { 'cor-step-body': body, 'cor-step-footer': footer, 'cor-step-title': title, 'cor-steps-bar': steps };
    const overlay = node();
    overlay.querySelector = () => node();
    const sb = {
        console: { log() {}, warn() {}, error() {} }, window: null, globalThis: null,
        document: { createElement: () => overlay, getElementById: id => byId[id] || null },
        getUIRoot: () => ({ appendChild() {} }), ensureModalStyles() {},
        getGradingOutputText: (value, config, field, fallback) => String(value ?? fallback ?? '—'),
        TextEncoder, URL, JSON, Math, Date, Error, RegExp, String, Number, Array, Object, Promise,
        setTimeout, clearTimeout,
    };
    sb.window = sb; sb.globalThis = sb;
    vm.createContext(sb);
    vm.runInContext(read('src/core/correction.js'), sb, { filename: 'correction.js' });
    sb.showCorrectionPanel({
        score: 3,
        subScores: [{ label: '<img src=x onerror="alert(1)">', comment: '<svg onload="alert(2)">', score: 1, maxScore: 5 }],
        base64DataArray: [], config: { scoring: { roundStep: 1, roundMethod: 'round', maxScore: 5 } },
        onCancel() {},
    });
    assert.ok(body.innerHTML.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'), 'img onerror 标签被转义');
    assert.ok(body.innerHTML.includes('&lt;svg onload=&quot;alert(2)&quot;&gt;'), 'svg onload 标签被转义');
    assert.equal(body.innerHTML.includes('<img src=x'), false);
    assert.equal(body.innerHTML.includes('<svg onload'), false);
});

test('XSS-2：scoring.units 导入/分享边界净化 label/comment/id', () => {
    const { e } = storeEnv();
    const units = e.sb.sanitizeMarkerScoringUnits([
        { id: 'unit<1>', label: '<svg onload="alert(1)">', comment: '<img src=x onerror="alert(2)">', maxScore: '5', roundStep: 0.5, index: 0, extra: 'drop' },
        { label: '第1题', maxScore: 3, roundStep: 99 },
    ]);
    assert.equal(units[0].label, 'svg onload="alert(1)"');
    assert.equal(units[0].comment, 'img src=x onerror="alert(2)"');
    assert.equal(units[0].id, 'unit1');
    assert.equal(units[0].maxScore, 5);
    assert.equal(units[0].roundStep, 0.5);
    assert.equal('extra' in units[0], false);
    assert.equal(units[1].maxScore, 3);
    assert.equal('roundStep' in units[1], false);
    const original = { scoring: { units: [{ label: '<img src=x onerror=alert(1)>', maxScore: 2 }] }, keep: true };
    const clean = e.sb.sanitizeMarkerPresetScoring(original);
    assert.equal(clean.scoring.units[0].label, 'img src=x onerror=alert(1)');
    assert.equal(original.scoring.units[0].label, '<img src=x onerror=alert(1)>', '净化返回副本，不改原对象');
    const settingsSource = read('src/core/ui-settings.js');
    assert.match(settingsSource, /portableMarkerPreset\(name, sanitizeMarkerPresetScoring\(PresetManager\.data\.list\[name\]\)\)/);
    assert.match(settingsSource, /PresetManager\.data\.list\[importName\] = sanitizeMarkerPresetScoring\(PresetManager\.data\.list\[importName\]\)/);
});

test('模型权限错误：识别 model_not_allowed 与“当前密钥无权调用模型”', () => {
    const e = env();
    load(e, 'src/core/ai-engine.js');
    assert.equal(e.sb.aiHttpModelError(403, 'model_not_allowed', '当前密钥无权调用模型'), 'AI_MODEL_ACCESS');
    assert.equal(e.sb.aiHttpModelError(400, 'model_not_allowed', 'upstream rejected model'), 'AI_MODEL_ACCESS');
    assert.equal(e.sb.aiHttpModelError(403, '', '当前密钥无权调用模型'), 'AI_MODEL_ACCESS');
    assert.equal(e.sb.aiHttpModelError(403, 'model_access_denied', ''), 'AI_MODEL_ACCESS');
    assert.equal(e.sb.aiHttpModelError(403, '', '该令牌无权访问模型 qwen'), 'AI_MODEL_ACCESS');
    assert.equal(e.sb.aiHttpModelError(404, 'model_not_found', ''), 'AI_MODEL_UNAVAILABLE');
    assert.equal(e.sb.aiHttpErrorMessage(403, false, 'AI_MODEL_ACCESS'), '当前令牌无权使用此模型，请切换模型');
});

test('匹配范围：移除通用 /Marking/ 通配、保留动态路径平台并加入工具站', () => {
    const build = read('build.js');
    assert.ok(build.includes("'*://superspeed.asia/*'"));
    assert.equal(build.includes("'*://*/Marking/*'"), false, '任意站点 /Marking/ 不再注入');
    for (const pattern of [
        '*://*/Marking/DisPlay*', '*://*/Marking/NormalReadPaper*',
        '*://*/AMEQP/Webroot/mar/*', '*://*/ameqp/Webroot/mar/*', '*://*/biluo/*',
        '*://*/OraOnlineCheck/OraCheck/Review*',
    ]) assert.ok(build.includes("'" + pattern + "'"), '保留真实动态部署平台: ' + pattern);
    assert.match(build, /markerStorageScopeForLocation/);
    assert.match(build, /markerScopedGM/);
});

test('匹配范围：所有静态 @match 主机都在共享存储信任名单内', () => {
    const build = read('build.js');
    const matchBlock = build.match(/match:\s*\[([\s\S]*?)\],/)[1];
    const entries = [...matchBlock.matchAll(/'([^']+)'/g)].map(match => match[1]);
    for (const entry of entries) {
        const match = entry.match(/^\*:\/\/([^/]+)\//);
        if (!match || match[1] === '*') continue;
        const host = match[1];
        if (host.startsWith('*.')) {
            assert.equal(trust.isMarkerSharedStorageHost('school.' + host.slice(2)), true, entry);
        } else {
            assert.equal(trust.isMarkerSharedStorageHost(host), true, entry);
        }
    }
    assert.equal(trust.isMarkerSharedStorageHost('superspeed.asia'), true);
    assert.equal(trust.isMarkerSharedStorageHost('crock.51zhenxue.com'), true);
    assert.equal(trust.isMarkerSharedStorageHost('120.78.5.37'), true);
    assert.equal(trust.isMarkerSharedStorageHost('evil.example'), false);
    assert.equal(trust.isMarkerSharedStorageHost('zhixue.com.evil.example'), false);
    assert.equal(trust.isMarkerSharedStorageHost('10.0.0.9'), false);
});

test('隐私：非信任通配主机使用按 origin 隔离的 GM 存储，读不到共享历史', async () => {
    const rawStore = {
        'ai-grading-history': JSON.stringify([{ id: 'shared-secret', aiComment: '共享历史' }]),
        [ '__marker_site__:' + encodeURIComponent('http://10.0.0.9:8080') + ':ai-grading-history' ]: JSON.stringify([{ id: 'site-only' }]),
    };
    const accessed = [];
    const raw = {
        get(key, fallback) { accessed.push('get:' + key); return key in rawStore ? rawStore[key] : fallback; },
        set(key, value) { accessed.push('set:' + key); rawStore[key] = value; },
        del(key) { accessed.push('del:' + key); delete rawStore[key]; },
        list() { return Object.keys(rawStore); },
    };
    const location = { hostname: '10.0.0.9', host: '10.0.0.9:8080', protocol: 'http:', href: 'http://10.0.0.9:8080/Marking/NormalReadPaper', origin: 'http://10.0.0.9:8080' };
    const scope = trust.markerStorageScopeForLocation(location);
    assert.equal(scope, 'http://10.0.0.9:8080');
    const gm = trust.markerScopedGM(raw, scope);
    const sb = {
        console: { log() {}, warn() {}, error() {} }, window: {}, location, TextEncoder,
        document: null, innerWidth: 1024, innerHeight: 768,
        GM_getValue: gm.get, GM_setValue: gm.set, GM_deleteValue: gm.del, GM_listValues: gm.list,
        indexedDB: undefined, SCRIPT_CONFIG: { DEFAULT_ENDPOINT: 'x', DEFAULT_MODEL: 'y', VERSION: 'test' },
        setTimeout, clearTimeout, JSON, Math, Date, Error, RegExp, String, Number, Array, Object, Promise, URL,
        navigator: {}, fetch: async () => { throw new Error('no net'); },
    };
    sb.globalThis = sb; sb.window = sb;
    vm.createContext(sb);
    vm.runInContext(read('src/core/history.js'), sb, { filename: 'history.js' });
    const HistoryManager = vm.runInContext('HistoryManager', sb);
    await HistoryManager.init();
    assert.deepEqual(Array.from(HistoryManager.records), [{ id: 'site-only' }], '只读取当前 origin 的隔离历史');
    assert.equal(HistoryManager.records.some(record => record.id === 'shared-secret'), false);
    assert.ok(accessed.some(key => key.startsWith('get:__marker_site__:')), '只访问隔离命名空间');
    assert.equal(accessed.some(key => key === 'get:ai-grading-history'), false, '不得读取共享历史键');
    assert.deepEqual(gm.list(), ['ai-grading-history'], 'GM_listValues 只看到本 origin 键');
    assert.equal(JSON.parse(rawStore['ai-grading-history'])[0].id, 'shared-secret', '共享历史未被改写');
    // 可信平台/工具站继续使用共享存储，不破坏现有跨站方案与历史。
    const trusted = trust.markerScopedGM(raw, trust.markerStorageScopeForLocation({ hostname: 'www.zhixue.com', href: 'https://www.zhixue.com/' }));
    assert.equal(trusted, raw);
});

test('隐私：按 origin 隔离的 GM 封装保留读写删与 list 前缀剥离', () => {
    const store = {
        shared: 'keep',
        [ '__marker_site__:' + encodeURIComponent('http://a.test:8080') + ':key' ]: 'site-a',
    };
    const raw = {
        get: (key, fallback) => key in store ? store[key] : fallback,
        set: (key, value) => { store[key] = value; },
        del: key => { delete store[key]; },
        list: () => Object.keys(store),
    };
    const gm = trust.markerScopedGM(raw, 'http://a.test:8080');
    assert.equal(gm.get('shared', 'fallback'), 'fallback', '未命名空间键不可见');
    assert.equal(gm.get('key'), 'site-a');
    assert.deepEqual(gm.list(), ['key']);
    gm.set('new', 'value');
    assert.equal(store['__marker_site__:' + encodeURIComponent('http://a.test:8080') + ':new'], 'value');
    gm.del('new');
    assert.equal('__marker_site__:' + encodeURIComponent('http://a.test:8080') + ':new' in store, false);
    assert.equal(store.shared, 'keep');
});
