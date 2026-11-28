const notice = require('../../utils/notice');
const auth = require('../../utils/auth');
const store = require('../../utils/store');
const api = require('../../utils/api');

function dateText(date) {
    const labels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + labels[date.getDay()];
}

Page({
    data: {
        dateText: '',
        list: [],
        summary: { total: 0, unread: 0, urgent: 0, text: '' },
        hasUnread: false,
        roleName: '普通员工',
        canManageNotice: false,
        pushNote: '',
        loading: true,
    },

    onShow() {
        if (!api.requireLogin()) return;
        this.refresh();
    },

    refresh() {
        const page = this;
        page.setData({ loading: true });
        Promise.all([store.syncAll(), store.syncNotices()]).then(function () {
            const now = new Date();
            const summary = notice.getSummary(now);
            const role = auth.getRoleInfo();
            notice.syncTabBarBadge();
            page.setData({
                dateText: dateText(now),
                list: notice.getNoticeList(now),
                summary: summary,
                hasUnread: summary.unread > 0,
                roleName: role.name,
                canManageNotice: auth.can('manageNotice'),
                pushNote: '公告由管理员在后台发布，实时同步到小程序；每日练习与周考提醒按你的完成状态自动生成。',
                loading: false,
            });
        }).catch(function (error) {
            page.setData({ loading: false });
            api.toast(error.message || '加载失败');
        });
    },

    openNotice(event) {
        const dataset = event.currentTarget.dataset;
        const id = dataset.id;
        const url = dataset.url;
        if (id) notice.markRead(id);
        notice.syncTabBarBadge();
        if (url) {
            wx.navigateTo({ url: url });
            return;
        }
        // 公告类提醒没有跳转地址，直接弹窗展示内容
        const list = this.data.list;
        let body = '';
        for (let i = 0; i < list.length; i += 1) {
            if (list[i].id === id) body = list[i].body;
        }
        wx.showModal({
            title: '公告详情',
            content: body || '暂无内容',
            showCancel: false,
            confirmText: '知道了',
            success: function () {
                const page = getCurrentPages();
                if (page.length > 0) page[page.length - 1].refresh();
            },
        });
    },

    markOne(event) {
        const id = event.currentTarget.dataset.id;
        if (!id) return;
        notice.markRead(id);
        notice.syncTabBarBadge();
        this.refresh();
        api.toast('已标记已读');
    },

    markAll() {
        notice.markAll(new Date());
        notice.syncTabBarBadge();
        this.refresh();
        api.toast('已全部标记为已读');
    },

    copyBroadcast() {
        if (!auth.requirePermission('manageNotice')) return;
        const text = notice.buildBroadcastText(new Date());
        wx.setClipboardData({
            data: text,
            success: function () { api.toast('通知文案已复制'); },
        });
    },

    goOffline() {
        wx.navigateTo({ url: '/pages/offline/offline' });
    },

    goHome() {
        wx.switchTab({ url: '/pages/index/index' });
    },
});
