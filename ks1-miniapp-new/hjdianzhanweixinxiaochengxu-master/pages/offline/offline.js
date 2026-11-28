const offline = require('../../utils/offline');
const auth = require('../../utils/auth');
const store = require('../../utils/store');
const api = require('../../utils/api');

const TYPES = [
    { id: 'all', label: '全部题型' },
    { id: 'single', label: '单选题' },
    { id: 'multiple', label: '多选题' },
    { id: 'judge', label: '判断题' },
];

Page({
    data: {
        stats: {},
        topics: [],
        types: TYPES,
        activeTopic: 'all',
        activeType: 'all',
        keyword: '',
        list: [],
        totalCount: 0,
        hasMore: false,
        networkText: '检测中',
        networkOff: false,
        canManageCache: false,
        roleName: '',
        showLimit: 30,
        loading: true,
    },

    onLoad() {
        if (!api.requireLogin()) return;
        this.detectNetwork();
    },

    onShow() {
        const page = this;
        page.setData({ loading: true });
        store.syncCategories().then(function () {
            // 首次进入自动从后端同步题库快照
            if (!offline.getCache()) {
                return offline.buildCache();
            }
            return null;
        }).then(function () {
            page.refresh();
        }).catch(function () {
            page.refresh();
        });
    },

    detectNetwork() {
        const page = this;
        const apply = function (res) {
            const type = (res && res.networkType) || 'unknown';
            const connected = res ? res.isConnected !== false : true;
            const labels = {
                wifi: 'Wi-Fi', '4g': '4G', '5g': '5G', '3g': '3G', '2g': '2G',
                none: '无网络', unknown: '未知',
            };
            page.setData({
                networkText: connected ? (labels[type] || type) : '无网络',
                networkOff: !connected || type === 'none',
            });
        };
        if (typeof wx.getNetworkType === 'function') {
            wx.getNetworkType({ success: apply, fail: function () { apply({ networkType: 'unknown' }); } });
        } else {
            apply({ networkType: 'unknown' });
        }
        if (typeof wx.onNetworkStatusChange === 'function') {
            wx.onNetworkStatusChange(apply);
        }
    },

    refresh() {
        const stats = offline.getStats();
        const all = offline.search(this.data.keyword, this.data.activeTopic, this.data.activeType);
        const limit = this.data.showLimit;
        const role = auth.getRoleInfo();
        this.setData({
            stats: stats,
            topics: offline.getTopics(),
            list: all.slice(0, limit),
            totalCount: all.length,
            hasMore: all.length > limit,
            canManageCache: auth.can('viewLedger'),
            roleName: role.name,
            loading: false,
        });
    },

    onTopicTap(event) {
        this.setData({ activeTopic: event.currentTarget.dataset.id, showLimit: 30 });
        this.refresh();
    },

    onTypeTap(event) {
        this.setData({ activeType: event.currentTarget.dataset.id, showLimit: 30 });
        this.refresh();
    },

    onKeywordInput(event) {
        this.setData({ keyword: event.detail.value });
    },

    doSearch() {
        this.setData({ showLimit: 30 });
        this.refresh();
    },

    toggleItem(event) {
        const index = Number(event.currentTarget.dataset.index);
        const key = 'list[' + index + '].expanded';
        const patch = {};
        patch[key] = !this.data.list[index].expanded;
        this.setData(patch);
    },

    loadMore() {
        this.setData({ showLimit: this.data.showLimit + 30 });
        this.refresh();
    },

    refreshCache() {
        const page = this;
        wx.showLoading({ title: '同步题库', mask: true });
        offline.buildCache().then(function (result) {
            wx.hideLoading();
            page.refresh();
            api.toast(result.message);
        }).catch(function (error) {
            wx.hideLoading();
            api.toast(error.message || '同步失败');
        });
    },

    clearCache() {
        if (!auth.requirePermission('viewLedger')) return;
        const page = this;
        wx.showModal({
            title: '清除离线缓存',
            content: '清除后本机将没有题库快照；下次进入本页会自动重新从后端同步。成绩、错题等数据不受影响。',
            confirmText: '确认清除',
            success: function (result) {
                if (!result.confirm) return;
                offline.clearCache();
                page.refresh();
                api.toast('已清除');
            },
        });
    },

    copyResult() {
        const text = offline.exportText(this.data.keyword, this.data.activeTopic, this.data.activeType);
        wx.setClipboardData({
            data: text,
            success: function () { api.toast('已复制当前题目'); },
        });
    },

    goHome() {
        wx.switchTab({ url: '/pages/index/index' });
    },
});
