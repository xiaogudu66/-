const store = require('../../utils/store');
const auth = require('../../utils/auth');
const api = require('../../utils/api');

Page({
    data: {
        nickname: '考生',
        draftNickname: '',
        roleName: '普通员工',
        permissionCount: 6,
        canManageSystem: false,
        canViewLedger: false,
        stats: {
            attempts: 0,
            avgScore: 0,
            bestScore: 0,
            answered: 0,
            accuracy: 0,
            wrongCount: 0,
            favoriteCount: 0,
            dailyDone: 0,
            dailyStreak: 0,
            drillAnswered: 0,
            drillAccuracy: 0,
            weeklyParticipated: 0,
            weeklyPassed: 0,
            weeklyFailures: 0,
        },
        recordCount: 0,
        username: '',
        deptName: '',
        loading: true,
    },

    onShow() {
        if (!api.requireLogin()) return;
        this.refresh();
    },

    refresh() {
        const page = this;
        page.setData({ loading: true });
        Promise.all([store.syncAll(), store.refreshUser().catch(function () { return null; })])
            .then(function () {
                page.render();
            }).catch(function (error) {
                page.setData({ loading: false });
                api.toast(error.message || '加载失败');
            });
    },

    render() {
        const profile = store.getProfile();
        const stats = store.getStats();
        const role = auth.getRoleInfo();
        this.setData({
            nickname: profile.nickname,
            draftNickname: profile.nickname,
            username: profile.username,
            deptName: profile.deptName,
            roleName: role.name,
            permissionCount: role.permissionCount,
            canManageSystem: auth.can('manageSystem'),
            canViewLedger: auth.can('viewLedger'),
            stats: stats,
            recordCount: store.getRecords().length,
            loading: false,
        });
    },

    onNicknameInput(event) {
        this.setData({ draftNickname: event.detail.value });
    },

    saveNickname() {
        const page = this;
        store.setNickname(this.data.draftNickname).then(function (profile) {
            page.setData({
                nickname: profile.nickname,
                draftNickname: profile.nickname,
            });
            api.toast('已保存');
        }).catch(function (error) {
            api.toast(error.message || '保存失败');
        });
    },

    goWeekly() {
        wx.navigateTo({ url: '/pages/weekly/weekly' });
    },

    goWrong() {
        wx.navigateTo({ url: '/pages/wrong/wrong' });
    },

    goNotice() {
        wx.navigateTo({ url: '/pages/notice/notice' });
    },

    goOffline() {
        wx.navigateTo({ url: '/pages/offline/offline' });
    },

    goAdmin() {
        if (!auth.can('viewLedger')) {
            auth.requirePermission('viewLedger');
            return;
        }
        wx.navigateTo({ url: '/pages/admin/admin' });
    },

    goRank() {
        wx.switchTab({ url: '/pages/rank/rank' });
    },

    showStorageInfo() {
        wx.showModal({
            title: '数据保存在哪儿',
            content: '刷题进度与提醒已读状态保存在本机；账号、成绩、错题本、收藏夹、公告与考核台账全部保存在服务器数据库，换设备登录后自动同步。',
            showCancel: false,
            confirmText: '知道了',
        });
    },

    clearAll() {
        const page = this;
        wx.showModal({
            title: '退出登录',
            content: '退出后需重新输入账号密码登录，服务器上的成绩与错题不会丢失。',
            confirmText: '退出登录',
            confirmColor: '#e05b4f',
            success(result) {
                if (!result.confirm) return;
                store.clearAll();
                api.clearLogin();
                wx.reLaunch({ url: api.LOGIN_PAGE });
            },
        });
    },
});
