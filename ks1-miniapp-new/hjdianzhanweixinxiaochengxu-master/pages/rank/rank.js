const store = require('../../utils/store');
const api = require('../../utils/api');

Page({
    data: {
        list: [],
        stats: {
            attempts: 0,
            avgScore: 0,
            bestScore: 0,
            accuracy: 0,
        },
        hasData: false,
        loading: true,
    },

    onShow() {
        if (!api.requireLogin()) return;
        this.refresh();
    },

    onPullDownRefresh() {
        this.refresh();
        wx.stopPullDownRefresh();
    },

    refresh() {
        const page = this;
        page.setData({ loading: true });
        Promise.all([store.syncRecords(), store.syncStats()]).then(function () {
            const list = store.getLeaderboard();
            page.setData({
                list: list,
                stats: store.getStats(),
                hasData: list.length > 0,
                loading: false,
            });
        }).catch(function (error) {
            page.setData({ loading: false });
            api.toast(error.message || '加载失败');
        });
    },

    openRecord(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;
        wx.navigateTo({ url: '/pages/result/result?id=' + id });
    },

    goHome() {
        wx.switchTab({ url: '/pages/index/index' });
    },
});
