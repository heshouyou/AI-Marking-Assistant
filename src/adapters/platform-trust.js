// 共享 GM 存储信任边界：只有确认的平台域名/工具站可读取所有平台共用的一份设置与历史。
// 未列出的通配匹配主机（内网裸 IP、临时域名部署）使用按 origin 隔离的存储命名空间，
// 仍可在当前部署内使用脚本，但不能读取其他站点/平台保存的历史、API Key 与方案。
(function(root) {
    'use strict';
    // 与 build.js @match 中静态主机保持同步（tests/security-regression.test.js 校验）。
    const markerSharedExactHosts = Object.freeze([
        'localhost', '127.0.0.1',
        'ui.eiduo.com', 'dcesa.cn', 'www.zhixue.com', 'zhixue.com', 'yj5.7net.cc',
        'www.haoyuejuan.com', 'haoyuejuan.com', 'pj.yixx.cn', 'gdyj.yixx.cn',
        'aisusheng.runjian.com', 'yunyuejuan.zhengrui-edu.com', 'exam.xinkaoyun.com',
        'ercdmark.eduyunhen.com', 't.willclass.com', 'cxbc.xbzt.cn', 'www.yjzhixue.com',
        '116.204.47.45', 'www.xinjiaoyu.com', '54xueba.cn', 'marking.jkxjxw.com',
        'web.17yuejuan.cn', 'main.lhsvr.cn', 'www.hxxai.com', 'rrtcp.gdedu.gov.cn',
        'haofenshuyize.com', 'kaoshi.keewing.com', 'jzjx.jzsmartedu.cn', 'z20esu.com',
        'smartedu.mydongtai.cn', 'www.wtjy.com', 'wtjy.com', 'ftbz.fuulea.com',
        'yue.cyeeedu.com', 'yuejuan.yuandingbang.cn', 'ls.xiaoxianai.cn', 'liankao.1000cb.com',
        '120.55.199.134', 'hb.leascent.com', 'yc05.591yj.cn', '111.59.208.15',
        'hx-webscan.tyhuixue.com', 'xinluolk.fjjxhl.com', 'hx-webscan.hzjy.edu.cn',
        'wyna.onlyets.com', 'zy.iclass30.com', 'zp.kaow.cn', 'www.kaow.cn', 'www.txdat.net',
        '117.35.200.198', 'timesphoenix.com', 'ebs.bsedu.com', 'sipd.cn', 'nhcisc.com',
        'www.kuyuu.cn', 'kuyuu.cn', 'y.ajia.cn', 'yyj.kzedu.cn', 'www.yuejuan.com',
        'yuejuan.com', 'jxp.jkxjxw.com', 'xbzy.schcur.com', 'znjxtec.zhixinhuixue.com',
        'exam.wxy100.com', 'xfkj.cc', 'ruiya.onlyets.com', 'mxlm.onlyets.com',
        'jtyjy.onlyets.com', 'yuejuan51.com', 'yuejuantong.com', 'www.bfzks.com', 'bfzks.com',
        'yj.lcedu.net.cn', 'yuejuan.wzedu.cn', 'www.dongni100.com', 'nicezhuanye.dongni100.com',
        'dongni100.com', 'ejt.xkw.com', 'yy.eduer.co', 'hn.2tt.net', 'yuejuan.xkw.com',
        'xycp.xkw.com', 'ks.qimingdaren.com', 'www.jsedutech.com',
        // 适配器/测试/文档确认的固定部署（挂在通配路径匹配下的真实平台入口）。
        '120.78.5.37', '202.104.21.72', 'superspeed.asia',
    ]);
    const markerSharedSuffixHosts = Object.freeze([
        'zhixue.com', '7net.cc', 'qt7.net', 'qt7.cn', 'haofenshu.com', 'wylkyj.com',
        'yunyuejuan.net', 'z20esu.com', 'timesphoenix.com', 'taoweiedu.com', 'sipd.cn',
        'xfkj.cc', 'yuejuan51.com', 'yuejuantong.com', 'lcedu.net.cn', 'yuejuan.xkw.com',
        // 诊学网/启光 51zhenxue 子域与 SuperSpeed 工具站。
        '51zhenxue.com', 'superspeed.asia',
    ]);
    function markerNormalizeHostname(hostname) {
        return String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
    }
    function isMarkerSharedStorageHost(hostname) {
        const host = markerNormalizeHostname(hostname);
        if (!host) return false;
        if (markerSharedExactHosts.includes(host)) return true;
        return markerSharedSuffixHosts.some(suffix => host === suffix || host.endsWith('.' + suffix));
    }
    function markerStorageScopeForLocation(location) {
        const loc = location || {};
        let hostname = markerNormalizeHostname(loc.hostname);
        if (!hostname && loc.href) { try { hostname = markerNormalizeHostname(new URL(loc.href).hostname); } catch (_) {} }
        if (!hostname) return 'unknown';
        if (isMarkerSharedStorageHost(hostname)) return null;
        let origin = '';
        try { origin = new URL(loc.href).origin; } catch (_) {}
        if (!origin || origin === 'null') {
            origin = String(loc.protocol || 'https:') + '//' + String(loc.host || hostname);
        }
        return origin;
    }
    function markerScopedGM(raw, scope) {
        if (scope == null) return raw;
        const prefix = '__marker_site__:' + encodeURIComponent(scope) + ':';
        const pick = name => raw && typeof raw[name] === 'function' ? raw[name] : null;
        const get = pick('get'), set = pick('set'), del = pick('del'), list = pick('list');
        return {
            get: get ? (key, fallback) => get(prefix + String(key), fallback) : undefined,
            set: set ? (key, value) => set(prefix + String(key), value) : undefined,
            del: del ? key => del(prefix + String(key)) : undefined,
            list: list ? () => (list() || []).filter(key => typeof key === 'string' && key.startsWith(prefix))
                .map(key => key.slice(prefix.length)) : undefined,
        };
    }
    const api = { exactHosts: markerSharedExactHosts, suffixHosts: markerSharedSuffixHosts,
        isMarkerSharedStorageHost, markerStorageScopeForLocation, markerScopedGM };
    root.MARKER_PLATFORM_TRUST = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
